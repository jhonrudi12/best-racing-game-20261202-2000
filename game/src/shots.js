// The screenshot scenes behind ?shot=start|play|champ|end. Each one plays the
// real rules forward from a fresh race for a fixed condition, steered by the
// same AI driver that steers opponents, so the frame is what a real race
// looks like and the same seed always gives the same frame.
import { STEP, KMH } from './config.js';
import { CARS } from './cars.js';
import { createRace, stepRace, createChampionship, applyChampResult } from './modes.js';
import { createDriver, driveAI } from './ai.js';
import { createRandom } from './rng.js';
import { SCREEN_TITLE, SCREEN_RACE, SCREEN_RESULTS, SCREEN_STANDINGS } from './render.js';

const MAX_STEPS = 60 * 240;

/** Step a race forward with the AI driving the player's car. */
function simulate(race, until) {
  const driver = race.drivers.get(race.player);
  for (let step = 0; step < MAX_STEPS; step += 1) {
    if (race.phase === 'done') break;
    const ctl = driveAI(driver, race.player, race, STEP, race.time, race.rng);
    stepRace(race, ctl, STEP, null);
    if (until && until(race)) break;
  }
  return race;
}

function autopilotRace(track, seed, carIndex, mode, skill) {
  const race = createRace(track, CARS[carIndex], mode || 'quick', { seed });
  race.drivers.set(race.player, createDriver(createRandom(seed + 5), skill || 0.96));
  return race;
}

/**
 * Stage the named scene and return the view model the renderer draws.
 * start: title over a live demo race. play: mid-race, lap 2. champ: the
 * standings after round one. end: the results table of a finished race.
 */
export function stageShot(name, seed, tracks, store) {
  const base = {
    store, tracks, mode: 'quick',
    selectedTrack: 0, selectedCar: 1,
    champ: createChampionship(), race: null, demo: null, toasts: [],
  };
  if (name === 'play') {
    const race = autopilotRace(tracks[0], seed, 1);
    // Lap 2, the first moment the player tops 250 km/h — a real high-speed frame.
    simulate(race, (r) => r.player.lap === 2 && Math.abs(r.player.speed) * KMH > 250);
    race.message = 'LAP 2';
    race.messageT = 10;
    return { ...base, screen: SCREEN_RACE, race, selectedTrack: 0 };
  }
  if (name === 'champ') {
    const race = autopilotRace(tracks[0], seed, 0, 'champ', 0.99);
    simulate(race, (r) => r.phase === 'done');
    const champ = createChampionship();
    applyChampResult(champ, tracks[0].id, race.results);
    return { ...base, screen: SCREEN_STANDINGS, champ, race, selectedTrack: 0 };
  }
  if (name === 'end') {
    const race = autopilotRace(tracks[0], seed, 0, 'quick', 0.99);
    simulate(race, (r) => r.phase === 'done');
    return { ...base, screen: SCREEN_RESULTS, race, selectedTrack: 0 };
  }
  // start (and anything else): title over a demo race already underway.
  const demo = autopilotRace(tracks[0], seed, 1);
  simulate(demo, (r) => r.raceTime > 8);
  return { ...base, screen: SCREEN_TITLE, demo };
}
