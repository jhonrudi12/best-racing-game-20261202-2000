// Opponent drivers: they follow the racing line, brake for corners, make
// mistakes, and rubber-band so the field stays close for a whole race.
// The same driver steers the player car in screenshot scenes (autopilot).
import { curvatureAhead, sampleAt } from './tracks.js';
import { topSpeedUnits } from './physics.js';
import { clamp, wrapAngle } from './rng.js';

const LOOKAHEAD = 150;

/** Per-driver state: skill, line offset, mistake timer, aggression. */
export function createDriver(rng, skill) {
  return {
    skill, // 0.86 .. 1.0, scales top speed and cornering nerve
    offset: (rng() - 0.5) * 46, // preferred line offset from the centreline
    mistakeT: 0, // counts down while the driver is making a mistake
    mistakeKind: 0, // 0 wide line, 1 lifts off, 2 brakes late
    mistakeIn: 6 + rng() * 18, // seconds until the next mistake
    wobble: rng() * Math.PI * 2,
  };
}

/**
 * Drive one car for a step. `race` gives the track, the other cars and the
 * player's progress for rubber-banding. Returns { throttle, brake, steer }.
 */
export function driveAI(driver, car, race, dt, time, rng) {
  const track = race.track;
  const top = topSpeedUnits(car.def) * driver.skill;
  const target = sampleAt(track, car.prog + LOOKAHEAD);
  const corner = curvatureAhead(track, car.idx, 260);
  const cornerSoon = curvatureAhead(track, car.idx, 130);

  // Mistakes: every so often the driver goes wide, lifts, or brakes late.
  // The race's seeded rng drives them, so a seeded run always plays the same.
  driver.mistakeIn -= dt;
  if (driver.mistakeIn <= 0) {
    driver.mistakeKind = Math.floor(rng() * 3);
    driver.mistakeT = 0.7 + rng() * 1.1;
    driver.mistakeIn = 9 + rng() * 20;
  }
  if (driver.mistakeT > 0) driver.mistakeT -= dt;
  const mistaken = driver.mistakeT > 0;

  // Aim point: the racing line ahead, nudged by the driver's offset.
  let offset = driver.offset + Math.sin(time * 0.7 + driver.wobble) * 6;
  if (mistaken && driver.mistakeKind === 0) offset += 52;
  const nx = Math.cos(target.ang + Math.PI / 2);
  const ny = Math.sin(target.ang + Math.PI / 2);
  const tx = target.x + nx * offset;
  const ty = target.y + ny * offset;

  // Avoid the car directly ahead: steer around it instead of into it.
  let avoidX = 0;
  let avoidY = 0;
  for (let i = 0; i < race.cars.length; i += 1) {
    const other = race.cars[i];
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const d2 = dx * dx + dy * dy;
    const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    if (ahead > 0 && ahead < 90 && d2 < 70 * 70) {
      const side = (dx * -Math.sin(car.angle) + dy * Math.cos(car.angle)) > 0 ? -1 : 1;
      avoidX += side * -Math.sin(car.angle) * 46;
      avoidY += side * Math.cos(car.angle) * 46;
    }
  }

  const want = Math.atan2(ty + avoidY - car.y, tx + avoidX - car.x);
  let steer = clamp(wrapAngle(want - car.angle) * 2.4, -1, 1);

  // Corner speed: slow for the bend ahead, more if it is sharp.
  const bend = Math.abs(corner) + Math.abs(cornerSoon) * 0.6;
  let cornerSpeed = top;
  if (bend > 0.25) cornerSpeed = top * clamp(1 - (bend - 0.25) * 0.85, 0.42, 1);
  if (mistaken && driver.mistakeKind === 2) cornerSpeed *= 0.72;

  // Rubber-banding: cars far behind the player get faster, cars far ahead slower.
  const gap = race.player ? race.player.prog - car.prog : 0;
  let band = 1;
  if (gap > 260) band = 1.13;
  else if (gap > 120) band = 1.06;
  else if (gap < -320) band = 0.9;
  else if (gap < -160) band = 0.95;
  cornerSpeed *= band;

  let throttle = 1;
  let brake = 0;
  if (car.speed > cornerSpeed) {
    brake = clamp((car.speed - cornerSpeed) / 120, 0, 1);
    throttle = 0;
  }
  if (mistaken && driver.mistakeKind === 1) throttle = 0.35;
  if (car.speed < 20 && Math.abs(steer) < 0.4) throttle = 1; // get going again
  return { throttle, brake, steer };
}
