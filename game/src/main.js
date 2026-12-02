// main.js: the game's front door. Boots the canvas, runs the fixed-step
// loop, owns the screens (title / play / pause / game over / replay), wires
// buttons and keys, drains the world's sound events, and saves scores,
// medals and the replay when a dive ends. ?shot=cover|title|boss|over&seed=N
// stages a deterministic screenshot scene instead of the title.

import { ARENA, STEP, STAGES, MEDALS } from './config.js';
import { World, EVENT_OVER, EVENT_STAGE_CLEAR, EVENT_WIN } from './world.js';
import { Renderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER, SCREEN_WIN, SCREEN_PAUSE, SCREEN_REPLAY } from './render.js';
import { InputPad, InputLog, IN_BOMB } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';
import { loadMedals, earnMedal, loadScores, saveScore, saveReplay, loadReplay } from './medals.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new InputPad(canvas);
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? Date.now() % 2147483647) >>> 0;

let screen = SCREEN_TITLE;
let world = new World(seed, 'campaign');
let demoWorld = new World(seed ^ 0x5f3759df, 'campaign');
let log = new InputLog();
let replayLog = null;
let replayStep = 0;
let replayWorld = null;
let session = null; // flags for this dive's medals
let ui = { buttons: [], bestScore: 0, medalsEarned: 0, newMedals: [], scores: [], replayLabel: '' };
let lastFrame = performance.now();
let accumulator = 0;
let paused = false;
let muted = false;

function freshSession() {
  return { bossDown: false, flawlessStage: false, reef12LastLife: false, startedAt: Date.now() };
}

function refreshTitleUi() {
  const scores = loadScores();
  const medals = loadMedals();
  ui.bestScore = scores.length > 0 ? scores[0].score : 0;
  ui.medalsEarned = medals.filter((m) => m.earned).length;
  ui.buttons = [
    { id: 'campaign', label: 'Start the Dive', x: ARENA.width / 2 - 130, y: 430, w: 260, h: 52, primary: true },
    { id: 'free', label: 'Free Dive (endless)', x: ARENA.width / 2 - 130, y: 494, w: 260, h: 52, primary: false },
  ];
  if (loadReplay()) {
    ui.buttons.push({ id: 'replay', label: 'Watch Last Replay', x: ARENA.width / 2 - 130, y: 558, w: 260, h: 52, primary: false });
  }
}

function startDive(mode) {
  const diveSeed = (Date.now() % 2147483647) >>> 0;
  world = new World(diveSeed, mode);
  log = new InputLog();
  session = freshSession();
  sound.unlock();
  sound.setMood(0);
  sound.startMusic();
  screen = SCREEN_PLAY;
  paused = false;
}

function startReplay() {
  const saved = loadReplay();
  if (!saved) return;
  replayWorld = new World(saved.seed, saved.mode);
  replayLog = InputLog.deserialize(saved.inputs);
  replayStep = 0;
  ui.replayLabel = `${saved.mode === 'free' ? 'Free Dive' : `Reef ${saved.stage}`} · ${saved.score.toLocaleString('en-US')} pts`;
  screen = SCREEN_REPLAY;
}

