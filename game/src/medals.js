// medals.js: achievements, saved scores and the last dive's replay. All
// three persist in localStorage, so a medal, a best score and a replay
// survive closing the tab.

import { MEDALS, HIGHSCORE_KEY, MEDALS_KEY, REPLAY_KEY, MAX_HIGH_SCORES } from './config.js';

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable: the dive still counts, it just is not saved.
  }
}

export function loadMedals() {
  const earned = readJson(MEDALS_KEY, []);
  return MEDALS.map((m) => ({ ...m, earned: earned.includes(m.id) }));
}

export function earnMedal(id) {
  const earned = readJson(MEDALS_KEY, []);
  if (earned.includes(id)) return false;
  earned.push(id);
  writeJson(MEDALS_KEY, earned);
  return true;
}

export function loadScores() {
  return readJson(HIGHSCORE_KEY, []);
}

export function saveScore(entry) {
  const scores = loadScores();
  scores.push(entry);
  scores.sort((a, b) => b.score - a.score);
  const kept = scores.slice(0, MAX_HIGH_SCORES);
  writeJson(HIGHSCORE_KEY, kept);
  return kept;
}

export function saveReplay(replay) {
  writeJson(REPLAY_KEY, replay);
}

export function loadReplay() {
  return readJson(REPLAY_KEY, null);
}
