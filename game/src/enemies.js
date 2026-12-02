// enemies.js: the creatures of the reefs. Each enemy kind is a small state
// machine — the current state is always readable (a coloured ring and a
// label), so the player can learn what a foe is about to do. Bosses get a
// bigger machine with telegraphed attacks and an ENRAGED phase under 33% HP.

import { ARENA } from './config.js';
import { range } from './random.js';

let nextId = 1;

/** Make an enemy of `kind` at (x, y); `stage` scales its toughness. */
export function spawnEnemy(kind, def, x, y, stage, rng) {
  return {
    id: nextId++,
    kind,
    def,
    x, y,
    vx: 0, vy: 0,
    hp: def.hp + Math.floor((stage - 1) / 3),
    maxHp: def.hp + Math.floor((stage - 1) / 3),
    radius: def.radius,
    state: def.states[0],
    stateTime: 0,
    shootTimer: 1 + (rng ? rng() : 0) * 2,
    flash: 0,
    dead: false,
    seed: (rng ? rng() : 0) * Math.PI * 2,
    anchorY: y,
  };
}

/** Make a boss from a BOSSES table entry. */
export function spawnBoss(key, def, stage, rng) {
  const boss = spawnEnemy(key, def, ARENA.width / 2, -def.radius * 2, stage, rng);
  boss.isBoss = true;
  boss.hp = def.hp + (stage - 1) * 40;
  boss.maxHp = boss.hp;
  boss.phase = 0;
  return boss;
}

/**
 * Step one enemy's AI. `world` carries the player, the rng and a `fire`
 * callback (enemy, speed, angle) for bullets. Returns nothing; mutates `e`.
 */
