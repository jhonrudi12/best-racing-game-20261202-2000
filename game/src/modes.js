// Race modes: Quick Race, Championship and Time Trial. A race holds the cars,
// the countdown, the timer, positions, particles and the result table; a
// championship strings six races together with points and standings.
import { TOTAL_LAPS, POINTS, AI_COUNT, KMH, STEP } from './config.js';
import { spawnCar, stepCar, collideCars, raceOrder } from './physics.js';
import { createDriver, driveAI } from './ai.js';
import { createRandom, clamp } from './rng.js';
import { CARS } from './cars.js';

const AI_NAMES = ['Vex', 'Mara', 'Juno', 'Kip', 'Sable', 'Rook', 'Iris', 'Dax'];
const COUNTDOWN = 3.6;

/** Build a race: the player plus seven AI rivals on the grid (one car in trial). */
export function createRace(track, playerDef, mode, opts) {
  const rng = createRandom(opts?.seed ?? ((Math.random() * 4294967296) >>> 0));
  const cars = [];
  const drivers = new Map();
  const used = new Set([playerDef.id]);
  const grid = [];
  for (let i = 0; i < 8; i += 1) grid.push(i);
  // Shuffle the grid so the player does not always start in the same spot.
  for (let i = grid.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [grid[i], grid[j]] = [grid[j], grid[i]];
  }
  const playerSlot = mode === 'trial' ? 0 : grid[0];
  const player = spawnCar(track, playerDef, playerSlot, true, 'You');
  cars.push(player);
  // The player gets a driver too: it takes over for screenshot autopilot and
  // cruises the car home after the player crosses the finish line.
  drivers.set(player, createDriver(rng, 0.97));
  if (mode !== 'trial') {
    for (let i = 0; i < AI_COUNT; i += 1) {
      let def = CARS[Math.floor(rng() * CARS.length)];
      let guard = 0;
      while (used.has(def.id) && guard < 20) {
        def = CARS[Math.floor(rng() * CARS.length)];
        guard += 1;
      }
      used.add(def.id);
      const car = spawnCar(track, def, grid[i + 1], false, AI_NAMES[i % AI_NAMES.length]);
      cars.push(car);
      drivers.set(car, createDriver(rng, 0.87 + rng() * 0.1));
    }
  }
  return {
    track, mode, cars, player, drivers, rng,
    phase: 'countdown', countT: COUNTDOWN, lastCount: 4,
    time: 0, raceTime: 0, goAt: 0,
    results: null, winner: null,
    shake: 0, particles: [], skids: [], rain: [],
    message: '', messageT: 0,
    lapLed: { 1: true }, lastAtLap3: false, lap3Checked: false,
    ghost: opts?.ghost || [], ghostT: 0, ghostSamples: [], lapSamples: [],
    trialBest: opts?.trialBest || 0,
    finishedCount: 0,
  };
}

