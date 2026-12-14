// All tunable numbers live here: venues, difficulty, bowlers, deliveries and fields.

// pace: speed kept off the pitch (post-bounce) · bounce/swing/seam/spin: multipliers · bs/bq: boundary
// semi-axes from the pitch centre (straight / square) · decel: outfield slowing (m/s², higher = slower)
// carry: thin air adds distance · bounceVar: uneven bounce
export const VENUES = {
  melbourne:    { name: 'Melbourne',    note: 'Balanced pitch, big boundaries',  pace: .90, bounce: 1.00, swing: 1.0, seam: 1.0, spin: 1.0, bs: 60, bq: 64, decel: 2.8, carry: 1.00, bounceVar: .03, weather: 'Clear' },
  london:       { name: 'London',       note: 'Seam and swing',                  pace: .88, bounce: .95,  swing: 1.5, seam: 1.4, spin: .8,  bs: 54, bq: 58, decel: 3.2, carry: 1.00, bounceVar: .04, weather: 'Overcast' },
  mumbai:       { name: 'Mumbai',       note: 'Spin and uneven bounce',          pace: .85, bounce: 1.00, swing: .8,  seam: .8,  spin: 1.4, bs: 52, bq: 56, decel: 2.6, carry: 1.00, bounceVar: .14, weather: 'Humid' },
  perth:        { name: 'Perth',        note: 'Fast and bouncy',                 pace: .96, bounce: 1.30, swing: 1.0, seam: 1.1, spin: .8,  bs: 58, bq: 62, decel: 2.6, carry: 1.00, bounceVar: .04, weather: 'Hot' },
  dubai:        { name: 'Dubai',        note: 'Slow surface, spin',              pace: .82, bounce: .90,  swing: .7,  seam: .8,  spin: 1.3, bs: 58, bq: 61, decel: 2.9, carry: 1.00, bounceVar: .05, weather: 'Dry' },
  johannesburg: { name: 'Johannesburg', note: 'Pace, bounce and altitude',       pace: .94, bounce: 1.20, swing: .9,  seam: 1.1, spin: .9,  bs: 54, bq: 58, decel: 2.5, carry: 1.07, bounceVar: .04, weather: 'Clear, altitude' },
  auckland:     { name: 'Auckland',     note: 'Swing, short straight boundaries', pace: .90, bounce: 1.00, swing: 1.35, seam: 1.0, spin: .9, bs: 48, bq: 56, decel: 2.7, carry: 1.00, bounceVar: .04, weather: 'Breezy' },
  chennai:      { name: 'Chennai',      note: 'Big turn, slow pace',             pace: .80, bounce: .95,  swing: .8,  seam: .8,  spin: 1.55, bs: 54, bq: 58, decel: 2.9, carry: 1.00, bounceVar: .08, weather: 'Humid' },
};

// window: timing-window multiplier · speed: bowling-speed multiplier · acc: accuracy bonus
// deception: multiplier on deceptive deliveries · variety: <1 sticks to stock balls, >1 mixes more
// adapt: bowler reacts to your habits · cue: show where the ball will pitch · hideMarker: meter marker
// fades in the final approach · tells: bowlers give away variations (a slower run-up, a wrist flick)
export const DIFF = {
  easy:   { name: 'Easy',   window: 1.40, speed: .90, acc: .06,  deception: .5, variety: .6, adapt: false, cue: true,  hideMarker: false, tells: true },
  medium: { name: 'Medium', window: 1.00, speed: 1.0, acc: 0,    deception: 1,  variety: 1,  adapt: true,  cue: true,  hideMarker: false, tells: true },
  hard:   { name: 'Hard',   window: .75,  speed: 1.05, acc: -.03, deception: 1.3, variety: 1.25, adapt: true, cue: false, hideMarker: true, tells: false },
};