export function stepEnemy(e, dt, world) {
  const p = world.player;
  e.stateTime += dt;
  if (e.flash > 0) e.flash -= dt;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = e.def.speed;

  switch (e.kind) {
    case 'gloomEel': {
      // PATROL (sine swim) -> CHASE (close in) -> LUNGE (dash) -> FLEE (retreat up)
      if (e.state === 'PATROL') {
        e.x += Math.sin(e.stateTime * 2 + e.seed) * 40 * dt;
        e.y += 26 * dt;
        if (dist < 220) setState(e, 'CHASE');
        if (e.y > ARENA.height * 0.55) setState(e, 'FLEE');
      } else if (e.state === 'CHASE') {
        e.x += (dx / dist) * speed * dt;
        e.y += (dy / dist) * speed * 0.6 * dt;
        if (dist < 110) setState(e, 'LUNGE');
        if (dist > 300) setState(e, 'PATROL');
      } else if (e.state === 'LUNGE') {
        e.x += (dx / dist) * speed * 3.2 * dt;
        e.y += (dy / dist) * speed * 3.2 * dt;
        if (e.stateTime > 0.5) setState(e, 'FLEE');
      } else {
        e.y -= 90 * dt;
        if (e.y < -40 || e.stateTime > 1.2) { e.y = -30; setState(e, 'PATROL'); }
      }
      break;
    }
    case 'spikeUrchin': {
      // DRIFT down -> SPIN-UP (telegraph) -> BARRAGE (radial shots) -> DORMANT
      if (e.state === 'DRIFT') {
        e.y += speed * dt;
        e.x += Math.sin(e.stateTime * 1.4 + e.seed) * 24 * dt;
        if (e.stateTime > 2.2) setState(e, 'SPIN-UP');
      } else if (e.state === 'SPIN-UP') {
        if (e.stateTime > 0.7) { setState(e, 'BARRAGE'); fireRadial(world, e, 6, 130); }
      } else if (e.state === 'BARRAGE') {
        e.y += 10 * dt;
        if (e.stateTime > 0.8) setState(e, 'DORMANT');
      } else {
        e.y += 14 * dt;
        if (e.stateTime > 2.5) setState(e, 'DRIFT');
      }
      break;
    }
    case 'razorRay': {
      // GLIDE across -> DIVE at the player -> SWEEP back up
      if (e.state === 'GLIDE') {
        e.x += (e.seed > Math.PI ? -1 : 1) * speed * dt;
        e.y += 18 * dt;
        if (e.x < 30 || e.x > ARENA.width - 30) setState(e, 'DIVE');
        if (e.stateTime > 3) setState(e, 'DIVE');
      } else if (e.state === 'DIVE') {
        e.x += (dx / dist) * speed * 2.4 * dt;
        e.y += (dy / dist) * speed * 2.4 * dt;
        if (e.stateTime > 0.7) setState(e, 'SWEEP');
      } else {
        e.y -= 120 * dt;
        if (e.y < -30) { e.y = -30; e.x = range(world.rng, 60, ARENA.width - 60); setState(e, 'GLIDE'); }
      }
      break;
    }
    case 'inkSquid': {
      // LURK (slow, faint) -> INK-CLOUD (blinds a patch) -> AMBUSH (fires) -> RETREAT
      if (e.state === 'LURK') {
        e.y += 22 * dt;
        e.x += Math.sin(e.stateTime + e.seed) * 30 * dt;
        if (e.stateTime > 2.6) { setState(e, 'INK-CLOUD'); world.spawnInkCloud(e.x, e.y); }
      } else if (e.state === 'INK-CLOUD') {
        if (e.stateTime > 0.6) { setState(e, 'AMBUSH'); fireAimed(world, e, 150, 3); }
      } else if (e.state === 'AMBUSH') {
        e.y += 40 * dt;
        if (e.stateTime > 0.9) setState(e, 'RETREAT');
      } else {
        e.y -= 70 * dt;
        if (e.y < 40 || e.stateTime > 1.4) setState(e, 'LURK');
      }
      break;
    }
    case 'crownJelly': {
      // PULSE (bob) -> DRIFT -> STING (aimed shots) -> BLOOM (radial burst)
      if (e.state === 'PULSE') {
        e.y += Math.sin(e.stateTime * 3) * 18 * dt + 8 * dt;
        if (e.stateTime > 1.8) setState(e, 'DRIFT');
      } else if (e.state === 'DRIFT') {
        e.y += speed * dt;
        e.x += Math.cos(e.stateTime * 1.2 + e.seed) * 36 * dt;
        if (e.stateTime > 2.0) setState(e, 'STING');
      } else if (e.state === 'STING') {
        if (e.stateTime > 0.5) { setState(e, 'BLOOM'); fireAimed(world, e, 170, 2); }
      } else {
        if (e.stateTime > 0.6) { fireRadial(world, e, 8, 120); setState(e, 'PULSE'); }
      }
      break;
    }
    case 'coralGate': {
      // SEALED -> CRACKED (half HP) -> BROKEN (dies). It never moves; it
      // blocks a lane and only heavy fire clears it in time.
      e.state = e.hp > e.maxHp * 0.66 ? 'SEALED' : e.hp > e.maxHp * 0.33 ? 'CRACKED' : 'BROKEN';
      break;
    }
    default: {
      // Bosses run their own machine below.
      stepBoss(e, dt, world);
    }
  }
}

function setState(e, state) {
  e.state = state;
  e.stateTime = 0;
}

