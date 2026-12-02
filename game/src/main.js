// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps, and the renderer paints the current screen. Screens:
// title, track select, car select, race, pause, results, standings,
// champion, feats and help.
//
// ?seed=N fixes the race pattern. ?shot=start|play|champ|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { STEP, TOTAL_LAPS, KMH } from './config.js';
import { TRACK_DEFS, buildTrack } from './tracks.js';
import { CARS } from './cars.js';
import { createRace, stepRace, createChampionship, applyChampResult, champTable } from './modes.js';
import { createDriver, driveAI } from './ai.js';
import { createInput, ACTION_PAUSE, ACTION_RESTART, ACTION_MUTE } from './input.js';
import { createRenderer, SCREEN_TITLE, SCREEN_TRACKS, SCREEN_CARS, SCREEN_RACE, SCREEN_PAUSE, SCREEN_RESULTS, SCREEN_STANDINGS, SCREEN_CHAMPION, SCREEN_FEATS, SCREEN_HELP } from './render.js';
import { createAudio } from './audio.js';
import { createStore } from './feats.js';
import { createRandom } from './rng.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const tracks = TRACK_DEFS.map(buildTrack);
const store = createStore();
const audio = createAudio();

function runShot(name) {
  const view = stageShot(name, seed, tracks, store);
  let painted = 0;
  function paint() {
    renderer.drawView(view);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let mode = 'quick';
  let selectedTrack = 0;
  let selectedCar = 1;
  let race = null;
  let champ = createChampionship();
  let buttons = [];
  let accumulator = 0;
  let last = performance.now();

  // A demo race runs behind the title screen so the menu feels alive.
  let demo = makeDemo();
  function makeDemo() {
    const d = createRace(tracks[0], CARS[1], 'quick', { seed: 7 });
    d.drivers.set(d.player, createDriver(createRandom(99), 0.95));
    return d;
  }

  function view() {
    return {
      screen, mode, selectedTrack, selectedCar, race, champ, store,
      tracks, demo: screen === SCREEN_TITLE ? demo : null,
      toasts: store.state.toasts,
    };
  }

  function hooksForRace() {
    return {
      onBeep(final) {
        audio.beep(final);
      },
      onBoost() {
        audio.boost();
      },
      onThud() {
        audio.thud();
      },
      onLap(lapDone) {
        if (lapDone.lap === TOTAL_LAPS) {
          race.message = 'FINAL LAP';
          race.messageT = 2.5;
        } else {
          race.message = `LAP ${lapDone.lap + 1}`;
          race.messageT = 2;
        }
        if (lapDone.clean) store.unlock('clean-lap');
      },
      onLapLed() {
        store.unlock('front-runner');
      },
      onGhost(bestLap) {
        store.unlock('ghost-buster');
      },
      onFinish(car) {
        if (!car.isPlayer) return;
        race.message = car.pos === 1 ? 'FINISH — YOU WIN!' : `FINISH — ${car.pos === 2 ? '2nd' : car.pos === 3 ? '3rd' : car.pos + 'th'}`;
        race.messageT = 3;
      },
    };
  }

  function startRace() {
    const track = tracks[selectedTrack];
    const car = CARS[selectedCar];
    const ghost = mode === 'trial' ? (store.record(track.id)?.ghost || []) : [];
    const trialBest = mode === 'trial' ? (store.record(track.id)?.time || 0) : 0;
    race = createRace(track, car, mode, { seed, ghost, trialBest });
    race.hooks = hooksForRace();
    screen = SCREEN_RACE;
    audio.ensure();
  }

  function finishRace() {
    const results = race.results;
    const me = results.find((r) => r.isPlayer);
    const stats = store.state.stats;
    stats.races += 1;
    if (!stats.tracksRaced.includes(race.track.id)) stats.tracksRaced.push(race.track.id);
    if (me.pos === 1) {
      stats.wins += 1;
      stats.winStreak += 1;
      if (!stats.carsWon.includes(race.player.def.id)) stats.carsWon.push(race.player.def.id);
      store.unlock('first-win');
      if (race.track.weather === 'rain') store.unlock('rain-master');
      if (stats.winStreak >= 3 && mode === 'champ') store.unlock('hat-trick');
      if (results.length > 1 && results[1].totalTime - me.totalTime < 0.5) store.unlock('photo-finish');
      if (race.lastAtLap3) store.unlock('comeback-kid');
      if (me.timeTo200 >= 0 && me.timeTo200 <= 4) store.unlock('launch-control');
    } else {
      stats.winStreak = 0;
    }
    if (me.pos <= 3) {
      stats.podiums += 1;
      store.unlock('podium');
    }
    if (me.driftTime >= 5) store.unlock('drift-king');
    if (me.padsHit >= 8) store.unlock('boost-master');
    if (me.speedMax * KMH >= 330) store.unlock('speed-demon');
    if (me.offTime >= 8) store.unlock('shortcut-seeker');
    if (stats.tracksRaced.length >= 6) store.unlock('grand-tour');
    if (stats.carsWon.length >= 3) store.unlock('car-collector');
    if (mode === 'trial' && me.bestLap > 0) {
      const saved = store.saveRecord(race.track.id, me.bestLap, race.ghost);
      if (saved.beaten) store.unlock('ghost-buster');
      if (store.recordCount() >= 3) store.unlock('time-trialist');
    }
    if (mode === 'champ') {
      applyChampResult(champ, race.track.id, results);
      if (champ.done) {
        store.unlock('marathon');
        const table = champTable(champ);
        if (table[0]?.name === 'You') store.unlock('champion');
        screen = SCREEN_RESULTS;
      } else {
        screen = SCREEN_RESULTS;
      }
    } else {
      screen = SCREEN_RESULTS;
    }
    if (me.pos === 1) audio.fanfare();
    store.save();
  }

  function handleClick(id) {
    audio.ensure();
    audio.click();
    if (id === 'champ') {
      mode = 'champ';
      champ = createChampionship();
      selectedTrack = 0;
      screen = SCREEN_CARS;
    } else if (id === 'quick') {
      mode = 'quick';
      screen = SCREEN_TRACKS;
    } else if (id === 'trial') {
      mode = 'trial';
      screen = SCREEN_TRACKS;
    } else if (id === 'feats') screen = SCREEN_FEATS;
    else if (id === 'help') screen = SCREEN_HELP;
    else if (id === 'back') screen = SCREEN_TITLE;
    else if (id.startsWith('track:')) {
      selectedTrack = Number(id.slice(6));
      screen = SCREEN_CARS;
    } else if (id.startsWith('car:')) {
      selectedCar = Number(id.slice(4));
      startRace();
    } else if (id === 'resume') screen = SCREEN_RACE;
    else if (id === 'restart') startRace();
    else if (id === 'quit' || id === 'menu') {
      race = null;
      screen = SCREEN_TITLE;
    } else if (id === 'again') startRace();
    else if (id === 'tracks') screen = SCREEN_TRACKS;
    else if (id === 'standings') screen = SCREEN_STANDINGS;
    else if (id === 'next') {
      selectedTrack = champ.round;
      screen = SCREEN_CARS;
    } else if (id === 'champion') screen = SCREEN_CHAMPION;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      if (race) {
        race.message = muted ? 'SOUND OFF' : 'SOUND ON';
        race.messageT = 1.2;
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_RACE) screen = SCREEN_PAUSE;
      else if (screen === SCREEN_PAUSE) screen = SCREEN_RACE;
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_PAUSE)) {
      startRace();
    }
    for (const click of input.takeClicks()) {
      const p = renderer.toLogical(click.x, click.y);
      for (let i = 0; i < buttons.length; i += 1) {
        const b = buttons[i];
        if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
          handleClick(b.id);
          break;
        }
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      const ctl = driveAI(demo.drivers.get(demo.player), demo.player, demo, STEP, demo.time, demo.rng);
      stepRace(demo, ctl, STEP, null);
      if (demo.phase === 'done') demo = makeDemo();
      return;
    }
    if (screen !== SCREEN_RACE || !race) return;
    stepRace(race, input.drive(), STEP, race.hooks);
    if (race.messageT > 0) race.messageT -= STEP;
    if (race.phase === 'done' && !race._finished) {
      race._finished = true;
      finishRace();
    }
    const p = race.player;
    audio.setEngine(Math.min(1, Math.abs(p.speed) / 440), p.drift, race.phase === 'race');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP) {
      step();
      accumulator -= STEP;
    }
    // Toasts age out after a few seconds.
    for (let i = store.state.toasts.length - 1; i >= 0; i -= 1) {
      const t = store.state.toasts[i];
      t.t += 1 / 60;
      if (t.t > 4) store.state.toasts.splice(i, 1);
    }
    buttons = renderer.drawView(view());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) screen = SCREEN_PAUSE;
  });

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