// Deliveries. len: where it pitches, metres in front of the striker's stumps · line: metres from middle
// stump at the stumps (+ = off side) · spd: speed multiplier · swing (in the air) / spin (off the pitch):
// metres of sideways movement, + = towards off · bounce: extra height · dec: deception · paceOff: extra
// speed lost off the pitch
export const DELIVERIES = {
  yorker:     { name: 'Yorker',       len: [0.2, 1.0], line: [-0.08, 0.12] },
  wideyorker: { name: 'Wide yorker',  len: [0.3, 1.2], line: [0.6, 0.88] },
  full:       { name: 'Full',         len: [2.0, 3.6], line: [0, 0.35] },
  good:       { name: 'Good length',  len: [4.5, 6.5], line: [0.04, 0.35] },
  short:      { name: 'Short',        len: [7.0, 8.6], line: [-0.1, 0.3] },
  bouncer:    { name: 'Bouncer',      len: [9.0, 11],  line: [-0.2, 0.2] },
  slower:     { name: 'Slower ball',  len: [3.0, 5.5], line: [0, 0.25], spd: .78, dec: .75, paceOff: .95 },
  inswinger:  { name: 'Inswinger',    len: [2.5, 5.0], line: [-0.06, 0.12], swing: -0.45 },
  outswinger: { name: 'Outswinger',   len: [2.5, 5.0], line: [0.12, 0.4], swing: 0.45 },
  offbreak:   { name: 'Off-spin',     len: [3.0, 5.2], line: [-0.05, 0.25], spin: -0.32 },
  legbreak:   { name: 'Leg-spin',     len: [3.0, 5.2], line: [0, 0.4], spin: 0.36 },
  googly:     { name: 'Googly',       len: [3.0, 5.0], line: [-0.05, 0.2], spin: -0.3, dec: .8 },
  topspinner: { name: 'Top-spinner',  len: [3.5, 5.5], line: [0, 0.2], bounce: .25, dec: .5 },
  armball:    { name: 'Arm ball',     len: [3.5, 5.5], line: [0, 0.2], spd: 1.08, swing: 0.12, dec: .6 },
  flighted:   { name: 'Flighted',     len: [1.8, 3.2], line: [0, 0.3], spd: .9, loop: 1.3, spin: 0.12, dec: .3 },
  flatter:    { name: 'Flatter',      len: [4.2, 5.6], line: [0, 0.25], spd: 1.07, bounce: -0.12 },
};

export const LENGTH_NAMES = { Y: 'Yorker length', FT: 'Full toss', F: 'Full', G: 'Good length', S: 'Short', B: 'Bouncer' };
export function lengthClass(len) {
  if (len < -0.15) return 'FT';
  if (len < 1.2) return 'Y';
  if (len < 4) return 'F';
  if (len < 7) return 'G';
  if (len < 9) return 'S';
  return 'B';
}
export const BOUNCE_H = { Y: [0.05, 0.2], FT: [0.8, 1.15], F: [0.35, 0.6], G: [0.65, 0.95], S: [1.0, 1.35], B: [1.55, 2.0] };

// Bowlers (fictional). rep: how often each delivery is bowled before any plan or adaptation.
export const BOWLERS = {
  fast: { name: 'Jake Harlow', style: 'Right-arm fast', role: 'Fast bowler', spinner: false, speed: 146, acc: .76, swing: .5, seam: 1.15, spin: 0, bounce: 1.12, field: 'pace',
    rep: { yorker: .12, full: .14, good: .28, short: .18, bouncer: .12, slower: .07, outswinger: .09 } },
  swing: { name: 'Callum Reid', style: 'Right-arm fast-medium', role: 'Swing specialist', spinner: false, speed: 134, acc: .84, swing: 1.5, seam: .9, spin: 0, bounce: 1.0, field: 'aggressive',
    rep: { full: .2, good: .16, inswinger: .24, outswinger: .26, yorker: .07, short: .04, slower: .03 } },
  death: { name: 'Dwayne Okoro', style: 'Right-arm fast', role: 'Death-over specialist', spinner: false, speed: 140, acc: .86, swing: .5, seam: .9, spin: 0, bounce: 1.0, field: 'boundary',
    rep: { yorker: .32, slower: .2, wideyorker: .14, full: .07, good: .1, bouncer: .12, short: .05 } },
  offspin: { name: 'Ravi Menon', style: 'Right-arm off-spin', role: 'Off-spinner', spinner: true, speed: 88, acc: .88, swing: 1, seam: 0, spin: 1.0, bounce: 1.0, field: 'spin',
    rep: { offbreak: .46, armball: .16, flighted: .16, flatter: .22 } },
  legspin: { name: 'Sam Whitlock', style: 'Right-arm leg-spin', role: 'Leg-spinner', spinner: true, speed: 84, acc: .79, swing: 1, seam: 0, spin: 1.1, bounce: 1.05, field: 'spin',
    rep: { legbreak: .44, googly: .18, topspinner: .14, flighted: .14, flatter: .1 } },
  variation: { name: 'Tariq Saleem', style: 'Right-arm medium-fast', role: 'Variation specialist', spinner: false, speed: 132, acc: .8, swing: .8, seam: 1.0, spin: 0, bounce: 1.0, field: 'balanced',
    rep: { slower: .22, yorker: .15, good: .18, bouncer: .12, full: .1, short: .1, inswinger: .06, outswinger: .07 } },
};

