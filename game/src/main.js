// Lumen Hedge — game state, input, timer and scoring.
// You are a cartographer with a lantern in a moonlit hedge maze: every
// path you walk is inked gold on your map, 3 Moon Shards unseal the
// golden EXIT gate, and each run is timed, step-counted and scored
// against par. Three hedges, then the survey is complete.

import { LEVELS, SHARDS_PER_LEVEL, buildLevel, isPath, key, pathBetween } from "./maze.js";
import { boardGeometry, drawBoard, drawMinimap } from "./render.js";
import {
  isMuted, playBump, playGateOpen, playLevelClear, playLocked,
  playShard, playStep, playWin, setMuted,
} from "./audio.js";

const board = document.getElementById("board");
const minimap = document.getElementById("minimap");
const boardCtx = board.getContext("2d");
const minimapCtx = minimap.getContext("2d");
const hud = {
  level: document.getElementById("hudLevel"),
  time: document.getElementById("hudTime"),
  steps: document.getElementById("hudSteps"),
  shards: document.getElementById("hudShards"),
  score: document.getElementById("hudScore"),
  foot: document.getElementById("footState"),
};

const params = new URLSearchParams(location.search);
const baseSeed = Number.parseInt(params.get("seed") || "7", 10) || 7;
const shotMode = params.get("shot"); // start | play | end — deterministic screenshots
if (shotMode) setMuted(true); // staged runs stay silent, no AudioContext needed