function endDive() {
  const won = world.won;
  const newMedals = [];
  const award = (id) => {
    if (earnMedal(id)) {
      const medal = MEDALS.find((m) => m.id === id);
      if (medal) newMedals.push(medal.name);
    }
  };
  if (world.kills >= 1) award('firstBlood');
  if (world.bestCombo >= 10) award('combo10');
  if (session.bossDown) award('bossSlayer');
  if (session.flawlessStage) award('flawless');
  if (world.pearls >= 500) award('pearlHoard');
  const lines = world.player.lines;
  if (['twin', 'spread', 'nova', 'shield', 'magnet', 'fin'].every((id) => (lines[id] ?? 0) >= 3)) award('fullArsenal');
  if (won) award('reefMaster');
  if (session.reef12LastLife) award('lastLantern');

  const scores = saveScore({
    score: world.score, stage: world.stage, kills: world.kills,
    mode: world.mode, date: new Date().toISOString().slice(0, 10),
  });
  saveReplay({
    seed: world.seed, mode: world.mode, stage: world.stage,
    score: world.score, inputs: log.serialize(),
  });
  ui.newMedals = newMedals;
  ui.scores = scores;
  ui.buttons = [
    { id: 'again', label: won ? 'Dive Again' : 'Dive Again', x: ARENA.width / 2 - 280, y: 500, w: 170, h: 52, primary: true },
    { id: 'replay', label: 'Watch Replay', x: ARENA.width / 2 - 85, y: 500, w: 170, h: 52, primary: false },
    { id: 'menu', label: 'Menu', x: ARENA.width / 2 + 110, y: 500, w: 170, h: 52, primary: false },
  ];
  screen = won ? SCREEN_WIN : SCREEN_OVER;
  sound.stopMusic();
  if (won) sound.stageClear();
  else sound.gameOver();
}

function drainEvents() {
  for (const e of world.events) {
    if (e === 'shoot') sound.shoot();
    else if (e === 'enemyDie') sound.enemyDie();
    else if (e === 'hurt') sound.hurt();
    else if (e === 'pickup') sound.pickup();
    else if (e === 'powerup') sound.powerup();
    else if (e === 'bomb') sound.bomb();
    else if (e === 'boss') sound.bossRoar();
    else if (e === 'enraged') sound.bossRoar();
    else if (e === 'stageClear') sound.stageClear();
    else if (e === 'bossDown') session.bossDown = true;
    else if (e === 'stage') sound.setMood((world.stage - 1) % 4);
  }
  world.events.length = 0;
}

function stepGame(mask) {
  // A queued bomb tap fires on the next fixed step, even if the key is
  // already up again by then.
  if (input.bombQueued) {
    mask |= IN_BOMB;
    input.bombQueued = false;
  }
  const result = world.step(STEP, mask);
  log.record(mask);
  if (world.stage === 12 && world.player.lives === 1) session.reef12LastLife = true;
  drainEvents();
  if (result & EVENT_OVER) {
    if (result & EVENT_WIN) { /* won: handled below via world.won */ }
    endDive();
  } else if (result & EVENT_STAGE_CLEAR) {
    if (!world.stageDamageTaken) session.flawlessStage = true;
  }
}

