// powerups.js: the six upgrade lines and what each mark buys. A pickup
// raises its line one mark (max 3); a line already maxed pays pearls
// instead, so nothing is ever wasted. Drops also include pearls and hearts.

import { POWERUP_LINES, POWERUP_DROP_CHANCE, HEART_DROP_CHANCE } from './config.js';
import { pick, chance } from './random.js';

export const DROP_KIND_POWERUP = 'powerup';
export const DROP_KIND_PEARL = 'pearl';
export const DROP_KIND_HEART = 'heart';

/** Roll what a slain enemy drops: usually nothing, sometimes a power-up. */
export function rollDrop(rng, enemyValue) {
  if (chance(rng, HEART_DROP_CHANCE)) return { kind: DROP_KIND_HEART, line: null };
  if (chance(rng, POWERUP_DROP_CHANCE)) return { kind: DROP_KIND_POWERUP, line: pick(rng, POWERUP_LINES).id };
  // Small foes still scatter a pearl or two for the combo economy.
  if (enemyValue <= 150 && chance(rng, 0.5)) return { kind: DROP_KIND_PEARL, line: null, count: 1 };
  return null;
}

/** Apply a power-up pickup to the player's upgrade lines. Returns a label. */
export function applyPowerup(lines, lineId) {
  const line = POWERUP_LINES.find((l) => l.id === lineId);
  if (!line) return null;
  const current = lines[lineId] ?? 0;
  if (current >= line.marks) return { line, mark: current, maxed: true };
  lines[lineId] = current + 1;
  return { line, mark: current + 1, maxed: false };
}

/** Human line for the pickup toast, e.g. "Twin Lance Mk II". */
export function powerupLabel(result) {
  if (!result) return '';
  return `${result.line.name} Mk ${['I', 'II', 'III'][result.mark - 1] ?? 'I'}`;
}

/** The six lines, each with its mark, for the HUD and the dossier. */
export function linesSummary(lines) {
  return POWERUP_LINES.map((l) => ({ id: l.id, name: l.name, glyph: l.glyph, colour: l.colour, mark: lines[l.id] ?? 0, marks: l.marks }));
}
