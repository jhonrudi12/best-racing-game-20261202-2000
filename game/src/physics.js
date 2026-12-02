// Car dynamics, track projection, checkpoint/lap logic and collisions.
// A car is a point with a heading and a scalar speed; the track projection
// turns its position into progress along the centreline, which is what laps,
// positions and the AI all read.
import { CAR_RADIUS, TOTAL_LAPS, KMH } from './config.js';
import { projectOntoTrack, sampleAt } from './tracks.js';
import { clamp, wrapAngle } from './rng.js';

/** Top speed in track units per second for a car definition. */
export function topSpeedUnits(def) {
  return def.top / KMH;
}

/** Place a car on the grid: two columns, staggered rows behind the start line. */
export function spawnCar(track, def, slot, isPlayer, driverName) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 46 + row * 52;
  const side = col === 0 ? -20 : 20;
  const s = sampleAt(track, -back);
  const nx = Math.cos(s.ang + Math.PI / 2);
  const ny = Math.sin(s.ang + Math.PI / 2);
  return {
    def, isPlayer, name: driverName,
    x: s.x + nx * side, y: s.y + ny * side,
    angle: s.ang, speed: 0, steer: 0, slip: 0,
    idx: s.index, prog: -back, progRaw: -back, lateral: side,
    lap: 0, lapStart: 0, lapTimes: [], bestLap: 0,
    finished: false, finishTime: 0, pos: slot + 1,
    offTrack: false, drift: false, driftTime: 0, offTime: 0,
    boostT: 0, boostCd: 0, padsHit: 0, collisions: 0,
    ledLap: false, lastLapClean: true, lapClean: true,
    speedMax: 0, timeTo200: -1, goTime: 0,
  };
}

/**
 * Advance one car one step. ctl is { throttle 0..1, brake 0..1, steer -1..1 }.
 * gripScale is 1 on a dry track, lower in the rain. Returns small event flags.
 */
export function stepCar(car, ctl, dt, track, gripScale, raceTime) {
  const def = car.def;
  const top = topSpeedUnits(def) * (car.boostT > 0 ? 1.32 : 1);
  const events = { boosted: false, collided: false };
  const grip = def.grip * gripScale;

  // Longitudinal: accelerate, brake, reverse, drag.
  if (ctl.throttle > 0) {
    const pull = 300 * def.accel * (car.offTrack ? 0.55 : 1) * (car.boostT > 0 ? 1.5 : 1);
    car.speed += pull * ctl.throttle * dt * Math.max(0.15, 1 - (car.speed / top) * 0.85);
  }
  if (ctl.brake > 0) {
    if (car.speed > 12) car.speed -= 560 * ctl.brake * dt;
    else car.speed -= 220 * ctl.brake * dt; // reverse
  }
  car.speed -= car.speed * 0.10 * dt;
  if (car.offTrack) car.speed -= car.speed * 0.35 * dt;
  // Reverse is capped hard: without this the brake-at-standstill drag
  // equilibrium would let a car reverse far faster than it should.
  car.speed = clamp(car.speed, -90, top * 1.4);

  // Drifting: hard steering at speed trades grip for rotation and smoke.
  const wantDrift = Math.abs(ctl.steer) > 0.72 && car.speed > top * 0.5 && ctl.throttle > 0.2;
  car.drift = wantDrift;
  if (wantDrift) {
    car.driftTime += dt;
    car.speed -= car.speed * 0.22 * dt;
  }

  // Steering: less bite as speed rises, more when drifting.
  const speedRatio = clamp(Math.abs(car.speed) / top, 0, 1);
  let turnRate = def.handling * 2.7 * (1 - 0.5 * speedRatio) * grip;
  if (wantDrift) turnRate *= 1.45;
  const dir = car.speed >= 0 ? 1 : -1;
  car.steer = ctl.steer;
  car.angle += ctl.steer * turnRate * dt * dir;
  car.angle = wrapAngle(car.angle);
  car.slip += ((wantDrift ? ctl.steer * 0.42 : 0) - car.slip) * Math.min(1, dt * 6);

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  if (car.speed > car.speedMax) car.speedMax = car.speed;
  if (car.timeTo200 < 0 && car.goTime > 0 && car.speed * KMH >= 200) {
    car.timeTo200 = raceTime - car.goTime;
  }

  // Project back onto the centreline and advance unwrapped progress.
  const p = projectOntoTrack(track, car.x, car.y, car.idx);
  car.idx = p.index;
  car.lateral = p.lateral;
  const wasOff = car.offTrack;
  car.offTrack = Math.abs(p.lateral) > track.width / 2 + 2;
  if (car.offTrack) {
    car.offTime += dt;
    car.lapClean = false;
  }
  if (!wasOff && car.offTrack) events.leftTrack = true;

  let delta = p.prog - car.progRaw;
  if (delta > track.length / 2) delta -= track.length;
  else if (delta < -track.length / 2) delta += track.length;
  const maxAdvance = Math.abs(car.speed) * dt * 1.7 + 5;
  delta = clamp(delta, -12, maxAdvance);
  car.prog += delta;
  car.progRaw = p.prog;

  // Boost pads: a pad near the car's progress and position fires once per pass.
  if (car.boostCd > 0) car.boostCd -= dt;
  if (car.boostCd <= 0) {
    for (let i = 0; i < track.boostPads.length; i += 1) {
      const pad = track.boostPads[i];
      const dx = car.x - pad.x;
      const dy = car.y - pad.y;
      if (dx * dx + dy * dy < 36 * 36) {
        car.boostT = 1.25;
        car.boostCd = 2.5;
        car.padsHit += 1;
        events.boosted = true;
        break;
      }
    }
  }
  if (car.boostT > 0) car.boostT -= dt;

  // Lap bookkeeping: prog crosses a multiple of the track length.
  const lap = Math.floor(car.prog / track.length) + 1;
  if (lap !== car.lap) {
    if (car.lap >= 1 && car.lap <= TOTAL_LAPS) {
      const lapTime = raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
      events.lapDone = { lap: car.lap, time: lapTime, clean: car.lapClean };
    }
    car.lap = lap;
    car.lapStart = raceTime;
    car.lapClean = true;
    if (lap > TOTAL_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = raceTime;
      events.finished = true;
    }
  }
  return events;
}

/** Push overlapping cars apart and bleed a little speed; returns pairs that hit. */
export function collideCars(cars) {
  const hits = [];
  const minD = CAR_RADIUS * 2 - 2;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const push = (minD - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      // A shunt from behind pushes the front car forward and slows the
      // rear car: the speed difference is shared, not just bled away.
      const rel = (b.speed - a.speed) * 0.12;
      a.speed = clamp(a.speed + rel, -90, topSpeedUnits(a.def) * 1.4);
      b.speed = clamp(b.speed - rel, -90, topSpeedUnits(b.def) * 1.4);
      a.speed *= 0.985;
      b.speed *= 0.985;
      a.collisions += 1;
      b.collisions += 1;
      a.lapClean = false;
      b.lapClean = false;
      hits.push([a, b]);
    }
  }
  return hits;
}

/** Order cars by race progress: finished first by time, then by lap and prog. */
export function raceOrder(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    if (a.lap !== b.lap) return b.lap - a.lap;
    return b.prog - a.prog;
  });
}