function autopilotMask(w) {
  // The title screen's demo diver: same steering as the screenshot pilot.
  const IN_FIRE_BIT = 16;
  let mask = IN_FIRE_BIT; // fire
  const p = w.player;
  for (const b of w.bullets) {
    if (Math.abs(b.x - p.x) < 90 && b.y < p.y && b.y > p.y - 160) {
      return mask | (b.x >= p.x ? 4 : 8);
    }
  }
  for (const e of w.enemies) {
    if (e.dead) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d < 130 && d > 0) {
      if (Math.abs(dx) > 20) mask |= dx > 0 ? 8 : 4;
      mask |= dy > 0 ? 2 : 1;
      return mask;
    }
  }
  let target = null;
  for (const e of w.enemies) {
    if (!e.dead && (!target || e.y > target.y)) target = e;
  }
  if (target) {
    if (target.x < p.x - 14) mask |= 4;
    else if (target.x > p.x + 14) mask |= 8;
  }
  return mask;
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;

  if (screen === SCREEN_TITLE) {
    // A live demo dive plays behind the title.
    demoWorld.step(STEP, autopilotMask(demoWorld));
    if (demoWorld.over || demoWorld.stageClear) demoWorld = new World((Math.random() * 2147483647) >>> 0, 'campaign');
    demoWorld.events.length = 0;
    renderer.draw(demoWorld, SCREEN_TITLE, ui);
    return;
  }

  if (screen === SCREEN_REPLAY) {
    const mask = replayLog.at(replayStep);
    replayWorld.step(STEP, mask);
    replayStep += 1;
    replayWorld.events.length = 0;
    renderer.draw(replayWorld, SCREEN_REPLAY, ui);
    if (replayStep >= replayLog.length || replayWorld.over) {
      screen = SCREEN_TITLE;
      refreshTitleUi();
    }
    return;
  }

  if (screen === SCREEN_PLAY) {
    input.poll();
    if (input.pausePressed()) {
      paused = true;
      screen = SCREEN_PAUSE;
      ui.buttons = [
        { id: 'resume', label: 'Resume', x: ARENA.width / 2 - 110, y: 330, w: 220, h: 52, primary: true },
        { id: 'quit', label: 'Quit to Menu', x: ARENA.width / 2 - 110, y: 396, w: 220, h: 52, primary: false },
      ];
      renderer.draw(world, SCREEN_PAUSE, ui);
      return;
    }
    accumulator += elapsed;
    let guard = 0;
    while (accumulator >= STEP && guard < 5) {
      accumulator -= STEP;
      guard += 1;
      stepGame(input.mask);
      if (screen !== SCREEN_PLAY) break;
    }
    renderer.draw(world, SCREEN_PLAY, ui);
    return;
  }

  if (screen === SCREEN_PAUSE) {
    input.poll();
    if (input.pausePressed()) {
      paused = false;
      screen = SCREEN_PLAY;
    }
    renderer.draw(world, SCREEN_PAUSE, ui);
    return;
  }

  // Game over / win: a still frame.
  renderer.draw(world, screen, ui);
}

function clickButton(x, y) {
  for (const b of ui.buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  }
  return null;
}

canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (canvas.width / rect.width);
  const y = (e.clientY - rect.top) * (canvas.height / rect.height);
  sound.unlock();
  if (screen === SCREEN_REPLAY) {
    screen = SCREEN_TITLE;
    refreshTitleUi();
    return;
  }
  const id = clickButton(x, y);
  if (!id) return;
  if (id === 'campaign') startDive('campaign');
  else if (id === 'free') startDive('free');
  else if (id === 'replay') startReplay();
  else if (id === 'again') startDive(world.mode);
  else if (id === 'menu') { screen = SCREEN_TITLE; refreshTitleUi(); }
  else if (id === 'resume') { paused = false; screen = SCREEN_PLAY; }
  else if (id === 'quit') { screen = SCREEN_TITLE; refreshTitleUi(); }
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    muted = !muted;
    sound.setMuted(muted);
  }
  if (e.code === 'Enter' && screen === SCREEN_TITLE) startDive('campaign');
  if (e.code === 'KeyR' && screen === SCREEN_REPLAY) {
    screen = SCREEN_TITLE;
    refreshTitleUi();
  }
});

// A small read-only handle for play-testing (and nothing else): the page's
// own state, so an automated driver can watch the score move.
window.__abyssal = {
  get score() { return world.score; },
  get stage() { return world.stage; },
  get lives() { return world.player.lives; },
  get kills() { return world.kills; },
  get bombs() { return world.player.bombs; },
  get screen() { return screen; },
  get over() { return world.over; },
  get won() { return world.won; },
  world,
};

// --- boot --------------------------------------------------------------------
if (shotName) {
  // Screenshot mode: stage the scene, draw one frame, signal readiness.
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  if (screen === SCREEN_OVER) {
    // The staged game over shows only the dive that really happened.
    ui.scores = [{ score: world.score, stage: world.stage, kills: world.kills }];
    ui.newMedals = world.kills >= 1 ? ['First Blood'] : [];
    ui.buttons = [];
  } else if (screen === SCREEN_TITLE) {
    refreshTitleUi();
  } else {
    ui.buttons = [];
  }
  world.events.length = 0;
  renderer.draw(world, screen, ui);
  window.__shotReady = true;
} else {
  refreshTitleUi();
  requestAnimationFrame(frame);
}
