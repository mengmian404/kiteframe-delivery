import { LENGTH, HALF, point } from './track.mjs';

export const DT = 1 / 60;
export const LAPS = 3;
export const GATES = 8;
const TOP = 44, GRIP = 17.5, WALL = HALF + 1.3;
const CAR_LENGTH = 4.3, CAR_WIDTH = 1.9;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));

// Three laps share a braking envelope. Work backwards from each upcoming
// radius at 12 m/s², reserving some of the available braking for corrections.
const bins = Math.ceil(LENGTH);
const spacing = LENGTH / bins;
const speeds = Float64Array.from({ length: bins }, (_, i) =>
  Math.min(TOP, Math.sqrt(GRIP / Math.abs(point(i * spacing).k))));
for (let i = 2 * bins - 1; i >= 0; i--) {
  const next = speeds[(i + 1) % bins];
  speeds[i % bins] = Math.min(speeds[i % bins], Math.sqrt(next * next + 24 * spacing));
}
export function cornerSpeed(s) {
  const x = ((s % LENGTH + LENGTH) % LENGTH) / spacing;
  const i = Math.floor(x);
  return speeds[i % bins] + (x - i) * (speeds[(i + 1) % bins] - speeds[i % bins]);
}

function car(id, s, lane, rank) {
  return {
    id, s, lane, rank, speed: 0, steer: 0, drift: 0, impact: 0, skid: 0,
    offroad: false, drafting: false, boosting: false, boostLocked: false, braking: false, energy: 45,
    lap: 1, gate: 0, laps: [], splits: [], finishTime: null, finished: false,
    lastSplit: 0, passLane: 0, passTime: 0,
  };
}

export function createRace() {
  const cars = [car(0, -3, 2.1, 2), car(1, -1, -2.1, 1),
    car(2, -8, -2.1, 3), car(3, -10, 2.1, 4)];
  return {
    phase: 'grid', countdown: 3, time: 0, cars, laps: cars[0].laps,
    ticks: 0, pausedFrom: null,
  };
}

// Relative *physical* distance. An opponent a lap behind still occupies
// space and provides a slipstream. Standings always use unwrapped distance.
function gap(a, b) {
  const d = b.s - a.s;
  return d - Math.round(d / LENGTH) * LENGTH;
}

function traffic(c, cars) {
  let ahead = null, distance = 32;
  c.drafting = false;
  for (const other of cars) {
    if (other === c || other.finished) continue;
    const d = gap(c, other);
    if (d < 0 || d >= distance) continue;
    const side = Math.abs(c.lane - other.lane);
    if (side < 2.3) {
      distance = d;
      ahead = other;
      c.drafting = d >= CAR_LENGTH - 0.01 && side < 1.65 &&
        c.speed > 14 && other.speed > 14 && !c.offroad && !other.offroad;
    }
  }
  return { ahead, distance };
}

// Drivers have different pace and line preferences, but the same tyres,
// engine, energy budget and collision response as the player.
const pace = [1, 0.865, 0.902, 0.825];
function driveAI(c, traffic, cars, k) {
  const { ahead, distance } = traffic;
  const limit = cornerSpeed(c.s);
  let target = pace[c.id] * limit;
  const bend = point(c.s + 14).k;
  let lane = clamp(bend * 160, -2.4, 2.4) + [0, 0.8, -0.6, 1.6][c.id];
  c.passTime = Math.max(0, c.passTime - DT);
  if (ahead && distance < 23 && c.speed >= ahead.speed - 1 && !c.passTime) {
    // Commit to a side through the overtake. Prefer the wider gap and
    // reject a lane occupied by a car already alongside.
    const preferred = ahead.lane > 0 ? -1 : 1;
    for (const sign of [preferred, -preferred]) {
      const goal = clamp(ahead.lane + 3.45 * sign, -4.5, 4.5);
      if (Math.abs(goal - ahead.lane) < 2.5 ||
          cars.some(o => o !== c && !o.finished && Math.abs(gap(c, o)) < 9 &&
            Math.abs(o.lane - goal) < 2.15)) continue;
      c.passLane = goal;
      c.passTime = 2.75;
      break;
    }
  }
  if (c.passTime) lane = c.passLane;
  if (ahead && distance < 7 && Math.abs(ahead.lane - c.lane) < 1.92) {
    // Keep enough rolling speed to manoeuvre around a stalled car.
    target = Math.min(target, Math.max(3, ahead.speed + (distance - 5.1) * 2.3));
  }
  const steer = clamp(((lane - c.lane) * 6 - c.drift * 1.35 +
    k * c.speed * c.speed * 0.44) / 16, -1, 1);
  const boost = c.speed > 23 && limit > 42 && (!ahead || distance > 12) && c.energy > 0;
  if (boost) target += 6;
  return { steer, gas: c.speed < target, brake: c.speed > target + 1, boost };
}

