// render.js: everything the eye sees. Code-drawn vector art on one canvas —
// no image files. The HUD always shows score at the top, lives in the
// top-left corner and the reef (stage) number at the top-right, and every
// enemy wears its current AI state as a coloured ring and a label.

import { ARENA, STAGES, POWERUP_LINES } from './config.js';
import { linesSummary } from './powerups.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_CLEAR = 'clear';
export const SCREEN_WIN = 'win';
export const SCREEN_REPLAY = 'replay';
export const SCREEN_PAUSE = 'pause';

const STATE_COLOURS = {
  PATROL: '#7fe0a8', CHASE: '#ffb84d', LUNGE: '#ff6b6b', FLEE: '#8fd0ff',
  DRIFT: '#8fd0ff', 'SPIN-UP': '#ffb84d', BARRAGE: '#ff6b6b', DORMANT: '#9aa7b8',
  GLIDE: '#8fd0ff', DIVE: '#ff6b6b', SWEEP: '#ffb84d',
  LURK: '#b78cff', 'INK-CLOUD': '#5a4a8a', AMBUSH: '#ff6b6b', RETREAT: '#8fd0ff',
  PULSE: '#ffb3d9', STING: '#ff6b6b', BLOOM: '#ffd76b',
  SEALED: '#ff9d6b', CRACKED: '#ffb84d', BROKEN: '#9aa7b8',
  GUARD: '#8fd0ff', CHARGE: '#ff6b6b', 'SHELL-UP': '#ffb84d', ENRAGED: '#ff2e63',
  INKSTORM: '#b78cff', TENTACLE: '#ff6b6b', LURE: '#ffd76b', SNAP: '#ff6b6b',
  SWALLOW: '#ffb84d', CORONATION: '#ffd76b', 'PULSE-WAVE': '#ff6b6b', SPAWN: '#b78cff',
};

