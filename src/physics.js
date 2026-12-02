import { STADIUM } from './stadium.js';

export function createBeyblade({ id, name, color, x, y, isPlayer = false, algo = 'astar', boss = false }) {
  return {
    id,
    name,
    color,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 22,
    spin: 100, // Durability (0-100)
    maxSpin: 100,
    rpm: boss ? 30 : 20, // Momentum/Spin charge (0-100): builds when moving fast without hitting anything
    rotation: 0,
    alive: true,
    koReason: '',
    isPlayer,
    algo,
    boss,
    dashCooldown: isPlayer ? 0 : 1.2,
    dashTimer: 0,
    hitFlash: 0,
    telemetry: null
  };
}

export function stepPhysics(beys, orbs, inputs, dt) {
  const events = [];

  for (const bey of beys) {
    if (!bey.alive) continue;

    if (bey.dashCooldown > 0) bey.dashCooldown = Math.max(0, bey.dashCooldown - dt);
    if (bey.dashTimer > 0) bey.dashTimer = Math.max(0, bey.dashTimer - dt);
    if (bey.hitFlash > 0) bey.hitFlash = Math.max(0, bey.hitFlash - dt);

    const input = inputs.get(bey.id) || { ax: 0, ay: 0, dash: false };

    // Trigger dash (infinite stamina — gated only by cooldown)
    if (input.dash && bey.dashCooldown <= 0) {
      const mag = Math.hypot(input.ax, input.ay);
      const dx = mag > 0.1 ? input.ax / mag : (Math.hypot(bey.vx, bey.vy) > 1 ? bey.vx / Math.hypot(bey.vx, bey.vy) : 1);
      const dy = mag > 0.1 ? input.ay / mag : (Math.hypot(bey.vx, bey.vy) > 1 ? bey.vy / Math.hypot(bey.vx, bey.vy) : 0);
      const dashImpulse = bey.boss ? 280 : 260;
      bey.vx += dx * dashImpulse;
      bey.vy += dy * dashImpulse;
      bey.dashCooldown = bey.boss ? 1.8 : 2.2;
      bey.dashTimer = 0.22;
    }

    // Thrust from player or AI
    const baseThrust = bey.boss ? 570 : (bey.isPlayer ? 620 : 500);
    const thrust = bey.dashTimer > 0 ? baseThrust + 240 : baseThrust;
    const inMag = Math.hypot(input.ax, input.ay);
    if (inMag > 0.01) {
      const clamped = Math.min(1, inMag);
      bey.vx += (input.ax / inMag) * clamped * thrust * dt;
      bey.vy += (input.ay / inMag) * clamped * thrust * dt;
    }

    // Bowl gravity: inward pull toward stadium center
    const toCenterX = STADIUM.cx - bey.x;
    const toCenterY = STADIUM.cy - bey.y;
    const distCenter = Math.hypot(toCenterX, toCenterY);
    if (distCenter > 1) {
      let slopePull = 175 * (distCenter / STADIUM.radius);
      if (bey.boss && distCenter / STADIUM.radius > 0.72) {
        slopePull *= 1.25;
      }
      bey.vx += (toCenterX / distCenter) * slopePull * dt;
      bey.vy += (toCenterY / distCenter) * slopePull * dt;
    }

    // Rough zone friction
    let inRough = false;
    for (const rz of STADIUM.roughZones) {
      if (Math.hypot(bey.x - rz.x, bey.y - rz.y) < rz.r) {
        inRough = true;
        break;
      }
    }

    const damping = inRough ? Math.pow(0.26, dt) : Math.pow(0.45, dt);
    bey.vx *= damping;
    bey.vy *= damping;

    // Integrate position
    bey.x += bey.vx * dt;
    bey.y += bey.vy * dt;

    // Infinite stamina: no passive durability decay.
    // Spin/RPM builds when moving fast without hitting anything (fastest near circumference),
    // and drops when slowing down or entering rough zones.
    const speed = Math.hypot(bey.vx, bey.vy);
    const rimRatio = distCenter / STADIUM.radius;
    if (speed > 90 && !inRough) {
      const orbitBonus = rimRatio > 0.55 ? 1.8 : 1.0;
      const proRate = bey.boss ? 1.2 : 1.0;
      bey.rpm = Math.min(100, bey.rpm + 18 * orbitBonus * proRate * dt);
    } else {
      bey.rpm = Math.max(0, bey.rpm - 22 * dt);
    }
    bey.rotation += (10 + bey.rpm * 0.45) * dt;

    if (bey.spin <= 0) {
      bey.alive = false;
      bey.koReason = 'Burst!';
      events.push(`${bey.name} burst!`);
      continue;
    }

    // Bumper collisions
    for (const b of STADIUM.bumpers) {
      const dx = bey.x - b.x;
      const dy = bey.y - b.y;
      const dist = Math.hypot(dx, dy);
      const minDist = bey.radius + b.r;
      if (dist < minDist && dist > 0.001) {
        const nx = dx / dist;
        const ny = dy / dist;
        bey.x = b.x + nx * minDist;
        bey.y = b.y + ny * minDist;
        const dot = bey.vx * nx + bey.vy * ny;
        if (dot < 0) {
          bey.vx -= 1.85 * dot * nx;
          bey.vy -= 1.85 * dot * ny;
          bey.spin = Math.max(0, bey.spin - 0.6);
          bey.rpm = Math.max(0, bey.rpm - 25);
          bey.hitFlash = 0.12;
        }
      }
    }

    // All-side Ring-Out knockout check (no outer wall)
    const rdx = bey.x - STADIUM.cx;
    const rdy = bey.y - STADIUM.cy;
    const rDist = Math.hypot(rdx, rdy);

    if (rDist > STADIUM.radius + 14) {
      bey.alive = false;
      bey.koReason = 'Ring Out!';
      events.push(`${bey.name} knocked out of the stadium!`);
    }
  }

  // Beyblade-to-Beyblade collisions
  for (let i = 0; i < beys.length; i++) {
    for (let j = i + 1; j < beys.length; j++) {
      const a = beys[i];
      const b = beys[j];
      if (!a.alive || !b.alive) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;

      if (dist < minDist && dist > 0.001) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const relNormal = rvx * nx + rvy * ny;

        if (relNormal < 0) {
          const restitution = 0.58;
          const baseImpulse = -(1 + restitution) * relNormal * 0.5;
          const aPower = (1 + (a.rpm / 100) * 0.75) * (a.boss ? 1.08 : 1.0);
          const bPower = (1 + (b.rpm / 100) * 0.75) * (b.boss ? 1.08 : 1.0);
          const aTank = a.boss ? 0.92 : 1.0;
          const bTank = b.boss ? 0.92 : 1.0;

          const impulseOnA = Math.min(440, baseImpulse * bPower * aTank);
          const impulseOnB = Math.min(440, baseImpulse * aPower * bTank);

          a.vx -= impulseOnA * nx;
          a.vy -= impulseOnA * ny;
          b.vx += impulseOnB * nx;
          b.vy += impulseOnB * ny;

          const impact = Math.abs(relNormal);
          const aDashBonus = a.dashTimer > 0 ? 1.75 : 1.0;
          const bDashBonus = b.dashTimer > 0 ? 1.75 : 1.0;
          a.spin = Math.max(0, a.spin - (impact * 0.022 * bDashBonus * bPower + 2.2 * bPower) * aTank);
          b.spin = Math.max(0, b.spin - (impact * 0.022 * aDashBonus * aPower + 2.2 * aPower) * bTank);
          a.rpm *= 0.55;
          b.rpm *= 0.55;
          a.hitFlash = 0.15;
          b.hitFlash = 0.15;

          if (a.spin <= 0) {
            a.alive = false;
            a.koReason = 'Burst!';
            events.push(`${a.name} burst!`);
          }
          if (b.spin <= 0) {
            b.alive = false;
            b.koReason = 'Burst!';
            events.push(`${b.name} burst!`);
          }
        }
      }
    }
  }

  // Spin Orb pickups
  for (let i = orbs.length - 1; i >= 0; i--) {
    const orb = orbs[i];
    for (const bey of beys) {
      if (!bey.alive) continue;
      if (Math.hypot(bey.x - orb.x, bey.y - orb.y) < bey.radius + orb.r) {
        bey.spin = Math.min(bey.maxSpin, bey.spin + 25);
        orbs.splice(i, 1);
        events.push(`${bey.name} grabbed a Spin Orb (+25)`);
        break;
      }
    }
  }

  return events;
}
