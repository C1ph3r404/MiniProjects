import { STADIUM, buildNavGrid } from './stadium.js';
import { createBeyblade, stepPhysics } from './physics.js';
import { computeAIInput } from './ai.js';
import { renderArena } from './renderer.js';

const canvas = document.getElementById('arenaCanvas');
const ctx = canvas.getContext('2d');

const opponentCountEl = document.getElementById('opponentCount');
const ai1AlgoEl = document.getElementById('ai1Algo');
const ai2AlgoEl = document.getElementById('ai2Algo');
const ai3AlgoEl = document.getElementById('ai3Algo');
const ai2GroupEl = document.getElementById('ai2Group');
const ai3GroupEl = document.getElementById('ai3Group');

const toggleDebugBtn = document.getElementById('toggleDebugBtn');
const restartBtn = document.getElementById('restartBtn');
const playAgainBtn = document.getElementById('playAgainBtn');
const matchOverlay = document.getElementById('matchOverlay');
const winnerTitle = document.getElementById('winnerTitle');
const winnerReason = document.getElementById('winnerReason');
const resultTime = document.getElementById('resultTime');
const resultDur = document.getElementById('resultDur');
const resultKO = document.getElementById('resultKO');
const spinBarsEl = document.getElementById('spinBars');
const dashStatusEl = document.getElementById('dashStatus');
const dashFillEl = document.getElementById('dashFill');
const dashBtn = document.getElementById('dashBtn');
const aiTelemetryEl = document.getElementById('aiTelemetry');
const arenaEventsEl = document.getElementById('arenaEvents');

const livePill = document.getElementById('livePill');
const modeLabel = document.getElementById('modeLabel');
const matchClockEl = document.getElementById('matchClock');
const aliveCountEl = document.getElementById('aliveCount');
const aliveBadgeEl = document.getElementById('aliveBadge');

const launchScreen = document.getElementById('launchScreen');
const launchBtn = document.getElementById('launchBtn');
const launchMatchup = document.getElementById('launchMatchup');

const joystickBase = document.getElementById('joystickBase');
const joystickKnob = document.getElementById('joystickKnob');

const navGrid = buildNavGrid();

const keys = new Set();
let dashQueued = false;
let joystickVec = { x: 0, y: 0, active: false };

const AI_COLORS = ['#f43f5e', '#a855f7', '#22c55e'];

const ALGO_LABELS = {
  astar: 'A*',
  ao_star: 'AO*',
  hill: 'HILL',
  dijkstra: 'DIJK',
  bellman_ford: 'B-F',
  bfs: 'BFS'
};

const MODE_LABELS = { 1: '1v1', 2: '3-WAY', 3: '4-WAY' };

let state = {
  beys: [],
  orbs: [],
  showDebug: true,
  started: false,
  matchOver: false,
  time: 0,
  orbTimer: 0,
  aiTickTimer: 0,
  aiInputs: new Map()
};

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function shortAlgo(algo) {
  return ALGO_LABELS[algo] || String(algo || 'AI').toUpperCase();
}

function beyAvatar(color) {
  const prongs = [0, 60, 120, 180, 240, 300]
    .map((deg) => `<path d="M24 7.5v9.5" transform="rotate(${deg} 24 24)"/>`)
    .join('');
  return `<svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <circle cx="24" cy="24" r="21" stroke="${color}" stroke-opacity="0.28"/>
    <circle cx="24" cy="24" r="14.5" stroke="${color}" stroke-opacity="0.55"/>
    <g stroke="${color}" stroke-width="3" stroke-linecap="round" opacity="0.9">${prongs}</g>
    <circle cx="24" cy="24" r="6.5" fill="${color}"/>
    <circle cx="24" cy="24" r="2.6" fill="#07090d"/>
  </svg>`;
}

function updateOpponentSelectors() {
  const count = Number(opponentCountEl.value);
  ai2GroupEl.classList.toggle('hidden', count < 2);
  ai3GroupEl.classList.toggle('hidden', count < 3);
}

function updateLaunchMatchup() {
  const count = Number(opponentCountEl.value);
  const algos = [ai1AlgoEl.value, ai2AlgoEl.value, ai3AlgoEl.value];
  const chips = [
    `<span class="matchup-chip" style="--c:#38bdf8"><span class="m-dot"></span>YOU <span class="m-algo">MANUAL</span></span>`
  ];
  for (let i = 0; i < count; i++) {
    chips.push('<span class="matchup-chip vs">VS</span>');
    chips.push(
      `<span class="matchup-chip" style="--c:${AI_COLORS[i]}"><span class="m-dot"></span>AI ${i + 1} <span class="m-algo">${shortAlgo(algos[i])}</span></span>`
    );
  }
  launchMatchup.innerHTML = chips.join('');
}

