// The eight-car roster. Each car has its own silhouette, colour and stats:
// top speed (km/h shown), acceleration, grip and handling. No two drive alike.
export const CARS = [
  {
    id: 'kestrel', name: 'Kestrel', color: '#ff5a3c', accent: '#ffd23d',
    top: 342, accel: 0.92, grip: 0.88, handling: 0.94,
    shape: 'dart', desc: 'A needle-nosed sprinter. Fast, but it bites in the wet.',
  },
  {
    id: 'nimbus', name: 'Nimbus', color: '#4fc3f7', accent: '#e8f6ff',
    top: 318, accel: 1.05, grip: 1.0, handling: 1.0,
    shape: 'wide', desc: 'The balanced all-rounder. Easy to drive, hard to beat.',
  },
  {
    id: 'quasar', name: 'Quasar', color: '#b06cff', accent: '#ffd23d',
    top: 356, accel: 0.85, grip: 0.82, handling: 0.88,
    shape: 'fin', desc: 'A rocket with a fin. Blistering on straights, wild in corners.',
  },
  {
    id: 'tempest', name: 'Tempest', color: '#2fd6a3', accent: '#0f2e24',
    top: 330, accel: 0.97, grip: 1.08, handling: 0.96,
    shape: 'wide', desc: 'Glued to the asphalt. Loves the rain, hates nothing.',
  },
  {
    id: 'zephyr', name: 'Zephyr', color: '#ffd23d', accent: '#3a2c00',
    top: 324, accel: 1.1, grip: 0.94, handling: 1.06,
    shape: 'dart', desc: 'Feather-light and eager. Darts through gaps, drifts on demand.',
  },
  {
    id: 'orion', name: 'Orion', color: '#e8ecf2', accent: '#c0392b',
    top: 336, accel: 0.9, grip: 0.95, handling: 0.9,
    shape: 'fin', desc: 'A heavy grand tourer. Steady, planted, hard to push around.',
  },
  {
    id: 'lynx', name: 'Lynx', color: '#ff7ad9', accent: '#2a0a24',
    top: 348, accel: 0.95, grip: 0.86, handling: 1.08,
    shape: 'dart', desc: 'A pink predator. Turns on a coin, slides if you push it.',
  },
  {
    id: 'solstice', name: 'Solstice', color: '#ff8c42', accent: '#40260a',
    top: 312, accel: 1.0, grip: 1.12, handling: 0.98,
    shape: 'wide', desc: 'A grippy veteran. Slowest on paper, fastest out of a hairpin.',
  },
];

/** Stats shown as bars in car select, 0..1. */
export function statBars(car) {
  return {
    speed: (car.top - 300) / 60,
    accel: (car.accel - 0.8) / 0.35,
    grip: (car.grip - 0.75) / 0.4,
    handling: (car.handling - 0.8) / 0.3,
  };
}
