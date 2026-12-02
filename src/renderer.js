import { STADIUM } from './stadium.js';

const floorTex = new Image();
floorTex.src = 'assets/textures/brushed-alum.png';

const hexTex = new Image();
hexTex.src = 'assets/textures/hexellence.png';

const trails = new Map();
const lastHit = new Map();
const aliveMemory = new Map();
const sparks = [];

let lastFrameTime = 0;

function shade(hex, amount) {
  if (!hex || hex[0] !== '#') return hex;
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const t = amount < 0 ? 0 : 255;
  const p = Math.abs(amount);
  r = Math.round((t - r) * p + r);
  g = Math.round((t - g) * p + g);
  b = Math.round((t - b) * p + b);
  return `rgb(${r}, ${g}, ${b})`;
}

function spawnSparks(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 180;
    sparks.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.4 + Math.random() * 0.45,
      max: 0.85,
      color
    });
  }
}

function updateSparks(dt) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.life -= dt;
    if (s.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 0.94;
    s.vy *= 0.94;
  }
}

function drawStadiumFloor(ctx, time) {
  const { cx, cy, radius } = STADIUM;

  // Outer ambient glow
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 10, 0, Math.PI * 2);
  ctx.shadowColor = 'rgba(56, 189, 248, 0.5)';
  ctx.shadowBlur = 34;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.restore();

  // Bowl base
  const bowlGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, radius);
  bowlGrad.addColorStop(0, '#1b2b4d');
  bowlGrad.addColorStop(0.45, '#111d38');
  bowlGrad.addColorStop(0.82, '#0a1226');
  bowlGrad.addColorStop(1, '#060a14');

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = bowlGrad;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  // Brushed metal texture
  if (floorTex.complete && floorTex.naturalWidth) {
    const pattern = ctx.createPattern(floorTex, 'repeat');
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = pattern;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  // Faint hex plating
  if (hexTex.complete && hexTex.naturalWidth) {
    const hexPattern = ctx.createPattern(hexTex, 'repeat');
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = hexPattern;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  // Radial speed rings
  for (const r of [70, 140, 210, 280]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(148, 163, 184, ${r === 280 ? 0.16 : 0.09})`;
    ctx.lineWidth = r === 280 ? 2 : 1;
    ctx.stroke();
  }

  // Radar spokes
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    ctx.stroke();
  }
  ctx.restore();

  // Sweeping radar wedge
  const sweep = time * 0.55;
  const wedge = ctx.createRadialGradient(cx, cy, 20, cx, cy, radius);
  wedge.addColorStop(0, 'rgba(56, 189, 248, 0)');
  wedge.addColorStop(1, 'rgba(56, 189, 248, 0.09)');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, radius, sweep, sweep + 0.5);
  ctx.closePath();
  ctx.fillStyle = wedge;
  ctx.fill();
  ctx.restore();

  // Rough hazard zones
  for (const rz of STADIUM.roughZones) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(rz.x, rz.y, rz.r, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = 'rgba(245, 158, 11, 0.1)';
    ctx.fillRect(rz.x - rz.r, rz.y - rz.r, rz.r * 2, rz.r * 2);

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = -rz.r * 2; i < rz.r * 2; i += 16) {
      ctx.moveTo(rz.x + i, rz.y - rz.r);
      ctx.lineTo(rz.x + i + rz.r * 2, rz.y + rz.r);
    }
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(rz.x, rz.y, rz.r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Center emblem
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = 0.14;
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
    ctx.lineTo(Math.cos(a) * 42, Math.sin(a) * 42);
    ctx.stroke();
  }
  ctx.restore();

  ctx.restore();

  // Animated knockout rim
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.shadowColor = '#ff4d2e';
  ctx.shadowBlur = 16;
  ctx.strokeStyle = 'rgba(255, 77, 46, 0.2)';
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 2, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 77, 46, 0.85)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([18, 10]);
  ctx.lineDashOffset = -time * 26;
  ctx.stroke();
  ctx.restore();

  // Inner rim highlight
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 8, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawBumpers(ctx) {
  for (const b of STADIUM.bumpers) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(b.x, b.y + 4, b.r * 0.95, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();

    const grad = ctx.createRadialGradient(
      b.x - b.r * 0.35,
      b.y - b.r * 0.4,
      2,
      b.x,
      b.y,
      b.r
    );
    grad.addColorStop(0, '#5a6b85');
    grad.addColorStop(0.5, '#2a3548');
    grad.addColorStop(1, '#111827');

    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * b.r * 0.78, b.y + Math.sin(a) * b.r * 0.78, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.5)';
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawOrbs(ctx, orbs, time) {
  for (const orb of orbs) {
    const pulse = 1 + Math.sin(time * 4 + orb.x * 0.05) * 0.14;

    ctx.save();
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.r * pulse, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.r * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8, 145, 178, 0.5)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.r * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = '#67e8f9';
    ctx.fill();

    ctx.save();
    ctx.translate(orb.x, orb.y);
    ctx.rotate(time * 2 + orb.y * 0.02);
    ctx.strokeStyle = 'rgba(165, 243, 252, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, orb.r * 1.25, 0, Math.PI * 0.7);
    ctx.stroke();
    ctx.restore();
  }
}

function drawTrails(ctx, bey) {
  const history = trails.get(bey.id);
  if (!history || history.length < 3) return;
  const speed = Math.hypot(bey.vx, bey.vy);
  if (speed < 55) return;

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 1; i < history.length; i++) {
    const a = history[i - 1];
    const b = history[i];
    const t = i / history.length;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = bey.color;
    ctx.globalAlpha = t * 0.32;
    ctx.lineWidth = 1 + t * bey.radius * 0.5;
    ctx.stroke();
  }
  ctx.restore();
}

function drawBey(ctx, bey, time) {
  ctx.save();
  ctx.translate(bey.x, bey.y);

  // Ground shadow
  ctx.beginPath();
  ctx.ellipse(0, bey.radius * 0.5, bey.radius * 0.95, bey.radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fill();

  // RPM charge ring
  if (bey.rpm > 35) {
    const charge = (bey.rpm - 35) / 65;
    ctx.beginPath();
    ctx.arc(0, 0, bey.radius + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
    ctx.strokeStyle = bey.color;
    ctx.globalAlpha = 0.35 + charge * 0.5;
    ctx.lineWidth = 2 + charge * 2.5;
    ctx.shadowColor = bey.color;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  // Dash aura
  if (bey.dashTimer > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, bey.radius + 10, 0, Math.PI * 2);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#fde047';
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Rotating assembly
  ctx.save();
  ctx.rotate(bey.rotation);

  const flash = Math.max(0, Math.min(1, bey.hitFlash / 0.15));

  // Blade disc
  const discGrad = ctx.createRadialGradient(-bey.radius * 0.3, -bey.radius * 0.3, 2, 0, 0, bey.radius);
  discGrad.addColorStop(0, '#334155');
  discGrad.addColorStop(0.6, flash > 0 ? shade(bey.color, 0.05) : '#131c2b');
  discGrad.addColorStop(1, flash > 0 ? shade(bey.color, -0.35) : '#070a10');
  ctx.beginPath();
  ctx.arc(0, 0, bey.radius * 0.88, 0, Math.PI * 2);
  ctx.fillStyle = discGrad;
  ctx.fill();

  // Six attack blades
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    const g = ctx.createLinearGradient(bey.radius * 0.5, 0, bey.radius, 0);
    g.addColorStop(0, shade(bey.color, -0.25));
    g.addColorStop(0.6, bey.color);
    g.addColorStop(1, shade(bey.color, 0.45));
    ctx.beginPath();
    ctx.moveTo(bey.radius * 0.52, -bey.radius * 0.16);
    ctx.lineTo(bey.radius * 1.02, -bey.radius * 0.34);
    ctx.lineTo(bey.radius * 1.02, bey.radius * 0.34);
    ctx.lineTo(bey.radius * 0.52, bey.radius * 0.16);
    ctx.closePath();
    ctx.fillStyle = flash > 0 ? shade(bey.color, 0.45 * flash) : g;
    ctx.fill();
    ctx.strokeStyle = shade(bey.color, 0.25);
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // Outer rim
  ctx.beginPath();
  ctx.arc(0, 0, bey.radius, 0, Math.PI * 2);
  ctx.strokeStyle = flash > 0 ? `rgba(255, 255, 255, ${0.45 + flash * 0.5})` : shade(bey.color, 0.35);
  ctx.lineWidth = 2.5 + flash * 1.5;
  ctx.shadowColor = bey.color;
  ctx.shadowBlur = flash * 14;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Core
  ctx.beginPath();
  ctx.arc(0, 0, bey.radius * 0.48, 0, Math.PI * 2);
  ctx.fillStyle = bey.color;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, bey.radius * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8, 11, 16, 0.85)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, bey.radius * 0.13, 0, Math.PI * 2);
  ctx.fillStyle = shade(bey.color, 0.55);
  ctx.fill();

  // Glossy highlight
  ctx.beginPath();
  ctx.arc(0, 0, bey.radius * 0.78, Math.PI * 1.05, Math.PI * 1.7);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();

  // Player marker
  if (bey.isPlayer) {
    const bob = Math.sin(time * 4) * 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -bey.radius - 20 + bob);
    ctx.lineTo(-5, -bey.radius - 29 + bob);
    ctx.lineTo(5, -bey.radius - 29 + bob);
    ctx.closePath();
    ctx.fillStyle = '#38bdf8';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Name label
  ctx.font = '600 11px "Chakra Petch", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
  ctx.shadowBlur = 4;
  ctx.fillText(bey.name, 0, -bey.radius - 12);
  ctx.shadowBlur = 0;

  ctx.restore();
}

function drawDebug(ctx, beys) {
  for (const bey of beys) {
    if (!bey.alive || bey.isPlayer || !bey.telemetry) continue;
    const tel = bey.telemetry;

    if (tel.exploredCells && tel.exploredCells.length > 0) {
      ctx.fillStyle = bey.color;
      ctx.globalAlpha = 0.07;
      const half = STADIUM.cellSize * 0.44;
      for (const cell of tel.exploredCells) {
        ctx.fillRect(cell.x - half, cell.y - half, half * 2, half * 2);
      }
      ctx.globalAlpha = 1;
    }

    if (tel.path && tel.path.length > 1) {
      ctx.beginPath();
      ctx.moveTo(bey.x, bey.y);
      for (let i = 1; i < tel.path.length; i++) {
        ctx.lineTo(tel.path[i].x, tel.path[i].y);
      }
      ctx.strokeStyle = bey.color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.shadowColor = bey.color;
      ctx.shadowBlur = 6;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.setLineDash([]);
    }

    if (tel.candidates && tel.candidates.length > 0) {
      for (const c of tel.candidates) {
        ctx.beginPath();
        ctx.moveTo(bey.x, bey.y);
        ctx.lineTo(c.x, c.y);
        ctx.strokeStyle = c.isBest ? '#22c55e' : 'rgba(244, 63, 94, 0.45)';
        ctx.lineWidth = c.isBest ? 3 : 1.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(c.x, c.y, c.isBest ? 5 : 2.5, 0, Math.PI * 2);
        ctx.fillStyle = c.isBest ? '#22c55e' : '#f43f5e';
        ctx.fill();
      }
    }
  }
}

function drawSparks(ctx) {
  for (const s of sparks) {
    const t = Math.max(0, s.life / s.max);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 1.4 + t * 1.8, 0, Math.PI * 2);
    ctx.fillStyle = s.color;
    ctx.globalAlpha = t;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawVignette(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w * 0.72);
  g.addColorStop(0, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function renderArena(ctx, state) {
  const { beys, orbs, showDebug, time } = state;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;

  const now = performance.now();
  const dt = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) / 1000) : 0.016;
  lastFrameTime = now;

  ctx.clearRect(0, 0, w, h);

  // Deep space background
  const bg = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.78);
  bg.addColorStop(0, '#0b1324');
  bg.addColorStop(0.7, '#070b14');
  bg.addColorStop(1, '#04060a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  drawStadiumFloor(ctx, time);

  // Trails + hit effects bookkeeping
  for (const bey of beys) {
    if (bey.alive) {
      const history = trails.get(bey.id) || [];
      history.push({ x: bey.x, y: bey.y });
      if (history.length > 16) history.shift();
      trails.set(bey.id, history);
      drawTrails(ctx, bey);

      if (bey.hitFlash > 0 && !lastHit.get(bey.id)) {
        spawnSparks(bey.x, bey.y, bey.color, 10);
        lastHit.set(bey.id, true);
      } else if (bey.hitFlash <= 0) {
        lastHit.set(bey.id, false);
      }
    } else {
      trails.delete(bey.id);
      if (aliveMemory.get(bey.id) !== false) {
        spawnSparks(bey.x, bey.y, bey.color, 26);
        aliveMemory.set(bey.id, false);
      }
    }
    if (bey.alive && aliveMemory.get(bey.id) === false) {
      aliveMemory.set(bey.id, true);
    }
  }

  if (showDebug) drawDebug(ctx, beys);

  drawBumpers(ctx);
  drawOrbs(ctx, orbs, time);

  updateSparks(dt);
  drawSparks(ctx);

  for (const bey of beys) {
    if (!bey.alive) continue;
    drawBey(ctx, bey, time);
  }

  drawVignette(ctx, w, h);
}