function spawnOrb() {
  for (let attempt = 0; attempt < 20; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 50 + Math.random() * (STADIUM.radius - 110);
    const x = STADIUM.cx + Math.cos(angle) * dist;
    const y = STADIUM.cy + Math.sin(angle) * dist;
    const blocked = STADIUM.bumpers.some((b) => Math.hypot(x - b.x, y - b.y) < b.r + 24);
    if (!blocked) {
      state.orbs.push({ x, y, r: 11 });
      return;
    }
  }
}

function initMatch() {
  updateOpponentSelectors();
  updateLaunchMatchup();
  const count = Number(opponentCountEl.value);
  const algos = [ai1AlgoEl.value, ai2AlgoEl.value, ai3AlgoEl.value];

  const total = count + 1;
  const beys = [];
  const spawnRadius = 145;

  for (let i = 0; i < total; i++) {
    const angle = (i / total) * Math.PI * 2 + Math.PI / 4;
    const x = STADIUM.cx + Math.cos(angle) * spawnRadius;
    const y = STADIUM.cy + Math.sin(angle) * spawnRadius;

    if (i === 0) {
      beys.push(
        createBeyblade({
          id: 'player',
          name: 'You',
          color: '#38bdf8',
          x,
          y,
          isPlayer: true
        })
      );
    } else {
      const idx = i - 1;
      const isPro = count === 1;
      beys.push(
        createBeyblade({
          id: `ai-${idx + 1}`,
          name: `AI ${idx + 1}`,
          color: AI_COLORS[idx % AI_COLORS.length],
          x,
          y,
          isPlayer: false,
          algo: algos[idx],
          boss: isPro
        })
      );
    }
  }

  state.beys = beys;
  state.orbs = [];
  state.started = false;
  state.matchOver = false;
  state.time = 0;
  state.orbTimer = 0;
  state.aiTickTimer = 0;
  state.aiInputs = new Map();

  spawnOrb();
  spawnOrb();
  matchOverlay.classList.add('hidden');
  document.body.classList.remove('match-live');
  arenaEventsEl.innerHTML = '';
  updateModeReadout();
  updateHUD();
}

function startMatch() {
  state.started = true;
  launchScreen.classList.add('is-hidden');
  document.body.classList.add('match-live');
  updateModeReadout();
  showEvent('Match start · engines online', '#38bdf8', 'i-activity');
}

function updateModeReadout() {
  const count = Number(opponentCountEl.value);
  modeLabel.textContent = MODE_LABELS[count] || 'ARENA';
}

function getPlayerInput() {
  let ax = 0;
  let ay = 0;

  if (keys.has('KeyW') || keys.has('ArrowUp')) ay -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) ay += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ax -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ax += 1;

  if (joystickVec.active) {
    ax += joystickVec.x;
    ay += joystickVec.y;
  }

  const mag = Math.hypot(ax, ay);
  if (mag > 1) {
    ax /= mag;
    ay /= mag;
  }

  const dash = dashQueued;
  dashQueued = false;
  return { ax, ay, dash };
}

function renderCombatant(bey) {
  const pct = Math.max(0, Math.min(100, bey.spin));
  const rpm = Math.max(0, Math.min(100, bey.rpm));
  const mult = (1 + (bey.rpm / 100) * 0.75).toFixed(2);
  const role = bey.isPlayer ? 'YOU' : shortAlgo(bey.algo);
  const tag = bey.alive ? role : bey.koReason || 'KO';
  const koClass = bey.alive ? '' : ' ko';

  return `
    <div class="combatant${koClass}" style="--c:${bey.color}">
      <div class="combatant-avatar">${beyAvatar(bey.color)}</div>
      <div class="combatant-main">
        <div class="combatant-top">
          <span class="combatant-name">${bey.name}</span>
          <span class="combatant-tag">${tag}</span>
        </div>
        <div class="meter-row">
          <span class="meter-label">DUR</span>
          <div class="meter"><div class="meter-fill dur" style="width:${pct}%"></div></div>
          <span class="meter-val">${pct.toFixed(0)}%</span>
        </div>
        <div class="meter-row">
          <span class="meter-label">RPM</span>
          <div class="meter"><div class="meter-fill rpm" style="width:${rpm}%"></div></div>
          <span class="meter-val">${mult}x</span>
        </div>
      </div>
    </div>
  `;
}

