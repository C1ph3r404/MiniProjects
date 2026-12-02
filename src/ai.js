import { STADIUM, worldToGrid, gridToWorld, isAngleInPocket } from './stadium.js';

const DIRS_8 = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2]
];

function findNearestWalkable(grid, col, row) {
  if (!grid[row][col].blocked) return { col, row };
  const n = grid.length;
  for (let radius = 1; radius < 6; radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr >= 0 && nr < n && nc >= 0 && nc < n && !grid[nr][nc].blocked) {
          return { col: nc, row: nr };
        }
      }
    }
  }
  return { col: Math.floor(n / 2), row: Math.floor(n / 2) };
}

function runGridSearch(grid, startWorld, goalWorld, mode) {
  const n = grid.length;
  const sRaw = worldToGrid(startWorld.x, startWorld.y);
  const gRaw = worldToGrid(goalWorld.x, goalWorld.y);
  const start = findNearestWalkable(grid, sRaw.col, sRaw.row);
  const goal = findNearestWalkable(grid, gRaw.col, gRaw.row);

  const key = (c, r) => r * n + c;
  const startKey = key(start.col, start.row);
  const goalKey = key(goal.col, goal.row);

  const gScore = new Float64Array(n * n).fill(Infinity);
  const fScore = new Float64Array(n * n).fill(Infinity);
  const cameFrom = new Int32Array(n * n).fill(-1);
  const visited = new Uint8Array(n * n);
  const exploredCells = [];

  gScore[startKey] = 0;
  fScore[startKey] =
    mode === 'astar'
      ? Math.hypot(goal.col - start.col, goal.row - start.row)
      : 0;

  // Bellman-Ford: relax all walkable 8-neighbor edges up to |V|-1 passes (with early exit)
  if (mode === 'bellman_ford') {
    const edges = [];
    let walkableCount = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (grid[r][c].blocked) continue;
        walkableCount++;
        const u = key(c, r);
        for (const [dc, dr, stepDist] of DIRS_8) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nc >= n || nr < 0 || nr >= n) continue;
          const cell = grid[nr][nc];
          if (cell.blocked) continue;
          edges.push([u, key(nc, nr), stepDist * cell.cost]);
        }
      }
    }

    for (let pass = 0; pass < walkableCount - 1; pass++) {
      let updated = false;
      for (let i = 0; i < edges.length; i++) {
        const [u, v, w] = edges[i];
        const cand = gScore[u] + w;
        if (gScore[u] !== Infinity && cand < gScore[v]) {
          gScore[v] = cand;
          cameFrom[v] = u;
          updated = true;
        }
      }
      if (!updated) break;
    }

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (gScore[key(c, r)] < Infinity) {
          exploredCells.push(gridToWorld(c, r));
        }
      }
    }

    const path = [];
    if (gScore[goalKey] < Infinity) {
      let cur = goalKey;
      while (cur !== -1) {
        const c = cur % n;
        const r = Math.floor(cur / n);
        path.push(gridToWorld(c, r));
        if (cur === startKey) break;
        cur = cameFrom[cur];
      }
      path.reverse();
    }
    return { path, exploredCells };
  }

  // Simple priority queue / FIFO for BFS
  const open = [startKey];
  const inOpen = new Uint8Array(n * n);
  inOpen[startKey] = 1;

  let found = false;

  while (open.length > 0) {
    let current;
    if (mode === 'bfs') {
      current = open.shift();
    } else {
      let bestIdx = 0;
      let bestVal = mode === 'astar' ? fScore[open[0]] : gScore[open[0]];
      for (let i = 1; i < open.length; i++) {
        const val = mode === 'astar' ? fScore[open[i]] : gScore[open[i]];
        if (val < bestVal) {
          bestVal = val;
          bestIdx = i;
        }
      }
      current = open[bestIdx];
      open.splice(bestIdx, 1);
    }

    inOpen[current] = 0;
    if (visited[current]) continue;
    visited[current] = 1;

    const cc = current % n;
    const cr = Math.floor(current / n);
    exploredCells.push(gridToWorld(cc, cr));

    if (current === goalKey) {
      found = true;
      break;
    }

    for (const [dc, dr, stepDist] of DIRS_8) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= n || nr < 0 || nr >= n) continue;
      const cell = grid[nr][nc];
      if (cell.blocked) continue;

      const nk = key(nc, nr);
      if (visited[nk]) continue;

      if (mode === 'bfs') {
        if (!inOpen[nk]) {
          cameFrom[nk] = current;
          gScore[nk] = gScore[current] + 1;
          inOpen[nk] = 1;
          open.push(nk);
        }
      } else {
        const tentativeG = gScore[current] + stepDist * cell.cost;
        if (tentativeG < gScore[nk]) {
          cameFrom[nk] = current;
          gScore[nk] = tentativeG;
          fScore[nk] =
            mode === 'astar'
              ? tentativeG + Math.hypot(goal.col - nc, goal.row - nr)
              : tentativeG;
          if (!inOpen[nk]) {
            inOpen[nk] = 1;
            open.push(nk);
          }
        }
      }
    }
  }

  const path = [];
  if (found) {
    let cur = goalKey;
    while (cur !== -1) {
      const c = cur % n;
      const r = Math.floor(cur / n);
      path.push(gridToWorld(c, r));
      if (cur === startKey) break;
      cur = cameFrom[cur];
    }
    path.reverse();
  }

  return { path, exploredCells, cost: found ? gScore[goalKey] : Infinity };
}