export function formatTime(ms) {
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const seconds = Math.floor(totalTenths / 10) % 60;
  const minutes = Math.floor(totalTenths / 600);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${tenths}`;
}

const state = {
  mode: "title", // title | play | levelclear | win
  levelIndex: 0,
  level: null,
  player: { x: 1, y: 1, px: 1, py: 1, facing: [1, 0] },
  queue: [], // cells still to walk (click-to-chart route)
  explored: new Set(),
  pathCellCount: 1,
  shardsTaken: new Set(),
  shardsGot: 0,
  gateOpen: false,
  steps: 0,
  elapsedMs: 0,
  timerRunning: false,
  bankedScore: 0,
  score: 0,
  totalSteps: 0,
  totalMs: 0,
  lastTimeText: "00:00.0",
  lastSteps: 0,
  lastLevelScore: 0,
  totalTimeText: "00:00.0",
  toast: null,
};

function levelScore() {
  const underPar = Math.max(0, state.level.parSeconds - state.elapsedMs / 1000);
  return Math.round(state.shardsGot * 300 + underPar * 10 - state.steps);
}

function markExplored(x, y) {
  // Lantern light inks the cell you stand on plus the path mouths beside it.
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (isPath(state.level, x + dx, y + dy)) state.explored.add(key(x + dx, y + dy));
  }
}

function loadLevel(index) {
  state.levelIndex = index;
  state.level = buildLevel(baseSeed, index);
  state.player = {
    x: state.level.start[0], y: state.level.start[1],
    px: state.level.start[0], py: state.level.start[1], facing: [1, 0],
  };
  state.queue = [];
  state.explored = new Set();
  state.pathCellCount = state.level.grid.reduce((n, c) => n + (c === 0 ? 1 : 0), 0);
  state.shardsTaken = new Set();
  state.shardsGot = 0;
  state.gateOpen = false;
  state.steps = 0;
  state.elapsedMs = 0;
  state.timerRunning = false;
  state.toast = null;
  markExplored(state.player.x, state.player.y);
  hud.foot.textContent =
    `Level ${index + 1}: ${state.level.name} — ${state.level.cols}×${state.level.rows}, par ${state.level.parSeconds}s.`;
}

function toast(text, ms = 2600) {
  state.toast = { text, until: performance.now() + ms };
}

function enterCell(x, y) {
  state.player.x = x;
  state.player.y = y;
  state.steps += 1;
  state.timerRunning = true;
  markExplored(x, y);
  playStep();

  state.level.shards.forEach(([sx, sy], i) => {
    if (sx === x && sy === y && !state.shardsTaken.has(i)) {
      state.shardsTaken.add(i);
      state.shardsGot += 1;
      playShard(state.shardsGot);
      if (state.shardsGot >= SHARDS_PER_LEVEL) {
        state.gateOpen = true;
        playGateOpen();
        toast("◆ All 3 Moon Shards! The EXIT gate is unsealed — walk out! ★", 3600);
      } else {
        toast(`◆ Moon Shard ${state.shardsGot} / 3 — ${3 - state.shardsGot} still hidden in the hedge`);
      }
    }
  });

  const [ex, ey] = state.level.exit;
  if (x === ex && y === ey && state.gateOpen) finishLevel();
}

function finishLevel() {
  state.timerRunning = false;
  state.queue = [];
  state.lastLevelScore = Math.max(0, levelScore());
  state.bankedScore += state.lastLevelScore;
  state.totalSteps += state.steps;
  state.totalMs += state.elapsedMs;
  state.lastTimeText = formatTime(state.elapsedMs);
  state.lastSteps = state.steps;
  state.totalTimeText = formatTime(state.totalMs);
  state.score = state.bankedScore;
  if (state.levelIndex >= LEVELS.length - 1) {
    state.mode = "win";
    playWin();
    hud.foot.textContent = "Survey complete — press Enter for a fresh hedge.";
  } else {
    state.mode = "levelclear";
    playLevelClear();
    hud.foot.textContent = "Hedge charted — press N for the next level.";
  }
}

function tryStep(dx, dy) {
  if (state.mode !== "play") return;
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  state.player.facing = [dx, dy];
  if (!isPath(state.level, nx, ny)) {
    playBump();
    return;
  }
  const [ex, ey] = state.level.exit;
  if (nx === ex && ny === ey && !state.gateOpen) {
    playLocked();
    toast(`The EXIT gate is sealed — find ${3 - state.shardsGot} more Moon Shard${3 - state.shardsGot === 1 ? "" : "s"} ◆`);
    return;
  }
  state.queue = [[nx, ny]];
}

function chartRouteTo(tx, ty) {
  if (state.mode !== "play") return;
  if (!isPath(state.level, tx, ty)) {
    playBump();
    return;
  }
  const [ex, ey] = state.level.exit;
  if (tx === ex && ty === ey && !state.gateOpen) {
    playLocked();
    toast(`The EXIT gate is sealed — find ${3 - state.shardsGot} more Moon Shard${3 - state.shardsGot === 1 ? "" : "s"} ◆`);
    return;
  }
  const route = pathBetween(state.level, state.player.x, state.player.y, tx, ty);
  if (!route || route.length === 0) return;
  // Never chart a route through a sealed gate.
  const gateAt = route.findIndex(([x, y]) => x === ex && y === ey);
  state.queue = !state.gateOpen && gateAt >= 0 ? route.slice(0, gateAt) : route;
  if (state.queue.length > 0) toast(`Route charted: ${state.queue.length} steps`, 1400);
}

function begin() {
  if (state.mode === "title") {
    state.mode = "play";
    state.timerRunning = true;
    toast("Find 3 Moon Shards ◆, then escape through the EXIT gate ★", 3400);
  } else if (state.mode === "levelclear") {
    loadLevel(state.levelIndex + 1);
    state.mode = "play";
    state.timerRunning = true;
  } else if (state.mode === "win") {
    state.bankedScore = 0;
    state.totalSteps = 0;
    state.totalMs = 0;
    loadLevel(0);
    state.mode = "play";
    state.timerRunning = true;
  }
}

const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};
const held = new Set();

window.addEventListener("keydown", (event) => {
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    held.add(event.code);
    if (state.mode === "play" && state.queue.length === 0) tryStep(...KEY_DIRS[event.code]);
    return;
  }
  if (event.code === "Enter" || event.code === "Space") {
    event.preventDefault();
    begin();
  } else if (event.code === "KeyN" && state.mode === "levelclear") {
    begin();
  } else if (event.code === "KeyR" && (state.mode === "play" || state.mode === "levelclear")) {
    loadLevel(state.levelIndex);
    state.mode = "play";
    state.timerRunning = true;
    toast("Level restarted — fresh parchment, same hedge");
  } else if (event.code === "KeyM") {
    toast(setMuted(!isMuted()) ? "Sound off (M)" : "Sound on (M)", 1200);
  }
});
window.addEventListener("keyup", (event) => held.delete(event.code));

board.addEventListener("click", (event) => {
  if (state.mode !== "play") {
    begin();
    return;
  }
  const rect = board.getBoundingClientRect();
  const px = ((event.clientX - rect.left) / rect.width) * board.width;
  const py = ((event.clientY - rect.top) / rect.height) * board.height;
  const geo = boardGeometry(board.width, board.height, state.level);
  const tx = Math.floor((px - geo.ox) / geo.cell);
  const ty = Math.floor((py - geo.oy) / geo.cell);
  chartRouteTo(tx, ty);
});

function fitCanvas() {
  const box = board.parentElement.getBoundingClientRect();
  board.width = Math.max(640, Math.floor(box.width));
  board.height = Math.max(420, Math.floor(box.height));
}
window.addEventListener("resize", fitCanvas);

// --- Deterministic screenshot staging (?shot=start|play|end&seed=N) ---
function walkRoute(cells, stopBeforeShardIndex = -1) {
  for (const [x, y] of cells) {
    const shardHere = state.level.shards.findIndex(([sx, sy]) => sx === x && sy === y);
    if (stopBeforeShardIndex >= 0 && shardHere === stopBeforeShardIndex &&
        !state.shardsTaken.has(shardHere)) break;
    state.player.facing = [Math.sign(x - state.player.x) || state.player.facing[0],
      Math.sign(y - state.player.y)];
    enterCell(x, y);
    state.player.px = x;
    state.player.py = y;
    if (state.mode !== "play") break;
  }
}

function nearestShardRoute() {
  let best = null;
  state.level.shards.forEach(([sx, sy], i) => {
    if (state.shardsTaken.has(i)) return;
    const route = pathBetween(state.level, state.player.x, state.player.y, sx, sy);
    if (route && (!best || route.length < best.route.length)) best = { route, index: i };
  });
  return best;
}

function stageShotPlay() {
  state.mode = "play";
  // Collect the two nearest Moon Shards for real, then head for the third
  // until roughly 42% of the map is inked gold — a run well under way.
  for (let n = 0; n < 2; n++) {
    const next = nearestShardRoute();
    if (next) walkRoute(next.route);
  }
  const third = nearestShardRoute();
  if (third) {
    for (const [x, y] of third.route) {
      if (state.explored.size / state.pathCellCount >= 0.42) break;
      if (state.level.shards.some(([sx, sy]) => sx === x && sy === y)) break;
      walkRoute([[x, y]]);
    }
  }
  state.elapsedMs = state.steps * 620 + 8400; // a believable counted run
  state.timerRunning = true;
  state.toast = null;
}

function stageShotEnd() {
  // Play all three hedges honestly along shortest shard tours, then win.
  state.bankedScore = 0;
  state.totalSteps = 0;
  state.totalMs = 0;
  for (let index = 0; index < LEVELS.length; index++) {
    loadLevel(index);
    state.mode = "play";
    for (let n = 0; n < SHARDS_PER_LEVEL; n++) {
      const next = nearestShardRoute();
      if (next) walkRoute(next.route);
    }
    const toExit = pathBetween(state.level, state.player.x, state.player.y,
      state.level.exit[0], state.level.exit[1]);
    state.elapsedMs = state.steps * 540 + 6000;
    if (toExit) walkRoute(toExit); // stepping through the gate finishes it
  }
  state.toast = null;
}

loadLevel(0);
fitCanvas();
if (shotMode === "play") stageShotPlay();
else if (shotMode === "end") stageShotEnd();
// shot=start (and normal load) stays on the title over Level 1's maze.

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(100, now - lastFrame);
  lastFrame = now;

  if (state.mode === "play") {
    if (state.timerRunning) state.elapsedMs += dt;
    if (state.queue.length === 0 && held.size > 0) {
      const dir = KEY_DIRS[[...held].pop()];
      if (dir) tryStep(...dir);
    }
    // Smooth glide toward the next queued cell.
    const speed = 7.5; // cells per second
    let budget = (speed * dt) / 1000;
    while (budget > 0 && state.queue.length > 0 && state.mode === "play") {
      const [tx, ty] = state.queue[0];
      const dx = tx - state.player.px;
      const dy = ty - state.player.py;
      const dist = Math.hypot(dx, dy);
      if (dist <= budget) {
        state.player.px = tx;
        state.player.py = ty;
        state.queue.shift();
        budget -= dist;
        state.player.facing = [Math.sign(tx - state.player.x) || state.player.facing[0],
          Math.sign(ty - state.player.y)];
        enterCell(tx, ty);
      } else {
        state.player.px += (dx / dist) * budget;
        state.player.py += (dy / dist) * budget;
        budget = 0;
      }
    }
    state.score = state.bankedScore + Math.max(0, levelScore());
  }

  hud.level.textContent = `${state.levelIndex + 1} / ${LEVELS.length}`;
  hud.time.textContent = `${formatTime(state.elapsedMs)} · par ${state.level.parSeconds}s`;
  hud.steps.textContent = String(state.steps);
  hud.shards.textContent = `◆ ${state.shardsGot} / ${SHARDS_PER_LEVEL}`;
  hud.score.textContent = String(state.score);

  drawBoard(boardCtx, board.width, board.height, state, now);
  drawMinimap(minimapCtx, minimap.width, minimap.height, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
