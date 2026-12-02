// CDP play-test for ABYSSAL LANTERN. Drives the real game in sandboxed
// headless Chrome: starts a dive, plays with keys, pauses, bombs, forces a
// game over, watches the replay, and asserts no network request leaves the
// local server. Usage: node playtest.mjs <baseUrl>
import { spawn } from 'node:child_process';

const [, , baseUrl] = process.argv;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chromeFlags = [
  '--hatch-webgl-allowed-domains-file=/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt',
  '--hatch-webgl-allowed-domains-sha256=8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6',
  '--headless', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
  '--remote-debugging-pipe', '--hide-scrollbars',
  '--proxy-bypass-list=<-loopback>',
  '--user-data-dir=/tmp/chrome-prof6',
];
const child = spawn('hatch-chromium-sandbox',
  ['--hatch-sandbox-proxy=socks5:/tmp/proxy/myproxy.sock', '/opt/meta-chromium/chrome', ...chromeFlags],
  { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] });
child.stderr.on('data', () => {});
const writeFd = child.stdio[3];
const readFd = child.stdio[4];
let id = 0;
const pending = new Map();
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const mid = ++id;
  pending.set(mid, { resolve, reject });
  const msg = { id: mid, method, params };
  if (sessionId) msg.sessionId = sessionId;
  writeFd.write(JSON.stringify(msg) + '\0');
  setTimeout(() => { if (pending.has(mid)) { pending.delete(mid); reject(new Error('timeout ' + method)); } }, 30000);
});
let buf = Buffer.alloc(0);
const consoleErrors = [];
const requests = [];
readFd.on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  let idx;
  while ((idx = buf.indexOf(0)) >= 0) {
    const raw = buf.subarray(0, idx).toString('utf8');
    buf = buf.subarray(idx + 1);
    if (!raw.trim()) continue;
    let msg;
    try { msg = JSON.parse(raw); } catch { continue; }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push('EXCEPTION: ' + JSON.stringify(msg.params.exceptionDetails).slice(0, 300));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push('CONSOLE: ' + JSON.stringify(msg.params.args).slice(0, 300));
    } else if (msg.method === 'Network.requestWillBeSent') {
      requests.push(msg.params.request.url);
    }
  }
});
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};
await sleep(3000);
const { targetInfos } = await send('Target.getTargets', {});
const pageTarget = targetInfos.find((t) => t.type === 'page');
const { sessionId } = await send('Target.attachToTarget', { targetId: pageTarget.targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Network.enable', {}, sessionId);
const evl = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sessionId);
  if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
  return r.result.value;
};
const key = async (type, code, keyName) => send('Input.dispatchKeyEvent', { type, code, key: keyName, windowsVirtualKeyCode: keyName.length === 1 ? keyName.toUpperCase().charCodeAt(0) : 0 }, sessionId);
const click = async (x, y) => {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, sessionId);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, sessionId);
};

// Viewport 1024x700: canvas is 960x640 at page offset (32, 10).
const OX = 32;
const OY = 10;

await send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 700, deviceScaleFactor: 1, mobile: false }, sessionId);
await send('Page.navigate', { url: baseUrl }, sessionId);
await sleep(1500);
check('title screen shows', (await evl(`window.__abyssal && window.__abyssal.screen`)) === 'title');
check('canvas present', await evl(`!!document.getElementById('game')`));

// Start the dive by clicking "Start the Dive" (canvas 350..610 x, 430..482 y).
await click(OX + 480, OY + 456);
await sleep(800);
check('dive starts on click', (await evl(`window.__abyssal.screen`)) === 'play');

// Play: hold fire + weave for 45 seconds.
await key('keyDown', 'Space', ' ');
const dirs = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
let dirIdx = 0;
const t0 = Date.now();
let bombed = false;
let pausedOk = false;
while (Date.now() - t0 < 45000) {
  const d = dirs[dirIdx % 4];
  dirIdx += 1;
  await key('keyDown', d, d);
  await sleep(1200);
  await key('keyUp', d, d);
  if (!bombed && Date.now() - t0 > 10000) {
    const before = await evl(`window.__abyssal.bombs`);
    await key('keyDown', 'KeyX', 'x');
    await key('keyUp', 'KeyX', 'x');
    await sleep(600);
    const after = await evl(`window.__abyssal.bombs`);
    bombed = after === before - 1;
    if (!bombed) console.log(`  bomb check: before=${before} after=${after}`);
  }
  if (!pausedOk && Date.now() - t0 > 20000) {
    await key('keyDown', 'KeyP', 'p');
    await key('keyUp', 'KeyP', 'p');
    await sleep(400);
    pausedOk = (await evl(`window.__abyssal.screen`)) === 'pause';
    await key('keyDown', 'KeyP', 'p');
    await key('keyUp', 'KeyP', 'p');
    await sleep(400);
  }
  if (await evl(`window.__abyssal.over`)) break;
}
await key('keyUp', 'Space', ' ');
const score = await evl(`window.__abyssal.score`);
const kills = await evl(`window.__abyssal.kills`);
const stage = await evl(`window.__abyssal.stage`);
check('score grows while playing', score > 500, `score=${score}`);
check('kills recorded', kills > 5, `kills=${kills}`);
check('bomb key spends one bomb', bombed);
check('pause toggles to pause screen', pausedOk);
check('still alive or died cleanly', (await evl(`window.__abyssal.screen`)) === 'play' || (await evl(`window.__abyssal.over`)));
console.log(`  after 45s: score=${score} kills=${kills} stage=${stage} lives=${await evl(`window.__abyssal.lives`)}`);

// Force the end: one life left, no invulnerability, wait to be hit.
await evl(`(() => { const w = window.__abyssal.world; w.player.lives = 1; w.player.invulnerable = 0; w.player.shieldUp = false; })()`);
let over = false;
for (let i = 0; i < 60; i += 1) {
  await sleep(1000);
  if (await evl(`window.__abyssal.over`)) { over = true; break; }
  // Stand in the path of danger: drift toward the lowest foe.
  await evl(`(() => { const w = window.__abyssal.world; const t = w.enemies.find((e) => !e.dead); if (t) { w.player.x = t.x; w.player.y = Math.min(t.y + 30, 600); } })()`);
}
check('game over reached', over);
if (over) {
  const finalScore = await evl(`window.__abyssal.score`);
  check('final score shown on game-over screen', finalScore > 0, `final=${finalScore}`);
  check('score saved to localStorage', (await evl(`(JSON.parse(localStorage.getItem('abyssal-lantern-scores-v1') || '[]')).length`)) > 0);
  check('replay saved to localStorage', await evl(`!!localStorage.getItem('abyssal-lantern-replay-v1')`));
  // Watch the replay, then return with R.
  await click(OX + 480, OY + 526); // "Watch Replay" button
  await sleep(1500);
  check('replay screen starts', (await evl(`window.__abyssal.screen`)) === 'replay');
  await key('keyDown', 'KeyR', 'r');
  await key('keyUp', 'KeyR', 'r');
  await sleep(500);
  check('R returns to title', (await evl(`window.__abyssal.screen`)) === 'title');
}

// No network: every request must be the local server (or data:).
const external = requests.filter((u) => !u.startsWith(baseUrl) && !u.startsWith('data:'));
check('no network requests', external.length === 0, external.length ? external.slice(0, 3).join(', ') : `${requests.length} local requests`);
check('no page errors', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.ok).length;
console.log(failed === 0 ? 'ALL PLAY-TEST CHECKS PASSED' : `${failed} CHECKS FAILED`);
child.kill();
process.exit(failed === 0 ? 0 : 1);
