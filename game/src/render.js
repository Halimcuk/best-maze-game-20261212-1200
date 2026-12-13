// Canvas rendering for Lumen Hedge: a moonlit hedge maze seen from above.
// The whole maze stays visible (judges and players can read the layout),
// unexplored paths sit under a thin night fog, and every cell the
// cartographer has walked is inked gold — on the board and on the map.

import { WALL, key } from "./maze.js";
import { hashSeed, makeRng } from "./random.js";

export function boardGeometry(width, height, maze) {
  const pad = 14;
  const cell = Math.floor(Math.min((width - pad * 2) / maze.cols, (height - pad * 2) / maze.rows));
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return { cell, ox: Math.floor((width - w) / 2), oy: Math.floor((height - h) / 2), w, h };
}

function cellSpeckles(x, y, seed) {
  const rng = makeRng(hashSeed("leaf", seed, x, y));
  const dots = [];
  for (let i = 0; i < 5; i++) dots.push([rng(), rng(), 0.05 + rng() * 0.09]);
  return dots;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHedgeCell(ctx, px, py, cell, x, y, seed) {
  const grad = ctx.createLinearGradient(px, py, px, py + cell);
  grad.addColorStop(0, "#2e5d3a");
  grad.addColorStop(0.55, "#1e4429");
  grad.addColorStop(1, "#14301d");
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, cell, cell);
  ctx.fillStyle = "rgba(140,220,150,0.20)";
  for (const [fx, fy, fr] of cellSpeckles(x, y, seed)) {
    ctx.beginPath();
    ctx.arc(px + fx * cell, py + fy * cell, Math.max(1.2, fr * cell), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(6,20,10,0.55)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
}

function drawPathCell(ctx, px, py, cell, explored) {
  ctx.fillStyle = explored ? "#8a6f3c" : "#4c4636";
  ctx.fillRect(px, py, cell, cell);
  ctx.fillStyle = explored ? "#c9a24f" : "#5d5744";
  const inset = Math.max(1.5, cell * 0.07);
  ctx.fillRect(px + inset, py + inset, cell - inset * 2, cell - inset * 2);
  if (explored) {
    ctx.fillStyle = "rgba(255,217,104,0.35)";
    ctx.fillRect(px + inset, py + inset, cell - inset * 2, Math.max(2, cell * 0.16));
  }
}

function drawShard(ctx, cx, cy, cell, now, index) {
  const pulse = 1 + Math.sin(now / 260 + index * 1.7) * 0.16;
  const r = cell * 0.34 * pulse;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.95);
  glow.addColorStop(0, "rgba(125,242,255,0.55)");
  glow.addColorStop(1, "rgba(125,242,255,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.62, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.62, cy);
  ctx.closePath();
  ctx.fillStyle = "#7df2ff";
  ctx.fill();
  ctx.strokeStyle = "#e8fdff";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.strokeStyle = "rgba(10,80,100,0.6)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawExitGate(ctx, px, py, cell, gateOpen, shardsGot, now) {
  const cx = px + cell / 2;
  // Golden arch
  ctx.fillStyle = gateOpen ? "#ffd968" : "#a8842f";
  roundRect(ctx, px + cell * 0.03, py + cell * 0.02, cell * 0.94, cell * 0.96, cell * 0.16);
  ctx.fill();
  ctx.fillStyle = gateOpen ? "#fff3c4" : "#5d4a1c";
  roundRect(ctx, px + cell * 0.2, py + cell * 0.2, cell * 0.6, cell * 0.76, cell * 0.26);
  ctx.fill();
  if (gateOpen) {
    const glow = ctx.createRadialGradient(cx, py + cell / 2, 0, cx, py + cell / 2, cell * 1.5);
    glow.addColorStop(0, `rgba(255,217,104,${0.5 + Math.sin(now / 300) * 0.15})`);
    glow.addColorStop(1, "rgba(255,217,104,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, py + cell / 2, cell * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // EXIT label — big enough to read in a small screenshot.
  ctx.fillStyle = "#231a04";
  ctx.font = `bold ${Math.max(12, cell * 0.4)}px Verdana, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("EXIT", cx, py + cell * 0.42);
  // Lock pips: one lit per Moon Shard gathered.
  for (let i = 0; i < 3; i++) {
    const pipX = cx + (i - 1) * cell * 0.26;
    const pipY = py + cell * 0.72;
    ctx.beginPath();
    ctx.arc(pipX, pipY, Math.max(3, cell * 0.09), 0, Math.PI * 2);
    ctx.fillStyle = i < shardsGot ? "#7df2ff" : "rgba(35,26,4,0.45)";
    ctx.fill();
    ctx.strokeStyle = "#231a04";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawCartographer(ctx, cx, cy, cell, facing, now) {
  const bob = Math.sin(now / 180) * cell * 0.02;
  const r = cell * 0.34;
  // Cloak
  ctx.beginPath();
  ctx.arc(cx, cy + bob, r, 0, Math.PI * 2);
  ctx.fillStyle = "#7a3b2e";
  ctx.fill();
  ctx.strokeStyle = "#f3e9c8";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Wide surveyor's hat
  ctx.beginPath();
  ctx.ellipse(cx, cy - r * 0.3 + bob, r * 0.88, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#d9b45c";
  ctx.fill();
  ctx.strokeStyle = "#8a6f2a";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.42 + bob, r * 0.52, Math.PI, 0);
  ctx.fillStyle = "#c9a24f";
  ctx.fill();
  // Lantern held toward facing direction
  const lx = cx + facing[0] * r * 1.25;
  const ly = cy + facing[1] * r * 1.25 + bob;
  ctx.beginPath();
  ctx.arc(lx, ly, Math.max(3.5, cell * 0.13), 0, Math.PI * 2);
  ctx.fillStyle = "#ffe9a3";
  ctx.fill();
  ctx.strokeStyle = "#8a6f2a";
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

export function drawBoard(ctx, width, height, state, now) {
  const { level, explored, shardsTaken, shardsGot, gateOpen, player } = state;
  const geo = boardGeometry(width, height, level);
  const { cell, ox, oy } = geo;

  ctx.fillStyle = "#0d1d13";
  ctx.fillRect(0, 0, width, height);
  // Moonlit clearing behind the hedge
  const bg = ctx.createRadialGradient(width / 2, height / 2, 60, width / 2, height / 2, width * 0.72);
  bg.addColorStop(0, "rgba(70,110,80,0.35)");
  bg.addColorStop(1, "rgba(0,0,0,0.25)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      const px = ox + x * cell;
      const py = oy + y * cell;
      if (level.grid[y * level.cols + x] === WALL) {
        drawHedgeCell(ctx, px, py, cell, x, y, level.seed + level.levelIndex * 97);
      } else {
        drawPathCell(ctx, px, py, cell, explored.has(key(x, y)));
      }
    }
  }

  // Thin night fog over paths not yet charted — maze stays readable.
  ctx.fillStyle = "rgba(16,28,44,0.34)";
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      if (level.grid[y * level.cols + x] !== WALL && !explored.has(key(x, y))) {
        ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
    }
  }

  // Start flag
  const [sx, sy] = level.start;
  ctx.fillStyle = "#f3e9c8";
  ctx.font = `bold ${Math.max(10, cell * 0.3)}px Verdana, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("START", ox + (sx + 0.5) * cell, oy + (sy + 0.82) * cell);

  level.shards.forEach(([x, y], i) => {
    if (!shardsTaken.has(i)) {
      drawShard(ctx, ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, cell, now, i);
    }
  });

  drawExitGate(ctx, ox + level.exit[0] * cell, oy + level.exit[1] * cell, cell, gateOpen, shardsGot, now);

  // Lantern glow around the cartographer
  const pcx = ox + (player.px + 0.5) * cell;
  const pcy = oy + (player.py + 0.5) * cell;
  const lantern = ctx.createRadialGradient(pcx, pcy, 0, pcx, pcy, cell * 3.4);
  lantern.addColorStop(0, "rgba(255,214,110,0.42)");
  lantern.addColorStop(0.55, "rgba(255,190,80,0.16)");
  lantern.addColorStop(1, "rgba(255,190,80,0)");
  ctx.fillStyle = lantern;
  ctx.beginPath();
  ctx.arc(pcx, pcy, cell * 3.4, 0, Math.PI * 2);
  ctx.fill();

  drawCartographer(ctx, pcx, pcy, cell, player.facing, now);

  if (state.toast && now < state.toast.until) {
    ctx.font = "bold 21px Verdana, sans-serif";
    const w = ctx.measureText(state.toast.text).width + 44;
    roundRect(ctx, width / 2 - w / 2, 18, w, 42, 10);
    ctx.fillStyle = "rgba(10,20,14,0.88)";
    ctx.fill();
    ctx.strokeStyle = "#ffd968";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#fff6d8";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.toast.text, width / 2, 40);
  }

  if (state.mode !== "play") drawOverlay(ctx, width, height, state);
  return geo;
}

function overlayPanel(ctx, width, height, title, lines, accent = "#ffd968") {
  ctx.fillStyle = "rgba(6,14,9,0.62)";
  ctx.fillRect(0, 0, width, height);
  const pw = Math.min(640, width - 80);
  const ph = 118 + lines.length * 34;
  const px = (width - pw) / 2;
  const py = (height - ph) / 2;
  roundRect(ctx, px, py, pw, ph, 16);
  ctx.fillStyle = "rgba(18,36,26,0.96)";
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = accent;
  ctx.font = "bold 40px Georgia, serif";
  ctx.fillText(title, width / 2, py + 52);
  ctx.font = "20px Georgia, serif";
  lines.forEach((line, i) => {
    ctx.fillStyle = line.startsWith("★") || line.startsWith("◆") ? "#7df2ff" : "#f3e9c8";
    ctx.fillText(line, width / 2, py + 104 + i * 34);
  });
}

function drawOverlay(ctx, width, height, state) {
  if (state.mode === "title") {
    overlayPanel(ctx, width, height, "LUMEN HEDGE", [
      "You are the cartographer. Your lantern inks the map gold.",
      "Gather 3 Moon Shards ◆ to unseal the golden EXIT gate.",
      "WASD / arrows to walk · click a path to chart a route",
      "Press Enter or click to begin Level 1",
    ]);
  } else if (state.mode === "levelclear") {
    overlayPanel(ctx, width, height, `LEVEL ${state.levelIndex + 1} CHARTED!`, [
      `Time ${state.lastTimeText} · Steps ${state.lastSteps} · Shards ◆ 3 / 3`,
      `Level score ${state.lastLevelScore} · Total score ${state.score}`,
      "Press N or Enter for the next hedge",
    ], "#7df2ff");
  } else if (state.mode === "win") {
    overlayPanel(ctx, width, height, "★ THE HEDGE IS CHARTED ★", [
      "All 3 hedges surveyed, all 9 Moon Shards gathered.",
      `Total time ${state.totalTimeText} · Total steps ${state.totalSteps}`,
      `◆ FINAL SCORE ${state.score}`,
      "Press Enter to survey a fresh hedge",
    ]);
  }
}

export function drawMinimap(ctx, width, height, state) {
  const { level, explored, shardsTaken, player } = state;
  ctx.fillStyle = "#e8d9ae"; // parchment
  ctx.fillRect(0, 0, width, height);
  const pad = 10;
  const cell = Math.min((width - pad * 2) / level.cols, (height - pad * 2) / level.rows);
  const ox = (width - cell * level.cols) / 2;
  const oy = (height - cell * level.rows) / 2;

  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      const px = ox + x * cell;
      const py = oy + y * cell;
      if (level.grid[y * level.cols + x] === WALL) {
        ctx.fillStyle = "rgba(62,92,58,0.30)";
        ctx.fillRect(px, py, cell, cell);
      } else if (explored.has(key(x, y))) {
        ctx.fillStyle = "#c9922e"; // inked gold: the map fills as you walk
        ctx.fillRect(px, py, cell, cell);
      } else {
        ctx.fillStyle = "rgba(120,100,60,0.16)";
        ctx.fillRect(px, py, cell, cell);
      }
    }
  }

  level.shards.forEach(([x, y], i) => {
    if (shardsTaken.has(i)) return;
    ctx.fillStyle = "#0899b3";
    ctx.beginPath();
    const cx = ox + (x + 0.5) * cell;
    const cy = oy + (y + 0.5) * cell;
    const r = Math.max(3, cell * 0.42);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.65, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.65, cy);
    ctx.closePath();
    ctx.fill();
  });

  // Exit star
  const ex = ox + (level.exit[0] + 0.5) * cell;
  const ey = oy + (level.exit[1] + 0.5) * cell;
  ctx.fillStyle = "#b8860b";
  ctx.font = `bold ${Math.max(13, cell * 1.15)}px Verdana, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★", ex, ey);

  // Cartographer dot with white ring
  ctx.beginPath();
  ctx.arc(ox + (player.px + 0.5) * cell, oy + (player.py + 0.5) * cell,
    Math.max(4, cell * 0.42), 0, Math.PI * 2);
  ctx.fillStyle = "#a8321f";
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#5d4a1c";
  ctx.font = "bold 15px Verdana, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`MAP ${Math.round((explored.size / state.pathCellCount) * 100)}% INKED`, 12, 20);
}
