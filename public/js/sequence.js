// The endless level sequence: level number -> board. Pure functions, no DOM or storage.

/** Maps a (row, col) of an N x N board through one of the 7 non-identity symmetries. */
const OPS = [
  (N, r, c) => [c, N - 1 - r], // rotate 90
  (N, r, c) => [N - 1 - r, N - 1 - c], // rotate 180
  (N, r, c) => [N - 1 - c, r], // rotate 270
  (N, r, c) => [r, N - 1 - c], // mirror left-right
  (N, r, c) => [N - 1 - r, c], // mirror top-bottom
  (N, r, c) => [c, r], // transpose
  (N, r, c) => [N - 1 - c, N - 1 - r], // anti-transpose
];

/** Symmetry index (0..6) for a lap >= 1. */
export const symmetryFor = (lap) => (lap - 1) % OPS.length;

/** Transforms regions and solution consistently; the rules are symmetric so uniqueness is kept. */
export function transformLevel(level, opIndex) {
  const N = level.n;
  const op = OPS[opIndex];
  const regions = new Array(N * N);
  const solution = new Array(N);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const [r2, c2] = op(N, r, c);
      regions[r2 * N + c2] = level.regions[r * N + c];
    }
    const [r2, c2] = op(N, r, level.solution[r]);
    solution[r2] = c2;
  }
  return { ...level, regions: regions.join(''), solution };
}

/**
 * Where level number `num` lives. counts = { campaign, endless, endlessChunk }.
 * Returns { pack: 'campaign', index } or { pack: 'endless', chunk, index, lap }.
 */
export function locate(num, counts) {
  if (num <= counts.campaign) return { pack: 'campaign', index: num - 1 };
  const k = num - counts.campaign - 1;
  const e = counts.endless;
  const within = k % e;
  return { pack: 'endless', chunk: Math.floor(within / counts.endlessChunk), index: within % counts.endlessChunk, lap: Math.floor(k / e) };
}

/**
 * Where calm level `num` lives in a pack of `count` boards: the first `count` are the pack itself, after that the last stages
 * (from board index `from` on) repeat forever, each lap through its own symmetry. Returns { index, lap } (lap 0 = as stored).
 */
export function locateCalm(num, count, from = 170) {
  if (num <= count) return { index: num - 1, lap: 0 };
  const k = num - count - 1;
  const span = count - from;
  return { index: from + (k % span), lap: Math.floor(k / span) + 1 };
}

/** Applies the lap symmetry and gives the lap its own id (and therefore its own colours). */
export function lapLevel(base, lap) {
  if (lap < 1) return base;
  return { ...transformLevel(base, symmetryFor(lap)), id: `${base.id}.${lap}` };
}
