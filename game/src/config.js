// Solarwind Grand Prix — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Height of the HUD bar at the top; the track is drawn below it, never under it. */
export const HUD_H = 64;

export const TOTAL_LAPS = 3;

/** Championship points for places 1st to 8th. */
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

/** How many AI opponents line up in a race. */
export const AI_COUNT = 7;

export const CAR_RADIUS = 15;

/** Speed shown to the player: display km/h = speed units * this. */
export const KMH = 0.78;

/** Where records, feats and stats are kept between visits (this browser only). */
export const STORE = {
  records: 'sgp.records.v1',
  feats: 'sgp.feats.v1',
  stats: 'sgp.stats.v1',
};

export const PALETTE = {
  backdrop: '#0d1017',
  panel: '#171c26',
  panelEdge: '#2b3345',
  text: '#f2f5fa',
  muted: '#9aa5b8',
  gold: '#f2c94c',
  accent: '#ff7a3d',
  danger: '#e5534b',
  good: '#58d68d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