function renderTelemetry(bey) {
  if (!bey.alive) {
    return `
      <div class="telemetry-item" style="--c:${bey.color}">
        <strong>${bey.name} <span class="algo">ELIMINATED</span></strong>
        <div class="telemetry-meta">
          <span class="goal">${bey.koReason}</span>
          <span class="nodes">OFFLINE</span>
        </div>
      </div>
    `;
  }
  const tel = bey.telemetry;
  if (!tel) {
    return `
      <div class="telemetry-item" style="--c:${bey.color}">
        <strong>${bey.name} <span class="algo">${shortAlgo(bey.algo)}</span></strong>
        <div class="telemetry-meta">
          <span class="goal"><span class="thinking"><i></i><i></i><i></i></span> CALIBRATING</span>
        </div>
      </div>
    `;
  }
  return `
    <div class="telemetry-item" style="--c:${bey.color}">
      <strong>${bey.name} <span class="algo">${tel.algo}</span></strong>
      <div class="telemetry-meta">
        <span class="goal">▸ ${tel.goal}</span>
        <span class="nodes">${tel.explored} nodes</span>
      </div>
    </div>
  `;
}

function updateHUD() {
  spinBarsEl.innerHTML = state.beys.map(renderCombatant).join('');

  const player = state.beys.find((b) => b.isPlayer);
  if (player) {
    const maxCd = 2.2;
    if (!player.alive) {
      dashStatusEl.textContent = 'OFFLINE';
      dashStatusEl.className = 'dash-status disabled';
      dashFillEl.style.width = '0%';
      dashFillEl.style.background = '#3a404d';
      dashBtn.classList.add('cooling');
    } else if (player.dashCooldown > 0) {
      const readyPct = Math.max(0, Math.min(100, ((maxCd - player.dashCooldown) / maxCd) * 100));
      dashStatusEl.textContent = `${player.dashCooldown.toFixed(1)}s`;
      dashStatusEl.className = 'dash-status cooldown';
      dashFillEl.style.width = `${readyPct}%`;
      dashFillEl.style.background = 'var(--signal)';
      dashBtn.classList.add('cooling');
    } else {
      dashStatusEl.textContent = 'READY';
      dashStatusEl.className = 'dash-status ready';
      dashFillEl.style.width = '100%';
      dashFillEl.style.background = 'linear-gradient(90deg, #16a34a, #22c55e, #38bdf8)';
      dashBtn.classList.remove('cooling');
    }
  }

  const aiBeys = state.beys.filter((b) => !b.isPlayer);
  aiTelemetryEl.innerHTML = aiBeys.map(renderTelemetry).join('');

  const alive = state.beys.filter((b) => b.alive);
  const total = state.beys.length;
  aliveCountEl.textContent = `${alive.length}/${total}`;
  aliveBadgeEl.textContent = `${alive.length} ALIVE`;
  matchClockEl.textContent = formatTime(state.time);

  if (state.matchOver) {
    livePill.innerHTML = '<span class="dot"></span> FINAL';
    livePill.classList.remove('standby');
  } else if (state.started) {
    livePill.innerHTML = '<span class="dot"></span> LIVE';
    livePill.classList.remove('standby');
  } else {
    livePill.innerHTML = '<span class="dot"></span> STANDBY';
    livePill.classList.add('standby');
  }
}

function showEvent(text, color = 'var(--signal)', icon = 'i-activity') {
  const el = document.createElement('div');
  el.className = 'arena-event';
  el.style.setProperty('--c', color);
  el.innerHTML = `<svg class="icon"><use href="#${icon}"/></svg><span>${text}</span>`;
  arenaEventsEl.appendChild(el);

  while (arenaEventsEl.children.length > 4) {
    arenaEventsEl.firstElementChild.remove();
  }

  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 320);
  }, 2100);
}

function reportEvents(events) {
  for (const text of events) {
    const t = text.toLowerCase();
    if (t.includes('ring out')) {
      showEvent(text, 'var(--rose)', 'i-target');
    } else if (t.includes('burst')) {
      showEvent(text, 'var(--gold)', 'i-zap');
    } else if (t.includes('orb')) {
      showEvent(text, 'var(--cyan)', 'i-circle-dot');
    } else {
      showEvent(text, 'var(--signal)', 'i-activity');
    }
  }
}

function syncDebugButton() {
  const use = toggleDebugBtn.querySelector('use');
  const label = toggleDebugBtn.querySelector('span');
  if (use) use.setAttribute('href', state.showDebug ? '#i-eye' : '#i-eye-off');
  if (label) label.textContent = state.showDebug ? 'DEBUG ON' : 'DEBUG OFF';
  toggleDebugBtn.classList.toggle('active', state.showDebug);
}