function move(c, controls, k) {
  const v = c.speed;
  const braking = c.braking = !!controls.brake;
  const throttle = controls.gas && !braking;
  c.steer += (controls.steer - c.steer) * (1 - Math.exp(-11 * DT));
  // Empty tanks cannot re-fire every other tick inside another car's wake.
  // A fresh press is needed even if energy has begun to recover.
  if (!controls.boost) c.boostLocked = false;
  if (controls.boost && c.energy <= 0) c.boostLocked = true;
  c.boosting = !!(controls.boost && throttle && !c.boostLocked && !c.offroad);
  const use = c.boosting ? Math.min(c.energy, 30 * DT) : 0;
  c.energy = clamp(c.energy - use + (c.drafting && !c.boosting ? 24 * DT : 0), 0, 100);
  if (c.boosting && c.energy <= 0) c.boostLocked = true;
  const lateral = k * v * v;
  const slip = Math.max(0, Math.abs(lateral) - GRIP);
  let acceleration = (throttle ? 12.6 : 0) - 0.85 - 11.75 * (v / TOP) ** 2;
  if (braking) acceleration -= 17;
  acceleration += use * 15 / (30 * DT);
  if (c.drafting) acceleration += 1.25;
  // Sliding scrubs speed and consumes steering authority. Entering a bend
  // too fast costs more speed than braking before the turn.
  acceleration -= slip * 1.65;
  c.skid = slip > 4.75 ? 0.85 : Math.max(0, c.skid - DT);
  if (c.skid > 0) acceleration -= 16;
  if (c.offroad) acceleration -= 6 + 0.57 * v;
  c.speed = clamp(v + acceleration * DT, 0, 53);

  // Track-relative lateral velocity. Steering assist follows some of the
  // curvature, leaving the rest to the driver. Positive k turns right.
  const authority = 16 * Math.min(1, v / 5) * (c.offroad ? 0.84 : 1);
  const force = authority * c.steer - 0.44 * lateral - Math.sign(k) * slip * 1.15;
  c.drift += (force - 3.15 * c.drift) * DT;
  c.drift = clamp(c.drift, -0.55 * c.speed, 0.55 * c.speed);
  c.lane += c.drift * DT;
  const forward = Math.sqrt(Math.max(0, c.speed ** 2 - c.drift ** 2));
  c.s += forward * DT / (1 - k * clamp(c.lane, -HALF, HALF));
}

function collide(a, b, projectOnly = false) {
  const d = gap(a, b);
  const overlap = CAR_LENGTH - Math.abs(d);
  const side = CAR_WIDTH - Math.abs(a.lane - b.lane);
  if (overlap <= 0 || side <= 0) return false;
  const rear = d >= 0 ? a : b, front = rear === a ? b : a;
  if (overlap <= side) {
    // Never grant progress for being hit. Remove overlap before judging
    // checkpoint crossings, including at the start/finish seam.
    rear.s -= overlap + 0.005;
    if (projectOnly) return true;
    const closing = Math.max(0, rear.speed - front.speed);
    if (closing > 2 && !rear.impact) {
      rear.speed = Math.max(0, rear.speed - closing * 0.88 - 1.2);
      front.speed = Math.min(53, front.speed + closing * 0.12);
      rear.impact = front.impact = 0.4;
    } else if (closing > 0) {
      rear.speed = Math.min(rear.speed, front.speed + 1.7);
    }
  } else {
    const left = a.lane < b.lane ? a : b, right = left === a ? b : a;
    const middle = clamp((left.lane + right.lane) / 2, -WALL + 1, WALL - 1);
    left.lane = middle - CAR_WIDTH / 2 - 0.01;
    right.lane = middle + CAR_WIDTH / 2 + 0.01;
    if (projectOnly) return true;
    const push = Math.max(0, left.drift - right.drift);
    left.drift -= 0.68 * push;
    right.drift += 0.68 * push;
    if (push > 0.35 && !(a.impact && b.impact)) {
      a.speed *= 0.9;
      b.speed *= 0.9;
      a.impact = b.impact = 0.4;
    }
  }
  return true;
}

