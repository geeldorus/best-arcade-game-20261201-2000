// shots.js: the screenshot scenes behind ?shot=cover|title|boss|over. Each
// one plays the real rules forward from a fresh world for a fixed number of
// steps, steered by a simple autopilot, so the frame is what a real dive
// looks like and the same seed always gives the same frame.

import { ARENA, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { IN_FIRE, IN_LEFT, IN_RIGHT, IN_UP, IN_DOWN } from './input.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE_SECONDS = 30;
const BOSS_SECONDS = 34;
const END_LIMIT_SECONDS = 600;

/** Steer toward the nearest foe, keep clear of bullets and closing foes, always firing. */
function autopilot(world) {
  const p = world.player;
  let mask = IN_FIRE;
  // Dodge: a bullet close ahead pushes us sideways.
  for (const b of world.bullets) {
    const dx = b.x - p.x;
    const dy = b.y - p.y;
    if (Math.abs(dx) < 90 && dy < 0 && dy > -160) {
      mask |= dx >= 0 ? IN_LEFT : IN_RIGHT;
      return mask;
    }
  }
  // Shove away from any foe closing in on us.
  for (const e of world.enemies) {
    if (e.dead) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d < 130 && d > 0) {
      if (Math.abs(dx) > 20) mask |= dx > 0 ? IN_RIGHT : IN_LEFT;
      if (dy > 0) mask |= IN_DOWN;
      else mask |= IN_UP;
      return mask;
    }
  }
  // Chase: drift toward the lowest live enemy.
  let target = null;
  for (const e of world.enemies) {
    if (e.dead || e.kind === 'coralGate') continue;
    if (!target || e.y > target.y) target = e;
  }
  if (target) {
    if (target.x < p.x - 14) mask |= IN_LEFT;
    else if (target.x > p.x + 14) mask |= IN_RIGHT;
    if (target.y < p.y - 240) mask |= IN_UP;
    else if (target.y > p.y - 120) mask |= IN_DOWN;
  } else {
    if (p.x < ARENA.width / 2 - 10) mask |= IN_RIGHT;
    else if (p.x > ARENA.width / 2 + 10) mask |= IN_LEFT;
  }
  return mask;
}

/** Fire and chase, but never dodge: the end scene's reckless pilot. */
function recklessPilot(world) {
  const p = world.player;
  let mask = IN_FIRE;
  let target = null;
  for (const e of world.enemies) {
    if (e.dead || e.kind === 'coralGate') continue;
    if (!target || e.y > target.y) target = e;
  }
  if (target) {
    if (target.x < p.x - 14) mask |= IN_LEFT;
    else if (target.x > p.x + 14) mask |= IN_RIGHT;
    if (target.y < p.y - 240) mask |= IN_UP;
  }
  return mask;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * cover: a busy mid-dive on reef 1. title: the title over a live demo dive.
 * boss: Baron Brine mid-fight on reef 3, after a scored opening. over: a
 * real game over with a score, from a reckless pilot who never dodges.
 */
export function stageShot(name, world) {
  if (name === 'title') {
    world.reset();
    for (let i = 0; i < 18 / STEP; i += 1) world.step(STEP, autopilot(world));
    return { screen: SCREEN_TITLE };
  }
  if (name === 'boss') {
    world.reset();
    world.stage = 3;
    // Score an opening first: twenty seconds of reef-3 waves.
    for (let i = 0; i < 20 / STEP; i += 1) world.step(STEP, autopilot(world));
    world.spawnedThisStage = 20; // boss due on the next step
    for (let i = 0; i < BOSS_SECONDS / STEP; i += 1) {
      world.step(STEP, autopilot(world));
      if (world.boss) break;
    }
    for (let i = 0; i < 12 / STEP; i += 1) world.step(STEP, autopilot(world));
    return { screen: SCREEN_PLAY };
  }
  if (name === 'over') {
    world.reset();
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      if (world.step(STEP, recklessPilot(world)) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER };
  }
  // cover: step until the reef is busy (5+ foes, at least one well into the
  // playfield) and the score has had time to build, then one more second.
  world.reset();
  for (let i = 0; i < 45 / STEP; i += 1) {
    world.step(STEP, autopilot(world));
    if (world.over) break;
    const deepest = world.enemies.reduce((m, e) => Math.max(m, e.y), -999);
    if (world.time > 12 && world.enemies.length >= 5 && deepest > 220) break;
  }
  for (let i = 0; i < 1 / STEP; i += 1) {
    world.step(STEP, autopilot(world));
    if (world.over) break;
  }
  return { screen: SCREEN_PLAY };
}