function stateColour(state) {
  return STATE_COLOURS[state] ?? '#ffffff';
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glowCircle(ctx, x, y, radius, colour, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, colour);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bubbles = [];
    for (let i = 0; i < 46; i += 1) {
      this.bubbles.push({
        x: Math.random() * ARENA.width, y: Math.random() * ARENA.height,
        r: 1 + Math.random() * 3.5, s: 12 + Math.random() * 26,
      });
    }
  }

  draw(world, screen, ui) {
    const ctx = this.ctx;
    ctx.save();
    if (world.shake > 0) {
      const m = world.shake * 8;
      ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
    }
    this.drawBackground(world, ui.time);
    if (screen === SCREEN_TITLE) {
      this.drawTitle(world, ui);
    } else {
      this.drawWorld(world);
      this.drawHud(world, screen);
      if (screen === SCREEN_OVER) this.drawGameOver(world, ui);
      else if (screen === SCREEN_WIN) this.drawWin(world, ui);
      else if (screen === SCREEN_CLEAR) this.drawStageClear(world, ui);
      else if (screen === SCREEN_PAUSE) this.drawPause(world, ui);
      else if (screen === SCREEN_REPLAY) this.drawReplayBanner(world, ui);
    }
    ctx.restore();
    if (world.bombFlash > 0) {
      ctx.fillStyle = `rgba(255,240,200,${world.bombFlash * 0.9})`;
      ctx.fillRect(0, 0, ARENA.width, ARENA.height);
    }
  }

  // --- background ------------------------------------------------------------
  drawBackground(world, time) {
    const ctx = this.ctx;
    const tint = world.stageDef.tint;
    const g = ctx.createLinearGradient(0, 0, 0, ARENA.height);
    g.addColorStop(0, tint);
    g.addColorStop(1, '#050914');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);

    // Light shafts from the surface.
    ctx.save();
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = '#bfe8ff';
    for (let i = 0; i < 5; i += 1) {
      const x = 120 + i * 190 + Math.sin(time * 0.2 + i) * 24;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 70, 0);
      ctx.lineTo(x + 130, ARENA.height);
      ctx.lineTo(x + 30, ARENA.height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Reef silhouettes along the floor.
    ctx.fillStyle = 'rgba(2,10,20,0.55)';
    ctx.beginPath();
    ctx.moveTo(0, ARENA.height);
    for (let x = 0; x <= ARENA.width; x += 40) {
      ctx.lineTo(x, ARENA.height - 26 - Math.abs(Math.sin(x * 0.021 + world.stage)) * 34);
    }
    ctx.lineTo(ARENA.width, ARENA.height);
    ctx.closePath();
    ctx.fill();

    // Drifting bubbles.
    ctx.fillStyle = 'rgba(190,230,255,0.35)';
    for (const b of this.bubbles) {
      const y = ((b.y - time * b.s) % ARENA.height + ARENA.height) % ARENA.height;
      ctx.beginPath();
      ctx.arc(b.x, y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- world -----------------------------------------------------------------
  drawWorld(world) {
    const ctx = this.ctx;
    for (const c of world.inkClouds) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#241a3d';
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    for (const pk of world.pickups) this.drawPickup(pk);
    for (const e of world.enemies) this.drawEnemy(e, world);
    for (const b of world.bolts) {
      ctx.fillStyle = '#ffe27f';
      glowCircle(ctx, b.x, b.y, 10, '#ffe27f', 0.5);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of world.bullets) {
      ctx.fillStyle = '#ff5c8a';
      glowCircle(ctx, b.x, b.y, 12, '#ff5c8a', 0.55);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd7e6';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const pt of world.particles) {
      ctx.globalAlpha = Math.max(0, pt.life * 2);
      ctx.fillStyle = pt.colour;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.drawPlayer(world);
  }

  drawPlayer(world) {
    const ctx = this.ctx;
    const p = world.player;
    if (p.invulnerable > 0 && Math.floor(world.time * 12) % 2 === 0) return; // blink
    const bob = Math.sin(world.time * 3) * 2;
    const x = p.x;
    const y = p.y + bob;

    // Lantern glow.
    glowCircle(ctx, x, y - 6, 64, '#ffe9a8', 0.5);
    // Thrust bubbles.
    if (p.thrust) {
      ctx.fillStyle = 'rgba(190,230,255,0.7)';
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(x - 8 + i * 8, y + 16 + ((world.time * 60 + i * 9) % 14), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Hull: a little lantern-sub.
    ctx.fillStyle = '#ffb84d';
    ctx.beginPath();
    ctx.ellipse(x, y, 18, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8892e';
    ctx.beginPath();
    ctx.ellipse(x, y + 3, 18, 8, 0, 0, Math.PI);
    ctx.fill();
    // Glass dome + light.
    ctx.fillStyle = 'rgba(200,235,255,0.85)';
    ctx.beginPath();
    ctx.arc(x, y - 6, 8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(x, y - 6, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Eye + fin.
    ctx.fillStyle = '#1a2a3a';
    ctx.beginPath();
    ctx.arc(x + 9, y - 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff8a5c';
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.lineTo(x - 26, y - 7);
    ctx.lineTo(x - 26, y + 7);
    ctx.closePath();
    ctx.fill();
    // Shield ring.
    if (p.shieldUp) {
      ctx.strokeStyle = 'rgba(157,255,176,0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawEnemy(e, world) {
    const ctx = this.ctx;
    // Still sliding in from above the arena: hidden until clear of the HUD bar.
    if (e.y < 34) return;
    const flash = e.flash > 0;
    const colour = flash ? '#ffffff' : e.def.colour;
    // Readable AI state: coloured ring + label. Bosses wear only the ring —
    // their name and state already ride the HUD boss bar above.
    const nearPlayer = Math.hypot(e.x - world.player.x, e.y - world.player.y) < 300;
    ctx.strokeStyle = stateColour(e.state);
    ctx.lineWidth = e.isBoss ? 3 : 1.6;
    ctx.globalAlpha = e.isBoss || nearPlayer ? 0.95 : 0.45;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (!e.isBoss && nearPlayer) {
      // Labels ride above the sprite, or below it when it is near the top
      // so they never collide with the HUD bar.
      const below = e.y < 96;
      const stateY = below ? e.y + e.radius + 22 : e.y - e.radius - 10;
      const nameY = below ? e.y + e.radius + 36 : e.y - e.radius - 24;
      ctx.font = '10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = stateColour(e.state);
      ctx.fillText(e.state, e.x, stateY);
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(e.def.short ?? e.def.name, e.x, nameY);
    }

    ctx.fillStyle = colour;
    ctx.strokeStyle = colour;
    switch (e.kind) {
      case 'gloomEel': {
        // Wavy eel body trailing behind a head.
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        for (let i = 1; i <= 4; i += 1) {
          ctx.lineTo(e.x - i * 11, e.y + Math.sin(world.time * 6 + e.seed + i) * 9);
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(e.x, e.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0b1c26';
        ctx.beginPath();
        ctx.arc(e.x + 4, e.y - 3, 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'spikeUrchin': {
        const spinning = e.state === 'SPIN-UP' || e.state === 'BARRAGE';
        ctx.save();
        ctx.translate(e.x, e.y);
        if (spinning) ctx.rotate(world.time * (e.state === 'BARRAGE' ? 9 : 3));
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 10; i += 1) {
          const a = (i / 10) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
          ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'razorRay': {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(20, 4);
        ctx.lineTo(0, 10);
        ctx.lineTo(-20, 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(11,28,38,0.6)';
        ctx.beginPath();
        ctx.arc(6, -1, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'inkSquid': {
        const lurking = e.state === 'LURK';
        ctx.globalAlpha = lurking ? 0.55 : 1;
        ctx.beginPath();
        ctx.arc(e.x, e.y - 2, 12, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(e.x - 12, e.y - 2, 24, 8);
        ctx.lineWidth = 3;
        for (let i = -2; i <= 2; i += 1) {
          ctx.beginPath();
          ctx.moveTo(e.x + i * 5, e.y + 6);
          ctx.quadraticCurveTo(e.x + i * 5 + Math.sin(world.time * 5 + i) * 4, e.y + 16, e.x + i * 5, e.y + 20);
          ctx.stroke();
        }
        ctx.fillStyle = '#0b1c26';
        ctx.beginPath();
        ctx.arc(e.x - 4, e.y - 4, 2, 0, Math.PI * 2);
        ctx.arc(e.x + 4, e.y - 4, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        break;
      }
      case 'crownJelly': {
        ctx.beginPath();
        ctx.arc(e.x, e.y, 15, Math.PI, 0);
        ctx.fill();
        ctx.lineWidth = 2.5;
        for (let i = -2; i <= 2; i += 1) {
          ctx.beginPath();
          ctx.moveTo(e.x + i * 6, e.y + 2);
          ctx.quadraticCurveTo(e.x + i * 6, e.y + 14, e.x + i * 6 + Math.sin(world.time * 4 + i * 2) * 5, e.y + 20);
          ctx.stroke();
        }
        // Crown spikes.
        ctx.fillStyle = '#ffd76b';
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath();
          ctx.moveTo(e.x + i * 7 - 3, e.y - 13);
          ctx.lineTo(e.x + i * 7, e.y - 21);
          ctx.lineTo(e.x + i * 7 + 3, e.y - 13);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      case 'coralGate': {
        // A coral arch blocking the lane; cracks show as it weakens.
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(e.x, e.y + 18, 26, Math.PI, 0);
        ctx.stroke();
        ctx.fillStyle = '#ff9d6b';
        ctx.beginPath();
        ctx.arc(e.x - 24, e.y + 16, 6, 0, Math.PI * 2);
        ctx.arc(e.x + 24, e.y + 16, 6, 0, Math.PI * 2);
        ctx.fill();
        if (e.state === 'CRACKED' || e.state === 'BROKEN') {
          ctx.strokeStyle = '#3a0d0d';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(e.x - 8, e.y - 6);
          ctx.lineTo(e.x + 2, e.y + 6);
          ctx.lineTo(e.x - 4, e.y + 14);
          ctx.stroke();
        }
        break;
      }
      case 'baronBrine': {
        this.drawBossBody(e, '#ff8a5c');
        // Claws.
        ctx.fillStyle = '#e86a3a';
        ctx.beginPath();
        ctx.arc(e.x - 58, e.y + 10, 16, 0, Math.PI * 2);
        ctx.arc(e.x + 58, e.y + 10, 16, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'madameMurk': {
        this.drawBossBody(e, '#b78cff');
        ctx.strokeStyle = '#b78cff';
        ctx.lineWidth = 5;
        for (let i = -3; i <= 3; i += 1) {
          ctx.beginPath();
          ctx.moveTo(e.x + i * 14, e.y + 40);
          ctx.quadraticCurveTo(e.x + i * 16, e.y + 80, e.x + i * 14 + Math.sin(world.time * 3 + i) * 18, e.y + 105);
          ctx.stroke();
        }
        break;
      }
      case 'gildedMaw': {
        this.drawBossBody(e, '#ffd76b');
        // The lure light.
        glowCircle(ctx, e.x, e.y - 78, 30, '#ffe9a8', 0.8);
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(e.x, e.y - 78, 7, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'abyssalQueen': {
        this.drawBossBody(e, '#ff7fc0');
        ctx.fillStyle = '#ffd76b';
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2 + world.time * 0.4;
          ctx.beginPath();
          ctx.moveTo(e.x + Math.cos(a) * 70, e.y + Math.sin(a) * 70);
          ctx.lineTo(e.x + Math.cos(a) * 88, e.y + Math.sin(a) * 88);
          ctx.lineTo(e.x + Math.cos(a + 0.2) * 70, e.y + Math.sin(a + 0.2) * 70);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      default:
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
        ctx.fill();
    }
    // Boss HP bar under the boss.
    if (e.isBoss) {
      const w = 150;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, e.x - w / 2, e.y + e.radius + 14, w, 9, 4);
      ctx.fill();
      ctx.fillStyle = e.hp / e.maxHp <= 0.33 ? '#ff2e63' : e.def.colour;
      roundRect(ctx, e.x - w / 2, e.y + e.radius + 14, w * Math.max(0, e.hp / e.maxHp), 9, 4);
      ctx.fill();
    }
  }

  drawBossBody(e, colour) {
    const ctx = this.ctx;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius * 0.82, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(11,28,38,0.55)';
    ctx.beginPath();
    ctx.arc(e.x - 20, e.y - 10, 7, 0, Math.PI * 2);
    ctx.arc(e.x + 20, e.y - 10, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(e.x - 18, e.y - 12, 2.5, 0, Math.PI * 2);
    ctx.arc(e.x + 22, e.y - 12, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPickup(pk) {
    const ctx = this.ctx;
    const bob = Math.sin(pk.life * 5) * 2;
    if (pk.kind === 'pearl') {
      glowCircle(ctx, pk.x, pk.y + bob, 18, '#ffe9a8', 0.7);
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd76b';
      ctx.beginPath();
      ctx.arc(pk.x - 2, pk.y + bob - 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (pk.kind === 'heart') {
      ctx.fillStyle = '#ff5c8a';
      ctx.beginPath();
      ctx.arc(pk.x - 5, pk.y + bob, 6, 0, Math.PI * 2);
      ctx.arc(pk.x + 5, pk.y + bob, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(pk.x - 10, pk.y + bob + 1);
      ctx.lineTo(pk.x + 10, pk.y + bob + 1);
      ctx.lineTo(pk.x, pk.y + bob + 12);
      ctx.closePath();
      ctx.fill();
    } else {
      const line = POWERUP_LINES.find((l) => l.id === pk.line);
      const colour = line ? line.colour : '#ffffff';
      glowCircle(ctx, pk.x, pk.y + bob, 26, colour, 0.6);
      ctx.fillStyle = '#0b1c26';
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const px = pk.x + Math.cos(a) * 14;
        const py = pk.y + bob + Math.sin(a) * 14;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = colour;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(line ? line.glyph : '?', pk.x, pk.y + bob + 5);
    }
  }

  // --- HUD -------------------------------------------------------------------
  drawHud(world, screen) {
    const ctx = this.ctx;
    const playing = screen === SCREEN_PLAY || screen === SCREEN_REPLAY;
    // Top bar.
    ctx.fillStyle = 'rgba(3,10,20,0.55)';
    ctx.fillRect(0, 0, ARENA.width, 52);
    // Lives, top-left, as little lanterns.
    ctx.textAlign = 'left';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#9fb8cc';
    ctx.fillText('LIVES', 16, 20);
    for (let i = 0; i < Math.max(0, world.player.lives); i += 1) {
      const x = 22 + i * 26;
      glowCircle(ctx, x, 36, 12, '#ffe9a8', 0.7);
      ctx.fillStyle = '#ffb84d';
      ctx.beginPath();
      ctx.arc(x, 36, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(x, 36, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Score, top centre.
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(world.score).padStart(7, '0'), ARENA.width / 2, 30);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#9fb8cc';
    ctx.fillText('SCORE', ARENA.width / 2, 46);
    // Combo under the score, on a dark pill so it stays readable when a
    // foe drifts across the top of the playfield.
    if (world.combo >= 2) {
      const label = `COMBO x${world.combo}  ·  x${world.multiplier}`;
      ctx.font = 'bold 14px system-ui, sans-serif';
      const w = ctx.measureText(label).width + 24;
      ctx.fillStyle = 'rgba(3,10,20,0.65)';
      roundRect(ctx, ARENA.width / 2 - w / 2, 54, w, 22, 11);
      ctx.fill();
      ctx.fillStyle = world.multiplier >= 3 ? '#ffd76b' : '#7fe0ff';
      ctx.fillText(label, ARENA.width / 2, 70);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(ARENA.width / 2 - 60, 81, 120, 4);
      ctx.fillStyle = '#7fe0ff';
      ctx.fillRect(ARENA.width / 2 - 60, 81, 120 * (world.comboTimer / 4), 4);
    }
    // Reef (stage) number, top-right.
    ctx.textAlign = 'right';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    const stageLabel = world.mode === 'free'
      ? `FREE DIVE · WAVE ${world.wave}`
      : `REEF ${world.stage}/12`;
    ctx.fillText(stageLabel, ARENA.width - 16, 22);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#9fb8cc';
    ctx.fillText(world.stageDef.name.toUpperCase(), ARENA.width - 16, 38);
    ctx.fillStyle = '#9fb8cc';
    ctx.fillText(`${world.pearls} pearl${world.pearls === 1 ? '' : 's'}`, ARENA.width - 16, 68);

    // Boss bar, top centre under the score.
    if (world.boss && !world.boss.dead) {
      const b = world.boss;
      const w = 420;
      const x = ARENA.width / 2 - w / 2;
      const y = 88;
      const bossLabel = `${b.def.name}  ·  ${b.state}`;
      ctx.font = 'bold 13px system-ui, sans-serif';
      const lw = ctx.measureText(bossLabel).width + 20;
      ctx.fillStyle = 'rgba(3,10,20,0.65)';
      roundRect(ctx, ARENA.width / 2 - lw / 2, y - 18, lw, 20, 10);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = b.def.colour;
      ctx.fillText(bossLabel, ARENA.width / 2, y - 4);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      roundRect(ctx, x, y, w, 12, 6);
      ctx.fill();
      ctx.fillStyle = b.hp / b.maxHp <= 0.33 ? '#ff2e63' : b.def.colour;
      roundRect(ctx, x, y, w * Math.max(0, b.hp / b.maxHp), 12, 6);
      ctx.fill();
    }

    // Bottom-left: bombs. Bottom-right: upgrade lines.
    ctx.textAlign = 'left';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = '#9fb8cc';
    ctx.fillText('BOMBS [X]', 16, ARENA.height - 44);
    for (let i = 0; i < world.player.bombs; i += 1) {
      ctx.fillStyle = '#ff9d6b';
      ctx.beginPath();
      ctx.arc(24 + i * 22, ARENA.height - 26, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(24 + i * 22, ARENA.height - 26, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    const lines = linesSummary(world.player.lines);
    ctx.textAlign = 'right';
    let lx = ARENA.width - 16;
    for (const l of lines) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillStyle = l.mark > 0 ? l.colour : 'rgba(159,184,204,0.5)';
      ctx.fillText(`${l.glyph} ${'●'.repeat(l.mark)}${'○'.repeat(l.marks - l.mark)}`, lx, ARENA.height - 22);
      lx -= 78;
    }
    ctx.fillStyle = '#9fb8cc';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('UPGRADES', ARENA.width - 16, ARENA.height - 40);

    // Toast, centre.
    if (world.toastTimer > 0 && world.toast) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#000000';
      ctx.shadowBlur = 8;
      ctx.fillText(world.toast, ARENA.width / 2, 150);
      ctx.shadowBlur = 0;
    }
    if (playing && world.stageClear) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillStyle = '#ffe27f';
      ctx.fillText('REEF CLEAR!', ARENA.width / 2, ARENA.height / 2 - 10);
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`Stage bonus +${500 * world.stage}`, ARENA.width / 2, ARENA.height / 2 + 22);
    }
  }

  // --- screens -----------------------------------------------------------------
  dim(ctx) {
    ctx.fillStyle = 'rgba(3,8,18,0.72)';
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);
  }

  drawButtons(ctx, buttons) {
    ctx.textAlign = 'center';
    for (const b of buttons) {
      ctx.fillStyle = b.primary ? '#ffb84d' : 'rgba(255,255,255,0.12)';
      roundRect(ctx, b.x, b.y, b.w, b.h, 8);
      ctx.fill();
      ctx.strokeStyle = b.primary ? '#ffd76b' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, b.x, b.y, b.w, b.h, 8);
      ctx.stroke();
      ctx.fillStyle = b.primary ? '#1a2a3a' : '#ffffff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 6);
    }
  }

  drawTitle(world, ui) {
    const ctx = this.ctx;
    // A living reef behind the title: reuse the world with a demo dive.
    this.drawWorld(world);
    this.dim(ctx);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('M A R A   V O S S   ·   L A N T E R N - O N E', ARENA.width / 2, 108);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('ABYSSAL', ARENA.width / 2, 178);
    ctx.fillText('LANTERN', ARENA.width / 2, 244);
    ctx.fillStyle = '#7fe0ff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Hunt of the Nine Reefs', ARENA.width / 2, 282);
    ctx.fillStyle = '#d7e6f2';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Twelve reefs. Four reef bosses. Six upgrade lines. One lantern.', ARENA.width / 2, 316);
    ctx.fillText('Chain kills for combos — pearls feed the score, and heavy fire breaks Coral Gates.', ARENA.width / 2, 340);
    ctx.fillStyle = '#9fb8cc';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Move: WASD / arrows · Fire: Space / Z / click · Bomb: X · Pause: P · Mute: M', ARENA.width / 2, 372);
    ctx.fillText('Read each foe’s ring: it always shows its AI state — PATROL, CHASE, LUNGE, ENRAGED…', ARENA.width / 2, 396);
    this.drawButtons(ctx, ui.buttons);
    ctx.fillStyle = '#9fb8cc';
    ctx.font = '12px system-ui, sans-serif';
    if (ui.bestScore > 0) ctx.fillText(`Best dive: ${ui.bestScore.toLocaleString('en-US')} pts · ${ui.medalsEarned}/8 medals`, ARENA.width / 2, 588);
    ctx.fillText('An original game: code-drawn art, synthesised sound, no network.', ARENA.width / 2, 610);
  }

  drawGameOver(world, ui) {
    const ctx = this.ctx;
    this.dim(ctx);
    ctx.textAlign = 'center';
    ctx.fillStyle = world.won ? '#ffe27f' : '#ff6b6b';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(world.won ? 'THE ABYSS IS LIT' : 'THE LANTERN GOES DARK', ARENA.width / 2, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(
      world.won
        ? 'All twelve reefs are clear. Mara Voss brings the light home.'
        : `Mara's dive ended on reef ${world.stage} — ${world.stageDef.name}.`,
      ARENA.width / 2, 186,
    );
    // Final score, big.
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#9fb8cc';
    ctx.fillText('FINAL SCORE', ARENA.width / 2, 232);
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(world.score).padStart(7, '0'), ARENA.width / 2, 292);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#d7e6f2';
    ctx.fillText(`Reef ${world.stage}/12 · ${world.kills} foes sunk · ${world.pearls} pearls · best combo x${world.bestCombo}`, ARENA.width / 2, 326);
    // Medals earned this dive.
    if (ui.newMedals.length > 0) {
      ctx.fillStyle = '#ffd76b';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(`Medals earned: ${ui.newMedals.join(' · ')}`, ARENA.width / 2, 356);
    }
    // Best scores.
    ctx.fillStyle = '#9fb8cc';
    ctx.font = '13px system-ui, sans-serif';
    const scores = ui.scores.slice(0, 5);
    scores.forEach((s, i) => {
      ctx.fillText(`${i + 1}. ${s.score.toLocaleString('en-US')} — reef ${s.stage} · ${s.kills} sunk`, ARENA.width / 2, 388 + i * 20);
    });
    this.drawButtons(ctx, ui.buttons);
  }

  drawWin(world, ui) {
    this.drawGameOver(world, ui);
  }

  drawStageClear(world, ui) {
    // The HUD already shows REEF CLEAR; keep the world visible behind it.
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fb8cc';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Next reef: ' + (STAGES[Math.min(world.stage, 11)].name ?? ''), ARENA.width / 2, ARENA.height / 2 + 52);
  }

  drawPause(world, ui) {
    const ctx = this.ctx;
    this.dim(ctx);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('PAUSED', ARENA.width / 2, 260);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#d7e6f2';
    ctx.fillText('P or Esc to resume · M to mute', ARENA.width / 2, 296);
    this.drawButtons(ctx, ui.buttons);
  }

  drawReplayBanner(world, ui) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(3,10,20,0.7)';
    ctx.fillRect(0, ARENA.height - 34, ARENA.width, 34);
    ctx.fillStyle = '#ffe27f';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`REPLAY — ${ui.replayLabel} · click anywhere or press R to return`, ARENA.width / 2, ARENA.height - 12);
  }
}