// A car moved by the second contact can re-enter the first one. Project
// the small four-car system until clear, applying impulses only once.
function separate(cars) {
  for (let pass = 0; pass < 32; pass++) {
    let adjusted = false;
    for (let i = 0; i < cars.length; i++) {
      if (cars[i].finished) continue;
      for (let j = i + 1; j < cars.length; j++) {
        if (!cars[j].finished && collide(cars[i], cars[j], pass !== 0)) adjusted = true;
      }
    }
    if (!adjusted) return;
  }
}

function recoverLane(car, cars) {
  // Leave space for the next tick of approach. Prefer the centre and
  // preserve the driver's side on ties. Do not push a neighbour aside.
  const traffic = cars.filter(o => o !== car && !o.finished && Math.abs(gap(car,o)) < CAR_LENGTH + 1);
  const safe = CAR_WIDTH + .08;
  const lanes = [0,-HALF,HALF,...traffic.flatMap(o => [o.lane - safe,o.lane + safe])];
  const allowed = d => Math.abs(d) <= HALF && traffic.every(o => Math.abs(d - o.lane) >= safe - 1e-7);
  return lanes.filter(allowed).sort((a,b) => Math.abs(a) - Math.abs(b) || (b-a)*car.lane)[0] ?? 0;
}

function stopAtBarrier(c) {
  if (Math.abs(c.lane) > WALL) {
    c.lane = Math.sign(c.lane) * WALL;
    c.drift *= -0.32;
    if (!c.impact) c.speed *= 0.73;
    c.impact = 0.4;
  }
}

function judge(c, prev, time) {
  c.offroad = Math.abs(c.lane) > HALF;
  // A gate is earned only by crossing the next line in sequence, never
  // by proximity, spawning on it, driving backwards or re-centring.
  const mark = (c.gate + 1) * LENGTH / GATES;
  if (!(prev < mark && c.s >= mark)) return;
  const crossing = time + DT * (mark - prev) / (c.s - prev);
  c.splits[c.gate++] = crossing - c.lastSplit;
  if (c.gate % GATES) return;
  c.laps.push(crossing - c.lastSplit);
  c.lastSplit = crossing;
  if (c.laps.length === LAPS) {
    c.finishTime = crossing;
    c.finished = true;
    c.boosting = c.drafting = false;
  } else {
    c.lap++;
  }
}

function rankCars(cars) {
  const order = cars.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime || a.id - b.id;
    if (a.finished || b.finished) return a.finished ? -1 : 1;
    return b.gate - a.gate || b.s - a.s || a.id - b.id;
  });
  order.forEach((c, i) => { c.rank = i + 1; });
}

export function step(state, input = {}) {
  if (input.reset || (input.start && (state.phase === 'grid' || state.phase === 'finish'))) {
    Object.assign(state, createRace(), { phase: 'countdown' });
    return;
  }
  if (state.phase === 'grid' || state.phase === 'finish') return;
  if (input.pause) {
    if (state.phase === 'pause') {
      state.phase = state.pausedFrom;
      state.pausedFrom = null;
    } else {
      state.pausedFrom = state.phase;
      state.phase = 'pause';
    }
    return;
  }
  if (state.phase === 'pause') return;
  if (state.phase === 'countdown') {
    state.countdown = Math.max(0, 3 - ++state.ticks / 60);
    if (!state.countdown) {
      state.ticks = 0;
      state.phase = 'race';
    }
    return;
  }

  const { cars } = state;
  const player = cars[0];
  if (input.recover) {
    player.speed *= 0.4;
    player.steer = player.drift = player.skid = 0;
    player.lane = recoverLane(player, cars);
    player.offroad = player.boosting = player.drafting = false;
    player.braking = true;
  }
  const previous = cars.map(c => c.s);
  const turns = cars.map(c => point(c.s).k);
  // All drivers see the same snapshot, independent of the iteration order.
  const commands = cars.map((c, i) => {
    if (c.finished) return null;
    const nearby = traffic(c, cars);
    if (!i && input.recover) c.drafting = false;
    if (i) return driveAI(c, nearby, cars, turns[i]);
    return { ...input, steer: Number(!!input.right) - Number(!!input.left) };
  });
  for (const c of cars) {
    c.impact = Math.max(0, c.impact - DT);
    if (c.finished) {
      c.speed = Math.max(0, c.speed - DT * 7);
      c.s += c.speed * DT;
      continue;
    }
    if (c === player && input.recover) continue;
    move(c, commands[c.id], turns[c.id]);
  }
  for (const c of cars) if (!c.finished) stopAtBarrier(c);
  separate(cars);
  for (const c of cars) if (!c.finished) judge(c, previous[c.id], state.time);
  rankCars(cars);
  state.time = ++state.ticks / 60;
  if (player.finished) {
    state.time = player.finishTime;
    state.phase = 'finish';
  }
}