// Keyboard listeners
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  keys.add(e.code);
  if (e.code === 'Space') dashQueued = true;
  if (e.code === 'KeyV' && !e.repeat) {
    state.showDebug = !state.showDebug;
    syncDebugButton();
  }
  if (e.code === 'Enter' && !state.started) {
    startMatch();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// Virtual Joystick pointer handling
function updateJoystick(clientX, clientY) {
  const rect = joystickBase.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.38;

  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    dx = (dx / dist) * maxR;
    dy = (dy / dist) * maxR;
  }

  joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  joystickVec = { x: dx / maxR, y: dy / maxR, active: true };
}

function resetJoystick() {
  joystickKnob.style.transform = 'translate(-50%, -50%)';
  joystickVec = { x: 0, y: 0, active: false };
}

joystickBase.addEventListener('pointerdown', (e) => {
  joystickBase.setPointerCapture(e.pointerId);
  updateJoystick(e.clientX, e.clientY);
});

joystickBase.addEventListener('pointermove', (e) => {
  if (joystickVec.active) updateJoystick(e.clientX, e.clientY);
});

joystickBase.addEventListener('pointerup', resetJoystick);
joystickBase.addEventListener('pointercancel', resetJoystick);

dashBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (state.started && !state.matchOver) dashQueued = true;
});

// UI buttons & selectors
toggleDebugBtn.addEventListener('click', () => {
  state.showDebug = !state.showDebug;
  syncDebugButton();
});

function restartMatch() {
  initMatch();
  startMatch();
}

restartBtn.addEventListener('click', restartMatch);
playAgainBtn.addEventListener('click', restartMatch);
launchBtn.addEventListener('click', startMatch);

function onConfigChange() {
  const wasStarted = state.started;
  initMatch();
  if (wasStarted) startMatch();
}

opponentCountEl.addEventListener('change', onConfigChange);
ai1AlgoEl.addEventListener('change', onConfigChange);
ai2AlgoEl.addEventListener('change', onConfigChange);
ai3AlgoEl.addEventListener('change', onConfigChange);

// Main loop
let lastTime = performance.now();
let hudTimer = 0;

function frame(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;

  if (state.started && !state.matchOver) {
    state.time += dt;
    state.orbTimer += dt;
    if (state.orbTimer > 5.5 && state.orbs.length < 3) {
      state.orbTimer = 0;
      spawnOrb();
    }

    // Recompute AI paths (~12 times/sec normally, ~20 times/sec in 1v1)
    state.aiTickTimer -= dt;
    if (state.aiTickTimer <= 0) {
      const hasPro = state.beys.some((b) => b.boss && b.alive);
      state.aiTickTimer = hasPro ? 0.05 : 0.08;
      for (const bey of state.beys) {
        if (!bey.isPlayer && bey.alive) {
          const res = computeAIInput(bey, state.beys, state.orbs, navGrid);
          bey.telemetry = res.telemetry;
          state.aiInputs.set(bey.id, res.input);
        }
      }
    }

    const frameInputs = new Map();
    for (const bey of state.beys) {
      if (bey.isPlayer) {
        frameInputs.set(bey.id, getPlayerInput());
      } else {
        frameInputs.set(bey.id, state.aiInputs.get(bey.id) || { ax: 0, ay: 0, dash: false });
      }
    }

    const events = stepPhysics(state.beys, state.orbs, frameInputs, dt);
    if (events.length) reportEvents(events);

    const player = state.beys.find((b) => b.isPlayer);
    const alive = state.beys.filter((b) => b.alive);
    if ((player && !player.alive) || alive.length <= 1) {
      state.matchOver = true;

      if (player && !player.alive) {
        winnerTitle.textContent = 'Game Over';
        winnerReason.textContent = `You were eliminated (${player.koReason}).`;
        resultDur.textContent = '0%';
        resultKO.textContent = (player.koReason || 'KO').toUpperCase();
      } else {
        const winner = alive[0];
        winnerTitle.textContent = winner ? `${winner.name} Wins!` : 'Double Knockout!';
        winnerReason.textContent = winner
          ? `${winner.name} survived with ${winner.spin.toFixed(0)}% durability remaining.`
          : 'All Beyblades were eliminated simultaneously.';
        resultDur.textContent = winner ? `${winner.spin.toFixed(0)}%` : '0%';
        resultKO.textContent = winner ? 'LAST SPINNING' : 'DOUBLE KO';
      }

      resultTime.textContent = formatTime(state.time);
      matchOverlay.classList.remove('hidden');
      showEvent('Match complete', '#fbbf24', 'i-trophy');
      updateHUD();
    }
  }

  hudTimer += dt;
  if (hudTimer > 0.1) {
    hudTimer = 0;
    updateHUD();
  }

  renderArena(ctx, state);
  requestAnimationFrame(frame);
}

syncDebugButton();
initMatch();
if (new URLSearchParams(location.search).has('play')) startMatch();
requestAnimationFrame(frame);