function chooseTarget(bey, beys, orbs) {
  const rivals = beys.filter((b) => b.alive && b.id !== bey.id);
  let nearestRival = null;
  let minRivalDist = Infinity;
  for (const r of rivals) {
    const d = Math.hypot(r.x - bey.x, r.y - bey.y);
    if (d < minRivalDist) {
      minRivalDist = d;
      nearestRival = r;
    }
  }

  // If low on spin and an orb is available, prioritize nearest orb
  if (bey.spin < 52 && orbs.length > 0) {
    let bestOrb = orbs[0];
    let bestD = Infinity;
    for (const o of orbs) {
      const d = Math.hypot(o.x - bey.x, o.y - bey.y);
      if (d < bestD) {
        bestD = d;
        bestOrb = o;
      }
    }
    return { target: bestOrb, goalLabel: 'Recover Spin Orb', rival: nearestRival, rivalDist: minRivalDist };
  }

  // If near the rim, steer back toward safety
  const rimDist = Math.hypot(bey.x - STADIUM.cx, bey.y - STADIUM.cy);
  if (rimDist > STADIUM.radius * 0.78) {
    return {
      target: { x: STADIUM.cx, y: STADIUM.cy },
      goalLabel: 'Escape Rim',
      rival: nearestRival,
      rivalDist: minRivalDist
    };
  }

  if (nearestRival) {
    return { target: nearestRival, goalLabel: `Attack ${nearestRival.name}`, rival: nearestRival, rivalDist: minRivalDist };
  }

  return { target: { x: STADIUM.cx, y: STADIUM.cy }, goalLabel: 'Hold Center', rival: null, rivalDist: Infinity };
}

function runHillClimbing(bey, beys, orbs) {
  const rivals = beys.filter((b) => b.alive && b.id !== bey.id);
  const sampleDist = 52;
  const numSamples = 16;
  const candidates = [];

  let bestScore = -Infinity;
  let bestDir = { ax: 0, ay: 0 };

  for (let i = 0; i < numSamples; i++) {
    const theta = (i / numSamples) * Math.PI * 2;
    const dx = Math.cos(theta);
    const dy = Math.sin(theta);
    const px = bey.x + dx * sampleDist;
    const py = bey.y + dy * sampleDist;

    let score = 0;

    // 1. Center safety & rim/pocket penalty
    const centerDist = Math.hypot(px - STADIUM.cx, py - STADIUM.cy);
    const rimRatio = centerDist / STADIUM.radius;
    score -= rimRatio * 35;
    if (rimRatio > 0.88) score -= 140;
    if (isAngleInPocket(Math.atan2(py - STADIUM.cy, px - STADIUM.cx)) && rimRatio > 0.72) {
      score -= 160;
    }

    // 2. Bumper avoidance
    for (const b of STADIUM.bumpers) {
      const bd = Math.hypot(px - b.x, py - b.y);
      if (bd < b.r + bey.radius + 14) {
        score -= (b.r + bey.radius + 14 - bd) * 5.5;
      }
    }

    // 3. Rough zone penalty
    for (const rz of STADIUM.roughZones) {
      if (Math.hypot(px - rz.x, py - rz.y) < rz.r) {
        score -= 28;
      }
    }

    // 4. Spin orb attraction
    if (orbs.length > 0) {
      let minOrb = Infinity;
      for (const o of orbs) {
        minOrb = Math.min(minOrb, Math.hypot(px - o.x, py - o.y));
      }
      const orbWeight = bey.spin < 55 ? 0.55 : 0.16;
      score -= minOrb * orbWeight;
    }

    // 5. Rival attack attraction
    if (rivals.length > 0) {
      let minRival = Infinity;
      for (const r of rivals) {
        minRival = Math.min(minRival, Math.hypot(px - r.x, py - r.y));
      }
      const attackWeight = bey.spin > 40 ? 0.28 : 0.08;
      score -= minRival * attackWeight;
    }

    candidates.push({ x: px, y: py, score, isBest: false });
    if (score > bestScore) {
      bestScore = score;
      bestDir = { ax: dx, ay: dy };
    }
  }

  for (const c of candidates) {
    if (c.score === bestScore) {
      c.isBest = true;
      break;
    }
  }

  const nearestRival = rivals.reduce(
    (best, r) => {
      const d = Math.hypot(r.x - bey.x, r.y - bey.y);
      return d < best.d ? { r, d } : best;
    },
    { r: null, d: Infinity }
  );

  const shouldDash = nearestRival.r && nearestRival.d < 130 && bey.spin > 35;

  return {
    input: { ax: bestDir.ax, ay: bestDir.ay, dash: shouldDash },
    telemetry: {
      algo: 'Hill Climbing',
      goal: `Utility Max (${bestScore.toFixed(1)})`,
      explored: numSamples,
      path: [],
      exploredCells: [],
      candidates
    }
  };
}