// Fielding positions: a = angle at the batter, r = metres from the batter; deep = on the boundary.
export const POS = {
  slip: { a: 162, r: 18, name: 'Slip' }, slip2: { a: 154, r: 18.5, name: 'Second slip' }, gully: { a: 130, r: 17, name: 'Gully' },
  point: { a: 95, r: 24, name: 'Point' }, bpoint: { a: 115, r: 22, name: 'Backward point' }, cover: { a: 66, r: 27, name: 'Cover' },
  xcover: { a: 45, r: 27, name: 'Extra cover' }, midoff: { a: 18, r: 26, name: 'Mid-off' }, midon: { a: -18, r: 26, name: 'Mid-on' },
  midwkt: { a: -55, r: 26, name: 'Mid-wicket' }, sqleg: { a: -95, r: 23, name: 'Square leg' }, shortfine: { a: -145, r: 20, name: 'Short fine leg' },
  third: { a: 135, deep: true, name: 'Third man' }, dpoint: { a: 95, deep: true, name: 'Deep point' }, dcover: { a: 62, deep: true, name: 'Deep cover' },
  longoff: { a: 16, deep: true, name: 'Long-off' }, longon: { a: -16, deep: true, name: 'Long-on' }, cow: { a: -40, deep: true, name: 'Cow corner' },
  dmid: { a: -62, deep: true, name: 'Deep mid-wicket' }, dsq: { a: -95, deep: true, name: 'Deep square leg' }, fine: { a: -150, deep: true, name: 'Fine leg' },
};

// Nine fielders plus the keeper; at most five outside the circle.
export const FORMATIONS = {
  balanced:   { name: 'Balanced',            pos: ['slip', 'point', 'cover', 'midoff', 'midon', 'midwkt', 'third', 'fine', 'dsq'] },
  aggressive: { name: 'Aggressive',          pos: ['slip', 'slip2', 'gully', 'point', 'cover', 'midoff', 'midon', 'sqleg', 'fine'] },
  boundary:   { name: 'Boundary protection', pos: ['point', 'xcover', 'midon', 'sqleg', 'dcover', 'longoff', 'longon', 'dmid', 'fine'] },
  offside:    { name: 'Off-side heavy',      pos: ['point', 'cover', 'xcover', 'midoff', 'midon', 'third', 'dcover', 'longoff', 'fine'] },
  legside:    { name: 'Leg-side heavy',      pos: ['point', 'cover', 'midon', 'midwkt', 'sqleg', 'fine', 'dsq', 'cow', 'longon'] },
  spin:       { name: 'Spin attack',         pos: ['slip', 'point', 'cover', 'midoff', 'midon', 'midwkt', 'dsq', 'longon', 'longoff'] },
  pace:       { name: 'Pace attack',         pos: ['slip', 'slip2', 'point', 'cover', 'midoff', 'midon', 'sqleg', 'third', 'fine'] },
};

export const FIELDER = { run: 6.8, react: 0.3, reactDeep: 0.42, reach: 1.6, catchReach: 1.9, catch: 0.86, ground: 0.93 };

export const MODES = {
  sixball:   { id: 'sixball',   name: 'Six Ball Challenge', balls: 6, wickets: 1 },
  superover: { id: 'superover', name: 'Super Over', balls: 6, wickets: 2, target: [9, 17], bowlers: ['death', 'fast', 'variation', 'swing'] },
  sixes:     { id: 'sixes',     name: 'Six Sixes', balls: 6, wickets: 1, sixesOnly: true },
  nets:      { id: 'nets',      name: 'Nets', balls: 6, wickets: 99, practice: true, bowler: 'variation', difficulty: 'easy',
    script: ['full', 'short', 'good', 'yorker', 'full', 'bouncer'] },
};

// One shared challenge a day: same seed, venue, bowler and deliveries for everyone; no adaptation.
export const DAILY_EPOCH = '2026-12-14';
export function dailyInfo(date) {
  const n = Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(DAILY_EPOCH + 'T00:00:00Z')) / 864e5) + 1;
  const venues = Object.keys(VENUES);
  return { date, n, venue: venues[((n % venues.length) + venues.length) % venues.length] };
}
