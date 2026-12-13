// Hedge-maze generation for Lumen Hedge.
// Recursive backtracker over an odd-sized cell grid, then BFS distance
// fields place the exit gate and the 3 Moon Shards far from the start
// and far from each other, so the detour is real but always solvable.

import { hashSeed, makeRng, shuffle } from "./random.js";

export const LEVELS = [
  { name: "The Apprentice Hedge", cols: 21, rows: 15, parSeconds: 90 },
  { name: "The Widow's Labyrinth", cols: 25, rows: 17, parSeconds: 150 },
  { name: "The Cartographer's Deep", cols: 31, rows: 19, parSeconds: 240 },
];

export const SHARDS_PER_LEVEL = 3;

// Cell kinds in the flat grid.
export const WALL = 1;
export const PATH = 0;

export function key(x, y) {
  return y * 1000 + x;
}

function carveMaze(cols, rows, rng) {
  const grid = new Uint8Array(cols * rows).fill(WALL);
  const at = (x, y) => y * cols + x;
  const stack = [[1, 1]];
  grid[at(1, 1)] = PATH;
  const dirs = [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ];
  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[at(nx, ny)] === WALL) {
        options.push([nx, ny, cx + dx / 2, cy + dy / 2]);
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const [nx, ny, wx, wy] = options[Math.floor(rng() * options.length)];
    grid[at(wx, wy)] = PATH;
    grid[at(nx, ny)] = PATH;
    stack.push([nx, ny]);
  }
  // Knock out a few extra hedge walls so the survey has loops to chart,
  // not one forced corridor. Deterministic: driven by the same rng.
  const loops = Math.floor(cols * rows * 0.035);
  for (let i = 0; i < loops; i++) {
    const x = 1 + Math.floor(rng() * (cols - 2));
    const y = 1 + Math.floor(rng() * (rows - 2));
    if (grid[at(x, y)] !== WALL) continue;
    const horizontal = grid[at(x - 1, y)] === PATH && grid[at(x + 1, y)] === PATH;
    const vertical = grid[at(x, y - 1)] === PATH && grid[at(x, y + 1)] === PATH;
    if (horizontal !== vertical) grid[at(x, y)] = PATH;
  }
  return grid;
}

// BFS over path cells. Returns { dist: Map<key, steps>, prev: Map<key, key> }.
export function bfsField(maze, sx, sy) {
  const { cols, rows, grid } = maze;
  const dist = new Map([[key(sx, sy), 0]]);
  const prev = new Map();
  const queue = [[sx, sy]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    const d = dist.get(key(x, y));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (grid[ny * cols + nx] === WALL) continue;
      const k = key(nx, ny);
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      prev.set(k, key(x, y));
      queue.push([nx, ny]);
    }
  }
  return { dist, prev };
}

export function pathBetween(maze, sx, sy, tx, ty) {
  if (maze.grid[ty * maze.cols + tx] === WALL) return null;
  const { dist, prev } = bfsField(maze, sx, sy);
  const target = key(tx, ty);
  if (!dist.has(target)) return null;
  const cells = [];
  let cur = target;
  while (cur !== key(sx, sy)) {
    cells.push([cur % 1000, Math.floor(cur / 1000)]);
    cur = prev.get(cur);
  }
  cells.reverse();
  return cells;
}

function farthestCell(maze, dist, taken) {
  let best = null;
  let bestScore = -1;
  for (const [k, d] of dist) {
    if (taken.has(k)) continue;
    if (d > bestScore) {
      bestScore = d;
      best = [k % 1000, Math.floor(k / 1000)];
    }
  }
  return best;
}

// Build one level. Pure function of (seed, levelIndex).
export function buildLevel(seed, levelIndex) {
  const spec = LEVELS[levelIndex];
  const rng = makeRng(hashSeed("lumen-hedge", seed, levelIndex));
  const grid = carveMaze(spec.cols, spec.rows, rng);
  const maze = { cols: spec.cols, rows: spec.rows, grid };
  const start = [1, 1];

  // Exit: the reachable path cell farthest (by walking distance) from start.
  const fromStart = bfsField(maze, start[0], start[1]);
  const exit = farthestCell(maze, fromStart.dist, new Set([key(start[0], start[1])]));

  // Shards: greedy maximin — each shard maximises its walking distance to
  // the nearest of {start, exit, shards already placed}, so collecting all
  // three forces a genuine detour across the whole hedge.
  const anchors = [start, exit];
  const shards = [];
  const taken = new Set([key(start[0], start[1]), key(exit[0], exit[1])]);
  for (let s = 0; s < SHARDS_PER_LEVEL; s++) {
    const fields = anchors.map(([ax, ay]) => bfsField(maze, ax, ay).dist);
    let best = null;
    let bestScore = -1;
    for (const [k, dStart] of fromStart.dist) {
      if (taken.has(k)) continue;
      if (dStart < 6) continue; // never gift a shard next to the entrance
      let nearest = Infinity;
      for (const field of fields) nearest = Math.min(nearest, field.get(k) ?? Infinity);
      if (nearest > bestScore) {
        bestScore = nearest;
        best = [k % 1000, Math.floor(k / 1000)];
      }
    }
    shards.push(best);
    taken.add(key(best[0], best[1]));
    anchors.push(best);
  }

  // A shuffled-but-seeded decoration order keeps render sparkle stable.
  const sparkleOrder = shuffle(rng, shards.map((_, i) => i));

  return {
    ...spec,
    levelIndex,
    seed,
    grid,
    start,
    exit,
    shards,
    sparkleOrder,
    solutionSteps: fromStart.dist.get(key(exit[0], exit[1])),
  };
}

export function isPath(maze, x, y) {
  return (
    x >= 0 && y >= 0 && x < maze.cols && y < maze.rows &&
    maze.grid[y * maze.cols + x] === PATH
  );
}