function runAOStar(bey, beys, orbs, navGrid) {
  // AND-OR tactical graph evaluation:
  // Root OR:
  //   Branch 1: RECOVER_SPIN (AND: OrbAvailable AND RouteToOrb)
  //   Branch 2: ESCAPE_RIM   (AND: NearDangerRim AND RouteToCenter)
  //   Branch 3: FLANK_ATTACK (AND: RivalExists AND RouteToRival AND DashIfClose)
  const rimDist = Math.hypot(bey.x - STADIUM.cx, bey.y - STADIUM.cy);
  const rivals = beys.filter((b) => b.alive && b.id !== bey.id);
  const nearestRival = rivals.sort(
    (a, b) => Math.hypot(a.x - bey.x, a.y - bey.y) - Math.hypot(b.x - bey.x, b.y - bey.y)
  )[0];

  const branches = [];

  if (orbs.length > 0) {
    const nearestOrb = [...orbs].sort(
      (a, b) => Math.hypot(a.x - bey.x, a.y - bey.y) - Math.hypot(b.x - bey.x, b.y - bey.y)
    )[0];
    const orbCost = (bey.spin / 100) * 80 + Math.hypot(nearestOrb.x - bey.x, nearestOrb.y - bey.y) * 0.08;
    branches.push({
      name: 'AO*: RECOVER_SPIN (Orb & A*)',
      cost: orbCost,
      target: nearestOrb,
      dash: false
    });
  }

  const escapeCost = rimDist > STADIUM.radius * 0.72 ? 5 : 120;
  branches.push({
    name: 'AO*: ESCAPE_RIM (Safe & Center)',
    cost: escapeCost,
    target: { x: STADIUM.cx, y: STADIUM.cy },
    dash: rimDist > STADIUM.radius * 0.85
  });

  if (nearestRival) {
    const rivalDist = Math.hypot(nearestRival.x - bey.x, nearestRival.y - bey.y);
    const attackCost = 22 + rivalDist * 0.05 - (bey.spin > 65 ? 10 : 0);
    branches.push({
      name: `AO*: FLANK_ATTACK (${nearestRival.name})`,
      cost: attackCost,
      target: nearestRival,
      dash: rivalDist < 135 && bey.spin > 35
    });
  }

  branches.sort((a, b) => a.cost - b.cost);
  const chosen = branches[0];
  const search = runGridSearch(navGrid, bey, chosen.target, 'astar');

  const nextPt = search.path.length > 1 ? search.path[1] : chosen.target;
  const dx = nextPt.x - bey.x;
  const dy = nextPt.y - bey.y;
  const mag = Math.hypot(dx, dy) || 1;

  return {
    input: { ax: dx / mag, ay: dy / mag, dash: chosen.dash },
    telemetry: {
      algo: 'AO* + A*',
      goal: chosen.name,
      explored: search.exploredCells.length,
      path: search.path,
      exploredCells: search.exploredCells,
      candidates: []
    }
  };
}

export function computeAIInput(bey, beys, orbs, navGrid) {
  if (!bey.alive) {
    return { input: { ax: 0, ay: 0, dash: false }, telemetry: null };
  }

  let result;
  if (bey.algo === 'hill') {
    result = runHillClimbing(bey, beys, orbs);
  } else if (bey.algo === 'ao_star') {
    result = runAOStar(bey, beys, orbs, navGrid);
  } else {
    // Grid-based search: astar | dijkstra | bfs | bellman_ford
    const { target, goalLabel, rival, rivalDist } = chooseTarget(bey, beys, orbs);
    const searchTarget =
      bey.boss && rival && goalLabel.startsWith('Attack')
        ? {
            x: rival.x + rival.vx * 0.12,
            y: rival.y + rival.vy * 0.12
          }
        : target;
    const search = runGridSearch(navGrid, bey, searchTarget, bey.algo);

    const nextPt = search.path.length > 1 ? search.path[1] : searchTarget;
    const dx = nextPt.x - bey.x;
    const dy = nextPt.y - bey.y;
    const mag = Math.hypot(dx, dy) || 1;

    const dashRange = bey.boss ? 145 : 125;
    const shouldDash = Boolean(rival && rivalDist < dashRange);
    const algoNames = {
      astar: 'A* Search',
      dijkstra: 'Dijkstra',
      bfs: 'BFS',
      bellman_ford: 'Bellman-Ford'
    };

    result = {
      input: { ax: dx / mag, ay: dy / mag, dash: shouldDash },
      telemetry: {
        algo: algoNames[bey.algo] || bey.algo,
        goal: goalLabel,
        explored: search.exploredCells.length,
        path: search.path,
        exploredCells: search.exploredCells,
        candidates: []
      }
    };
  }

  if (bey.boss && result.telemetry) {
    result.telemetry.algo = `${result.telemetry.algo} [1v1+]`;
  }

  return result;
}
