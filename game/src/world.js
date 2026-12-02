// world.js: the dive itself. One World holds the player, enemies, bullets,
// pickups, score, combo and stage flow, and steps them all at a fixed rate
// from a seed — so the same seed and the same inputs always play the same
// dive, which is what makes replays and screenshots reproducible.

import {
  ARENA, STEP, STAGES, ENEMIES, BOSSES, PLAYER, PLAYER_START_LIVES,
  PLAYER_START_BOMBS, COMBO_WINDOW_SECONDS, BOMB_BASE_RADIUS,
  PEARL_VALUE, POWERUP_LINES, FREE_DIVE_WAVE_SECONDS,
} from './config.js';
import { makeRng, range, pick, chance } from './random.js';
import { spawnEnemy, spawnBoss, stepEnemy } from './enemies.js';
import { rollDrop, applyPowerup, powerupLabel, DROP_KIND_POWERUP, DROP_KIND_PEARL, DROP_KIND_HEART } from './powerups.js';
import { IN_UP, IN_DOWN, IN_LEFT, IN_RIGHT, IN_FIRE, IN_BOMB } from './input.js';

export const EVENT_NONE = 0;
export const EVENT_OVER = 1;
export const EVENT_STAGE_CLEAR = 2;
export const EVENT_WIN = 4;

// Spawn patterns a stage draws from, in order, as the dive goes on.
const PATTERNS = ['line', 'arc', 'swarm', 'eelPack', 'gate', 'mixed'];

export class World {
  constructor(seed, mode) {
    this.seed = seed;
    this.mode = mode; // 'campaign' | 'free'
    this.rng = makeRng(seed);
    this.reset();
  }

  reset() {
    this.rng = makeRng(this.seed);
    this.time = 0;
    this.stepCount = 0;
    this.stage = 1;
    this.player = {
      x: ARENA.width / 2, y: ARENA.height - 90,
      radius: PLAYER.radius,
      lives: PLAYER_START_LIVES,
      bombs: PLAYER_START_BOMBS,
      lines: { twin: 1, spread: 0, nova: 0, shield: 0, magnet: 0, fin: 0 },
      shieldUp: false,
      shieldTimer: 0,
      invulnerable: 0,
      fireTimer: 0,
      thrust: 0,
    };
    this.enemies = [];
    this.bullets = []; // enemy bullets
    this.bolts = []; // player bolts
    this.pickups = [];
    this.particles = [];
    this.inkClouds = [];
    this.score = 0;
    this.pearls = 0;
    this.kills = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.bestCombo = 0;
    this.boss = null;
    this.bossSpawned = false;
    this.spawnTimer = 1.2;
    this.patternIndex = 0;
    this.spawnedThisStage = 0;
    this.stageKills = 0;
    this.stageDamageTaken = false;
    this.stageTime = 0;
    this.wave = 1;
    this.waveTimer = 0;
    this.over = false;
    this.won = false;
    this.stageClear = false;
    this.stageClearTimer = 0;
    this.toast = '';
    this.toastTimer = 0;
    this.events = [];
    this.bombFlash = 0;
    this.shake = 0;
  }

  get stageDef() {
    return STAGES[Math.min(this.stage, STAGES.length) - 1];
  }

  get multiplier() {
    return 1 + Math.floor(this.combo / 8);
  }

  get playerSpeed() {
    return PLAYER.baseSpeed * (1 + 0.12 * (this.player.lines.fin ?? 0));
  }

  get bombRadius() {
    return BOMB_BASE_RADIUS * (1 + 0.25 * (this.player.lines.nova ?? 0));
  }

  get magnetRadius() {
    return 60 + 70 * (this.player.lines.magnet ?? 0);
  }