/** Advance the race one fixed step. playerCtl is the player's input for it. */
export function stepRace(race, playerCtl, dt, hooks) {
  race.time += dt;
  // Rain streaks drift down over the frame, faster when the player is fast.
  if (race.track.weather === 'rain') {
    const r = race.rng;
    for (let i = 0; i < 3; i += 1) {
      race.rain.push({ x: r() * 1280, y: -20, v: 620 + r() * 260, len: 14 + r() * 12 });
    }
    for (let i = race.rain.length - 1; i >= 0; i -= 1) {
      const drop = race.rain[i];
      drop.y += drop.v * dt;
      drop.x -= drop.v * 0.25 * dt;
      if (drop.y > 720) race.rain.splice(i, 1);
    }
    if (race.rain.length > 220) race.rain.splice(0, race.rain.length - 220);
  }

  if (race.phase === 'countdown') {
    race.countT -= dt;
    const shown = Math.ceil(race.countT);
    if (shown !== race.lastCount && shown >= 0) {
      race.lastCount = shown;
      if (hooks?.onBeep) hooks.onBeep(shown === 0);
    }
    if (race.countT <= 0) {
      race.phase = 'race';
      race.goAt = race.time;
      for (const car of race.cars) car.goTime = race.time;
      if (hooks?.onBeep) hooks.onBeep(true);
    }
    return;
  }
  if (race.phase !== 'race') return;
  race.raceTime += dt;

  const gripScale = race.track.weather === 'rain' ? 0.86 : 1;
  for (const car of race.cars) {
    // A finished car keeps cruising on autopilot so the field can complete;
    // the results wait a short grace period after the player finishes.
    const ctl = car.isPlayer
      ? (car.finished ? driveAI(race.drivers.get(car), car, race, dt, race.time, race.rng) : playerCtl)
      : driveAI(race.drivers.get(car), car, race, dt, race.time, race.rng);
    const ev = stepCar(car, ctl, dt, race.track, gripScale, race.raceTime);
    if (ev.boosted && car.isPlayer && hooks?.onBoost) hooks.onBoost();
    if (ev.lapDone) {
      if (car.isPlayer) {
        if (race.lapLed[ev.lapDone.lap] && hooks?.onLapLed) hooks.onLapLed(ev.lapDone.lap);
        if (hooks?.onLap) hooks.onLap(ev.lapDone);
        if (race.mode === 'trial') {
          if (car.bestLap > 0 && (race.trialBest === 0 || car.bestLap < race.trialBest)) {
            race.ghost = race.lapSamples;
            if (hooks?.onGhost) hooks.onGhost(car.bestLap);
          }
          race.lapSamples = [];
        }
        race.lapLed[car.lap] = true;
      }
    }
    if (ev.finished && hooks?.onFinish) hooks.onFinish(car);
    // Drift smoke and skid marks.
    if (car.drift) {
      race.particles.push({ x: car.x, y: car.y, vx: (race.rng() - 0.5) * 30, vy: (race.rng() - 0.5) * 30, life: 0.7, max: 0.7, size: 10 + race.rng() * 8, kind: 'smoke' });
      race.skids.push({ x: car.x, y: car.y, ang: car.angle, life: 5 });
      if (race.skids.length > 400) race.skids.splice(0, race.skids.length - 400);
    }
    if (car.boostT > 0.9) {
      race.particles.push({ x: car.x, y: car.y, vx: 0, vy: 0, life: 0.3, max: 0.3, size: 6, kind: 'spark' });
    }
  }
  const hits = collideCars(race.cars.filter((c) => !c.finished));
  if (hits.length > 0) {
    race.shake = Math.min(10, race.shake + 5);
    if (hits.some(([a, b]) => a.isPlayer || b.isPlayer) && hooks?.onThud) hooks.onThud();
  }
  if (race.shake > 0) race.shake = Math.max(0, race.shake - dt * 22);

  // Positions, lap leadership and the lap-3 check.
  const order = raceOrder(race.cars);
  order.forEach((car, i) => { car.pos = i + 1; });
  if (race.player.lap >= 1 && race.player.lap <= TOTAL_LAPS) {
    if (race.player.pos !== 1) race.lapLed[race.player.lap] = false;
  }
  if (!race.lap3Checked && race.player.lap === 3) {
    race.lap3Checked = true;
    race.lastAtLap3 = race.player.pos === 8;
  }
  // Time-trial ghost sampling: one sample per lap, every tenth of a second.
  if (race.mode === 'trial' && !race.player.finished) {
    race.ghostT += dt;
    if (race.ghostT >= 0.1) {
      race.ghostT = 0;
      race.lapSamples.push({ x: race.player.x, y: race.player.y, t: race.raceTime - race.player.lapStart });
    }
  }
  // Particles age.
  for (let i = race.particles.length - 1; i >= 0; i -= 1) {
    const p = race.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) race.particles.splice(i, 1);
  }
  for (let i = race.skids.length - 1; i >= 0; i -= 1) {
    race.skids[i].life -= dt;
    if (race.skids[i].life <= 0) race.skids.splice(i, 1);
  }

  const finished = race.cars.filter((c) => c.finished);
  const playerDoneAt = race.player.finished ? race.player.finishTime : 0;
  const graceOver = race.player.finished && race.raceTime - playerDoneAt > 25;
  if (finished.length === race.cars.length || graceOver || race.raceTime > 420) {
    race.phase = 'done';
    race.results = buildResults(race);
  }
}

/** The final table: position, driver, times, points. */
export function buildResults(race) {
  const order = raceOrder(race.cars);
  return order.map((car, i) => ({
    pos: i + 1,
    name: car.name,
    car: car.def,
    isPlayer: car.isPlayer,
    totalTime: car.finished ? car.finishTime : race.raceTime,
    bestLap: car.bestLap,
    laps: car.lapTimes.length,
    points: race.mode === 'champ' ? POINTS[i] || 0 : 0,
    padsHit: car.padsHit,
    driftTime: car.driftTime,
    offTime: car.offTime,
    speedMax: car.speedMax,
    timeTo200: car.timeTo200,
    finished: car.finished,
  }));
}

/** Championship state: six rounds, points and standings. */
export function createChampionship() {
  return { round: 0, standings: {}, resultsByRound: [], wins: 0, streak: 0, done: false };
}

export function applyChampResult(champ, trackId, results) {
  for (const r of results) {
    const key = r.isPlayer ? 'You' : r.name;
    champ.standings[key] = (champ.standings[key] || 0) + r.points;
  }
  champ.resultsByRound.push({ trackId, results });
  const playerResult = results.find((r) => r.isPlayer);
  if (playerResult?.pos === 1) {
    champ.wins += 1;
    champ.streak += 1;
  } else {
    champ.streak = 0;
  }
  champ.round += 1;
  if (champ.round >= 6) champ.done = true;
}

export function champTable(champ) {
  return Object.entries(champ.standings)
    .map(([name, points]) => ({ name, points }))
    .sort((a, b) => b.points - a.points);
}

/** Format a time in seconds as M:SS.mmm. */
export function fmtTime(t) {
  if (!t || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}

/** Format a lap time as SS.mmm. */
export function fmtLap(t) {
  if (!t || !Number.isFinite(t)) return '--.---';
  return `${t.toFixed(3)}s`;
}