/** Boss AI: entrance, then a pattern per state; ENRAGED below 33% HP. */
export function stepBoss(b, dt, world) {
  const p = world.player;
  const hpFrac = b.hp / b.maxHp;
  if (hpFrac <= 0.33 && b.state !== 'ENRAGED') {
    setState(b, 'ENRAGED');
    world.onBossEnraged(b);
    return;
  }
  const dx = p.x - b.x;
  const dy = p.y - b.y;
  const dist = Math.hypot(dx, dy) || 1;
  const rage = b.state === 'ENRAGED' ? 1.6 : 1;

  // Entrance: swim down from above the arena before the fight starts.
  if (b.y < 100) {
    b.y += 60 * dt;
    return;
  }

  switch (b.kind) {
    case 'baronBrine': {
      if (b.state === 'GUARD') {
        b.x += Math.sin(b.stateTime * 0.9) * 60 * dt;
        if (b.stateTime > 2.2) setState(b, 'CHARGE');
      } else if (b.state === 'CHARGE') {
        b.x += (dx / dist) * 300 * rage * dt;
        b.y += (dy / dist) * 180 * rage * dt;
        if (b.stateTime > 0.8) setState(b, 'SHELL-UP');
      } else if (b.state === 'SHELL-UP') {
        b.y = Math.min(b.y + 30 * dt, 150);
        if (b.stateTime > 1.2) { fireRadial(world, b, 10, 140); setState(b, 'GUARD'); }
      } else { // ENRAGED
        b.x += (dx / dist) * 200 * dt;
        if (b.stateTime > 1.0) { fireRadial(world, b, 12, 165); setState(b, 'CHARGE'); }
      }
      break;
    }
    case 'madameMurk': {
      if (b.state === 'LURK') {
        b.x += Math.sin(b.stateTime * 0.7) * 50 * dt;
        if (b.stateTime > 2.4) setState(b, 'INKSTORM');
      } else if (b.state === 'INKSTORM') {
        if (b.stateTime > 0.4) {
          world.spawnInkCloud(b.x + range(world.rng, -80, 80), b.y + range(world.rng, 40, 120));
          fireRadial(world, b, 8, 135);
          setState(b, 'TENTACLE');
        }
      } else if (b.state === 'TENTACLE') {
        b.x += (dx / dist) * 90 * dt;
        if (b.stateTime > 1.6) { fireAimed(world, b, 210, 5); setState(b, 'LURK'); }
      } else { // ENRAGED
        if (b.stateTime > 0.7) {
          world.spawnInkCloud(b.x + range(world.rng, -100, 100), b.y + 90);
          fireRadial(world, b, 10, 170);
          setState(b, 'TENTACLE');
        }
      }
      break;
    }
    case 'gildedMaw': {
      if (b.state === 'LURE') {
        b.x += Math.sin(b.stateTime * 0.8) * 70 * dt;
        if (b.stateTime > 2.0) setState(b, 'SNAP');
      } else if (b.state === 'SNAP') {
        b.x += (dx / dist) * 340 * rage * dt;
        b.y += (dy / dist) * 200 * rage * dt;
        if (b.stateTime > 0.6) { fireAimed(world, b, 230, 4); setState(b, 'SWALLOW'); }
      } else if (b.state === 'SWALLOW') {
        b.y = Math.min(b.y + 40 * dt, 170);
        if (b.stateTime > 1.1) { fireRadial(world, b, 12, 150); setState(b, 'LURE'); }
      } else { // ENRAGED
        b.x += (dx / dist) * 240 * dt;
        if (b.stateTime > 0.8) { fireAimed(world, b, 250, 6); setState(b, 'SNAP'); }
      }
      break;
    }
    case 'abyssalQueen': {
      if (b.state === 'CORONATION') {
        b.x = ARENA.width / 2 + Math.sin(b.stateTime * 0.5) * 90;
        if (b.stateTime > 2.6) setState(b, 'PULSE-WAVE');
      } else if (b.state === 'PULSE-WAVE') {
        if (b.stateTime > 0.5) { fireRadial(world, b, 14, 145); setState(b, 'SPAWN'); }
      } else if (b.state === 'SPAWN') {
        if (b.stateTime > 0.9) { world.spawnMinions(b, 3); setState(b, 'CORONATION'); }
      } else { // ENRAGED
        if (b.stateTime > 0.6) { fireRadial(world, b, 16, 180); setState(b, 'PULSE-WAVE'); }
      }
      break;
    }
    default:
      break;
  }
  // Bosses never leave the top half.
  b.y = Math.max(60, Math.min(260, b.y));
  b.x = Math.max(b.radius, Math.min(ARENA.width - b.radius, b.x));
}

function fireRadial(world, e, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    world.fireEnemyBullet(e.x, e.y, Math.cos(a) * speed, Math.sin(a) * speed);
  }
}

function fireAimed(world, e, speed, count) {
  const p = world.player;
  const base = Math.atan2(p.y - e.y, p.x - e.x);
  for (let i = 0; i < count; i += 1) {
    const a = base + (i - (count - 1) / 2) * 0.16;
    world.fireEnemyBullet(e.x, e.y, Math.cos(a) * speed, Math.sin(a) * speed);
  }
}