  // --- spawning ------------------------------------------------------------
  spawnWave() {
    const pattern = PATTERNS[this.patternIndex % PATTERNS.length];
    this.patternIndex += 1;
    const stage = this.stage;
    const count = 4 + Math.min(5, Math.floor(stage / 2));
    const kinds = ['gloomEel', 'spikeUrchin', 'razorRay', 'inkSquid', 'crownJelly'];
    const available = kinds.slice(0, Math.min(kinds.length, 2 + Math.floor(stage / 2)));
    if (pattern === 'line') {
      const kind = pick(this.rng, available);
      const y = -30;
      for (let i = 0; i < count; i += 1) {
        this.enemies.push(spawnEnemy(kind, ENEMIES[kind], 90 + i * ((ARENA.width - 180) / Math.max(1, count - 1)), y, stage, this.rng));
      }
    } else if (pattern === 'arc') {
      const kind = pick(this.rng, available);
      for (let i = 0; i < count; i += 1) {
        const t = i / Math.max(1, count - 1);
        this.enemies.push(spawnEnemy(kind, ENEMIES[kind], 80 + t * (ARENA.width - 160), -30 - Math.sin(t * Math.PI) * 90, stage, this.rng));
      }
    } else if (pattern === 'swarm') {
      for (let i = 0; i < count + 2; i += 1) {
        this.enemies.push(spawnEnemy('razorRay', ENEMIES.razorRay, range(this.rng, 60, ARENA.width - 60), range(this.rng, -140, -30), stage, this.rng));
      }
    } else if (pattern === 'eelPack') {
      for (let i = 0; i < 3; i += 1) {
        this.enemies.push(spawnEnemy('gloomEel', ENEMIES.gloomEel, range(this.rng, 80, ARENA.width - 80), -40 - i * 50, stage, this.rng));
      }
    } else if (pattern === 'gate') {
      if (stage >= 4) {
        const x = range(this.rng, 200, ARENA.width - 200);
        this.enemies.push(spawnEnemy('coralGate', ENEMIES.coralGate, x, -40, stage, this.rng));
        this.enemies.push(spawnEnemy('coralGate', ENEMIES.coralGate, ARENA.width - x, -40, stage, this.rng));
      } else {
        this.enemies.push(spawnEnemy('crownJelly', ENEMIES.crownJelly, ARENA.width / 2, -40, stage, this.rng));
      }
    } else {
      for (let i = 0; i < count; i += 1) {
        const kind = pick(this.rng, available);
        this.enemies.push(spawnEnemy(kind, ENEMIES[kind], range(this.rng, 60, ARENA.width - 60), range(this.rng, -160, -30), stage, this.rng));
      }
    }
    this.spawnedThisStage += count;
  }

  spawnBossIfDue() {
    const bossKey = this.stageDef.boss;
    if (!bossKey || this.bossSpawned) return;
    if (this.spawnedThisStage >= 14 + this.stage * 2) {
      this.boss = spawnBoss(bossKey, BOSSES[bossKey], this.stage, this.rng);
      this.enemies.push(this.boss);
      this.bossSpawned = true;
      this.toast = `${BOSSES[bossKey].name} — ${BOSSES[bossKey].title}`;
      this.toastTimer = 3;
      this.events.push('boss');
    }
  }

  spawnMinions(boss, count) {
    for (let i = 0; i < count; i += 1) {
      this.enemies.push(spawnEnemy('crownJelly', ENEMIES.crownJelly, boss.x + range(this.rng, -90, 90), boss.y + 40, this.stage, this.rng));
    }
  }

  spawnInkCloud(x, y) {
    this.inkClouds.push({ x, y, radius: 70, life: 2.2 });
  }

  fireEnemyBullet(x, y, vx, vy) {
    this.bullets.push({ x, y, vx, vy, radius: 6 });
  }

  onBossEnraged(boss) {
    this.toast = `${boss.def.name} is ENRAGED!`;
    this.toastTimer = 2.5;
    this.events.push('enraged');
    this.shake = 0.4;
  }

