// Stadium geometry, obstacles, hazards, and navigation grid shared by physics and AI.

export const STADIUM = {
  cx: 380,
  cy: 380,
  radius: 340,
  gridSize: 28, // 28x28 navigation grid (~27px per cell)
  cellSize: 760 / 28,
  // All sides of the stadium are open for Ring-Out knockouts
  pockets: [],
  // Static bumpers that force pathfinding around them
  bumpers: [
    { x: 380 - 115, y: 380 - 115, r: 28 },
    { x: 380 + 115, y: 380 - 115, r: 28 },
    { x: 380 - 115, y: 380 + 115, r: 28 },
    { x: 380 + 115, y: 380 + 115, r: 28 }
  ],
  // Rough / high-friction zones (higher graph traversal cost for A* / Dijkstra)
  roughZones: [
    { x: 380, y: 380 - 175, r: 52 },
    { x: 380, y: 380 + 175, r: 52 }
  ]
};

export function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function isAngleInPocket(angle) {
  const a = normalizeAngle(angle);
  for (const p of STADIUM.pockets) {
    if (p.start < -Math.PI || p.end > Math.PI) continue;
    // Handle wrap-around near +/- PI
    if (a >= p.start && a <= p.end) return true;
    if (a + Math.PI * 2 >= p.start && a + Math.PI * 2 <= p.end) return true;
    if (a - Math.PI * 2 >= p.start && a - Math.PI * 2 <= p.end) return true;
  }
  return false;
}

export function worldToGrid(x, y) {
  const col = Math.max(0, Math.min(STADIUM.gridSize - 1, Math.floor(x / STADIUM.cellSize)));
  const row = Math.max(0, Math.min(STADIUM.gridSize - 1, Math.floor(y / STADIUM.cellSize)));
  return { col, row };
}

export function gridToWorld(col, row) {
  return {
    x: (col + 0.5) * STADIUM.cellSize,
    y: (row + 0.5) * STADIUM.cellSize
  };
}

export function buildNavGrid() {
  const n = STADIUM.gridSize;
  const grid = Array.from({ length: n }, () => Array(n).fill(null));

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const { x, y } = gridToWorld(c, r);
      const dx = x - STADIUM.cx;
      const dy = y - STADIUM.cy;
      const dist = Math.hypot(dx, dy);

      let blocked = dist > STADIUM.radius - 16;
      if (!blocked) {
        for (const b of STADIUM.bumpers) {
          if (Math.hypot(x - b.x, y - b.y) < b.r + 18) {
            blocked = true;
            break;
          }
        }
      }

      // Base terrain cost: 1.0, higher near the open rim & inside rough zones
      let cost = 1.0;
      const rimRatio = dist / STADIUM.radius;
      if (rimRatio > 0.70) {
        cost += (rimRatio - 0.70) * 10.0;
      }
      for (const rz of STADIUM.roughZones) {
        if (Math.hypot(x - rz.x, y - rz.y) < rz.r) {
          cost += 3.5;
        }
      }

      grid[r][c] = { col: c, row: r, x, y, blocked, cost };
    }
  }
  return grid;
}
