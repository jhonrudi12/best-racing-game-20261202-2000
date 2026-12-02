// Feats (20 achievements), best-lap records and career stats, all kept in
// localStorage. Unlocking a feat queues a toast for the player.
import { STORE } from './config.js';
import { CARS } from './cars.js';

export const FEATS = [
  { id: 'first-win', name: 'First Win', desc: 'Win a race.' },
  { id: 'front-runner', name: 'Front Runner', desc: 'Lead a whole lap from start to finish.' },
  { id: 'clean-lap', name: 'Clean Lap', desc: 'Finish a lap without leaving the track or touching another car.' },
  { id: 'drift-king', name: 'Drift King', desc: 'Drift for 5 seconds in a single race.' },
  { id: 'hat-trick', name: 'Hat-Trick', desc: 'Win 3 races in a row in a championship.' },
  { id: 'champion', name: 'Champion', desc: 'Win a championship.' },
  { id: 'time-trialist', name: 'Time Trialist', desc: 'Set a best lap on 3 different tracks.' },
  { id: 'speed-demon', name: 'Speed Demon', desc: 'Reach 330 km/h.' },
  { id: 'boost-master', name: 'Boost Master', desc: 'Hit 8 boost pads in one race.' },
  { id: 'comeback-kid', name: 'Comeback Kid', desc: 'Win after being last at the start of lap 3.' },
  { id: 'photo-finish', name: 'Photo Finish', desc: 'Win a race by less than half a second.' },
  { id: 'grand-tour', name: 'Grand Tour', desc: 'Race on all 6 circuits.' },
  { id: 'car-collector', name: 'Car Collector', desc: 'Win races with 3 different cars.' },
  { id: 'rain-master', name: 'Rain Master', desc: 'Win a race in the rain.' },
  { id: 'launch-control', name: 'Launch Control', desc: 'Reach 200 km/h within 4 seconds of the green light.' },
  { id: 'podium', name: 'On the Podium', desc: 'Finish in the top 3.' },
  { id: 'marathon', name: 'Marathon', desc: 'Complete a full 6-race championship.' },
  { id: 'ghost-buster', name: 'Ghost Buster', desc: 'Beat your own ghost in a time trial.' },
  { id: 'shortcut-seeker', name: 'Shortcut Seeker', desc: 'Spend 8 seconds off the track in one race.' },
  { id: 'solarwind-legend', name: 'Solarwind Legend', desc: 'Unlock 10 other feats.' },
];

function readJSON(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be off: feats then last this visit only.
  }
}

export function createStore() {
  const state = {
    feats: readJSON(STORE.feats, {}),
    records: readJSON(STORE.records, {}),
    stats: readJSON(STORE.stats, { wins: 0, races: 0, winStreak: 0, tracksRaced: [], carsWon: [], podiums: 0 }),
    toasts: [],
  };

  function save() {
    writeJSON(STORE.feats, state.feats);
    writeJSON(STORE.records, state.records);
    writeJSON(STORE.stats, state.stats);
  }

  return {
    state,
    /** Unlock a feat; returns true only the first time it is earned. */
    unlock(id) {
      if (state.feats[id]) return false;
      const feat = FEATS.find((f) => f.id === id);
      if (!feat) return false;
      state.feats[id] = Date.now();
      state.toasts.push({ title: `Feat unlocked: ${feat.name}`, desc: feat.desc, t: 0 });
      save();
      if (id !== 'solarwind-legend' && Object.keys(state.feats).length >= 11) {
        this.unlock('solarwind-legend');
      }
      return true;
    },
    unlocked(id) {
      return !!state.feats[id];
    },
    unlockedCount() {
      return Object.keys(state.feats).length;
    },
    record(trackId) {
      return state.records[trackId] || 0;
    },
    /** Save a best lap; returns true when it beats the old record. */
    saveRecord(trackId, time, ghost) {
      const old = state.records[trackId];
      const beaten = old && time < old.time;
      if (!old || time < old.time) {
        state.records[trackId] = { time, ghost: ghost || old?.ghost || [] };
        save();
        return { improved: true, beaten: !!beaten };
      }
      return { improved: false, beaten: false };
    },
    recordCount() {
      return Object.keys(state.records).length;
    },
    addStats(patch) {
      Object.assign(state.stats, patch);
      save();
    },
    save,
  };
}