  // --- player actions --------------------------------------------------------
  fireBolts() {
    const p = this.player;
    const twin = p.lines.twin ?? 1;
    const spread = p.lines.spread ?? 0;
    const angles = [];
    for (let i = 0; i < twin; i += 1) {
      const off = (i - (twin - 1) / 2) * 12;
      angles.push({ dx: off, dy: -PLAYER.boltSpeed, x: p.x + off });
    }
    for (let s = 1; s <= spread; s += 1) {
      angles.push({ dx: -90 * s, dy: -PLAYER.boltSpeed * 0.92, x: p.x - 10 * s });
      angles.push({ dx: 90 * s, dy: -PLAYER.boltSpeed * 0.92, x: p.x + 10 * s });
    }
    for (const a of angles) {
      this.bolts.push({ x: a.x, y: p.y - 16, vx: a.dx, vy: a.dy, radius: 4, damage: PLAYER.boltDamage });
    }
    this.events.push('shoot');
  }

  dropBomb() {
    const p = this.player;
    if (p.bombs <= 0 || this.bombFlash > 0) return;
    p.bombs -= 1;
    this.bombFlash = 0.5;
    this.shake = 0.5;
    const r = this.bombRadius;
    for (const e of this.enemies) {
      if (Math.hypot(e.x - p.x, e.y - p.y) < r + e.radius) this.damageEnemy(e, 12);
    }
    this.bullets = [];
    this.events.push('bomb');
  }

  damageEnemy(e, damage) {
    e.hp -= damage;
    e.flash = 0.12;
    if (e.hp <= 0 && !e.dead) this.killEnemy(e);
  }

  killEnemy(e) {
    e.dead = true;
    this.kills += 1;
    this.stageKills += 1;
    this.combo += 1;
    this.comboTimer = COMBO_WINDOW_SECONDS;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    this.addScore(e.def.value);
    this.burst(e.x, e.y, e.def.colour, e.isBoss ? 40 : 12);
    this.events.push('enemyDie');
    if (e.isBoss) {
      this.addScore(1000 * this.stage); // boss bounty on top of the kill value
      this.events.push('bossDown');
      this.boss = null;
      this.clearStage();
      return;
    }
    const drop = rollDrop(this.rng, e.def.value);
    if (drop) {
      this.pickups.push({
        kind: drop.kind, line: drop.line ?? null,
        x: e.x, y: e.y, vy: 46, radius: 12, life: 9,
      });
      if (drop.kind === DROP_KIND_PEARL && (drop.count ?? 1) > 1) {
        this.pickups.push({ kind: DROP_KIND_PEARL, line: null, x: e.x + 14, y: e.y, vy: 46, radius: 12, life: 9 });
      }
    }
  }

  addScore(base) {
    this.score += base * this.multiplier;
  }

  burst(x, y, colour, count) {
    for (let i = 0; i < count; i += 1) {
      const a = this.rng() * Math.PI * 2;
      const s = 40 + this.rng() * 160;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + this.rng() * 0.5, colour, size: 2 + this.rng() * 3 });
    }
  }

  hurtPlayer() {
    const p = this.player;
    if (p.invulnerable > 0 || this.over) return;
    if (p.shieldUp) {
      p.shieldUp = false;
      p.invulnerable = 1.2;
      this.events.push('shieldBreak');
      this.burst(p.x, p.y, '#9dffb0', 16);
      return;
    }
    p.lives -= 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.stageDamageTaken = true;
    this.shake = 0.6;
    this.burst(p.x, p.y, '#ff6b6b', 24);
    this.events.push('hurt');
    if (p.lives <= 0) {
      this.over = true;
      this.events.push('over');
    } else {
      p.invulnerable = PLAYER.invulnerableSeconds;
    }
  }

  clearStage() {
    this.stageClear = true;
    this.stageClearTimer = 2.2;
    this.addScore(500 * this.stage);
    this.events.push('stageClear');
    if (this.mode === 'campaign' && this.stage >= STAGES.length) {
      this.won = true;
      this.over = true;
      this.events.push('win');
    }
  }

  nextStage() {
    this.stage += 1;
    this.stageClear = false;
    this.enemies = [];
    this.bullets = [];
    this.bolts = [];
    this.pickups = [];
    this.inkClouds = [];
    this.boss = null;
    this.bossSpawned = false;
    this.spawnedThisStage = 0;
    this.stageKills = 0;
    this.stageDamageTaken = false;
    this.stageTime = 0;
    this.patternIndex = 0;
    this.spawnTimer = 1.0;
    this.player.x = ARENA.width / 2;
    this.player.y = ARENA.height - 90;
    this.player.invulnerable = 1.5;
    this.events.push('stage');
  }

  // --- the fixed step ----------------------------------------------------------
  step(dt, mask) {
    if (this.over) return EVENT_OVER;
    this.time += dt;
    this.stepCount += 1;
    const p = this.player;

    if (this.stageClear) {
      this.stageClearTimer -= dt;
      this.stepParticles(dt);
      if (this.stageClearTimer <= 0 && !this.won) this.nextStage();
      return this.won ? EVENT_WIN : EVENT_STAGE_CLEAR;
    }

    this.stageTime += dt;
    if (this.mode === 'free') {
      this.waveTimer += dt;
      if (this.waveTimer >= FREE_DIVE_WAVE_SECONDS) {
        this.waveTimer = 0;
        this.wave += 1;
        this.toast = `Free Dive — wave ${this.wave}`;
        this.toastTimer = 2;
      }
    }

    // Movement
    let mx = 0;
    let my = 0;
    if (mask & IN_LEFT) mx -= 1;
    if (mask & IN_RIGHT) mx += 1;
    if (mask & IN_UP) my -= 1;
    if (mask & IN_DOWN) my += 1;
    if (mx !== 0 && my !== 0) { mx *= 0.7071; my *= 0.7071; }
    const speed = this.playerSpeed;
    p.x = Math.max(p.radius, Math.min(ARENA.width - p.radius, p.x + mx * speed * dt));
    p.y = Math.max(p.radius + 40, Math.min(ARENA.height - p.radius, p.y + my * speed * dt));
    p.thrust = Math.abs(mx) + Math.abs(my) > 0 ? 1 : 0;

    // Firing
    p.fireTimer -= dt;
    if ((mask & IN_FIRE) && p.fireTimer <= 0) {
      p.fireTimer = PLAYER.fireInterval;
      this.fireBolts();
    }
    if (mask & IN_BOMB) this.dropBomb();

    // Shield recharge: a shield mark re-arms after 12s / 8s / 5s.
    if ((p.lines.shield ?? 0) > 0 && !p.shieldUp) {
      p.shieldTimer += dt;
      const recharge = [0, 12, 8, 5][p.lines.shield] ?? 12;
      if (p.shieldTimer >= recharge) {
        p.shieldUp = true;
        p.shieldTimer = 0;
        this.events.push('shieldReady');
      }
    }
    if (p.invulnerable > 0) p.invulnerable -= dt;
    if (this.bombFlash > 0) this.bombFlash -= dt;
    if (this.shake > 0) this.shake -= dt;
    if (this.toastTimer > 0) this.toastTimer -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Spawning. Non-boss reefs end once their quota is sunk; boss reefs
    // keep spawning until the boss arrives, and the boss's death clears them.
    const quota = this.mode === 'campaign' && !this.stageDef.boss ? 16 + this.stage * 2 : Infinity;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && !this.boss && this.spawnedThisStage < quota) {
      this.spawnWave();
      const interval = this.mode === 'free'
        ? Math.max(2.2, 4.5 - this.wave * 0.15)
        : Math.max(2.6, 5.2 - this.stage * 0.22);
      this.spawnTimer = interval;
    }
    if (this.mode === 'campaign') this.spawnBossIfDue();

    // Enemies
    for (const e of this.enemies) {
      if (e.dead) continue;
      stepEnemy(e, dt, this);
      if (e.y > ARENA.height + 60 || e.x < -80 || e.x > ARENA.width + 80) {
        if (!e.isBoss && e.kind !== 'coralGate') e.dead = true;
      }
    }

    // Player bolts
    for (const b of this.bolts) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.x < -20 || b.x > ARENA.width + 20) b.dead = true;
    }
    // Enemy bullets
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.y > ARENA.height + 20 || b.x < -20 || b.x > ARENA.width + 20) b.dead = true;
    }

    // Bolt vs enemy
    for (const b of this.bolts) {
      if (b.dead) continue;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(b.x - e.x, b.y - e.y) < b.radius + e.radius) {
          b.dead = true;
          this.damageEnemy(e, b.damage);
          break;
        }
      }
    }
    // Bullet vs player
    for (const b of this.bullets) {
      if (b.dead) continue;
      if (Math.hypot(b.x - p.x, b.y - p.y) < b.radius + p.radius * 0.85) {
        b.dead = true;
        this.hurtPlayer();
        if (this.over) return EVENT_OVER;
      }
    }
    // Enemy vs player (contact)
    for (const e of this.enemies) {
      if (e.dead || e.isBoss) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.radius * 0.85) {
        this.damageEnemy(e, 2);
        this.hurtPlayer();
        if (this.over) return EVENT_OVER;
      }
    }
    // Boss contact
    if (this.boss && !this.boss.dead) {
      const b = this.boss;
      if (Math.hypot(b.x - p.x, b.y - p.y) < b.radius * 0.8 + p.radius) {
        this.hurtPlayer();
        if (this.over) return EVENT_OVER;
      }
    }

    // Pickups: drift down, magnet pulls pearls, player collects.
    const magnetR = this.magnetRadius;
    for (const pk of this.pickups) {
      pk.life -= dt;
      if (pk.life <= 0) { pk.dead = true; continue; }
      const d = Math.hypot(p.x - pk.x, p.y - pk.y);
      if (pk.kind === DROP_KIND_PEARL && d < magnetR) {
        pk.x += ((p.x - pk.x) / (d || 1)) * 320 * dt;
        pk.y += ((p.y - pk.y) / (d || 1)) * 320 * dt;
      } else {
        pk.y += pk.vy * dt;
      }
      if (d < p.radius + pk.radius + 6) {
        pk.dead = true;
        if (pk.kind === DROP_KIND_PEARL) {
          this.pearls += 1;
          this.addScore(PEARL_VALUE);
          this.events.push('pickup');
        } else if (pk.kind === DROP_KIND_HEART) {
          p.lives = Math.min(5, p.lives + 1);
          this.events.push('pickup');
        } else if (pk.kind === DROP_KIND_POWERUP) {
          const result = applyPowerup(p.lines, pk.line);
          if (result && result.maxed) {
            this.pearls += 10;
            this.addScore(PEARL_VALUE * 10);
          } else if (result) {
            this.toast = powerupLabel(result);
            this.toastTimer = 2;
          }
          this.events.push('powerup');
        }
      }
    }

    // Ink clouds: standing in one drains the combo.
    for (const c of this.inkClouds) {
      c.life -= dt;
      if (c.life <= 0) { c.dead = true; continue; }
      if (Math.hypot(p.x - c.x, p.y - c.y) < c.radius) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    this.stepParticles(dt);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.bullets = this.bullets.filter((b) => !b.dead);
    this.bolts = this.bolts.filter((b) => !b.dead);
    this.pickups = this.pickups.filter((b) => !b.dead);
    this.inkClouds = this.inkClouds.filter((b) => !b.dead);
    // A non-boss reef clears once its quota is spawned and nothing is left.
    if (this.mode === 'campaign' && !this.stageDef.boss && !this.stageClear
        && this.spawnedThisStage >= 16 + this.stage * 2 && this.enemies.length === 0) {
      this.clearStage();
    }
    return EVENT_NONE;
  }

  stepParticles(dt) {
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
  }
}
