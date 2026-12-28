import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, GATES, LAPS, cornerSpeed, createRace, step } from '../reference/race.mjs';
import { LENGTH, HALF, point } from '../reference/track.mjs';

import { bends, clock, deltaText, lapParts, latestSplit, trafficBehind, upcoming } from '../reference/telemetry.mjs';

function advance(state, frames, input = {}) {
  for (let n = 0; n < frames; n++) step(state, input);
}

function green() {
  const r = createRace();
  step(r, { start: true });
  advance(r, 180);
  assert.equal(r.phase, 'race');
  assert.equal(r.time, 0);
  return r;
}

// A reproducible keyboard driver. Samples the road and the speedometer
// four times per second, never writes to the simulation or uses recovery.
function keyboardRun(manageSpeed) {
  const r = green();
  const p = r.cars[0];
  let input, gates = 0, brakes = 0, boosts = 0, slides = 0;
  for (let frame = 0; frame < 120 * 60 && r.phase === 'race'; frame++) {
    if (frame % 15 === 0) {
      const turn = point(p.s + 9).k * p.speed ** 2 * 0.44 - 5 * p.lane - 1.8 * p.drift;
      const limit = cornerSpeed(p.s);
      input = {
        left: turn < -3, right: turn > 3,
        gas: !manageSpeed || p.speed < limit,
        brake: manageSpeed && p.speed > limit + 1,
        boost: manageSpeed && limit > 42,
      };
    }
    step(r, input);
    if (p.gate !== gates) assert.equal(p.gate, ++gates);
    brakes += Number(input.brake);
    boosts += Number(p.boosting);
    slides += Number(p.skid > 0);
    assert.ok(p.lap >= 1 && p.lap <= LAPS && p.energy >= 0 && p.energy <= 100);
    assert.equal(new Set(r.cars.map(c => c.rank)).size, 4);
  }
  assert.equal(r.phase, 'finish');
  return { r, gates, brakes, boosts, slides };
}

test('grid, lights, pause, resume and reset never leak motion or clock ticks', () => {
  const r = createRace();
  advance(r, 90, { gas: true, boost: true });
  assert.deepEqual(r, createRace());
  step(r, { start: true });
  advance(r, 100, { gas: true, boost: true });
  assert.equal(r.countdown, 3 - 100 / 60);
  for (const phase of ['countdown', 'race']) {
    assert.equal(r.phase, phase);
    const snapshot = structuredClone(r);
    step(r, { pause: true });
    assert.equal(r.phase, 'pause');
    advance(r, 240, { gas: true, right: true, recover: true, start: true });
    step(r, { pause: true });
    assert.deepEqual(r, snapshot);
    if (phase === 'countdown') {
      advance(r, 80, { gas: true });
      assert.deepEqual(r.cars, createRace().cars);
      assert.equal(r.countdown, 0);
      advance(r, 60, { gas: true });
      assert.equal(r.time, 1);
    }
  }
  step(r, { pause: true });
  step(r, { reset: true });
  assert.deepEqual(r, { ...createRace(), phase: 'countdown' });
});

test('a deterministic 4 Hz keyboard run wins a three-lap race with 24 ordered gates', t => {
  const { r, gates, brakes, boosts } = keyboardRun(true);
  const p = r.cars[0];
  assert.equal(gates, GATES * LAPS);
  assert.equal(p.rank, 1);
  assert.equal(p.finished, true);
  assert.equal(p.lap, 3);
  assert.ok(brakes > 0 && boosts > 0);
  assert.equal(r.laps.length, 3);
  assert.ok(r.laps.every(time => time > LENGTH / 60));
  assert.equal(r.time, p.finishTime);
  assert.ok(Math.abs(r.laps.reduce((a, b) => a + b) - r.time) < 1e-9);
  t.diagnostic(`Winner ${r.time.toFixed(3)} s, splits ${r.laps.map(x => x.toFixed(3)).join(' / ')}`);
  assert.deepEqual(keyboardRun(true).r, r);
  const snapshot = structuredClone(r);
  advance(r, 300, { gas: true, pause: true, recover: true });
  assert.deepEqual(r, snapshot);
  step(r, { start: true });
  assert.deepEqual(r, { ...createRace(), phase: 'countdown' });
});

test('steering while flooring the throttle without braking induces skids and loses', t => {
  const { r, slides, brakes, boosts } = keyboardRun(false);
  assert.equal(brakes + boosts, 0);
  assert.ok(slides > 0);
  assert.ok(r.cars[0].rank > 1);
  assert.ok(r.cars.some(c => c.finishTime && c.finishTime < r.time));
  t.diagnostic(`No braking, ${r.time.toFixed(3)} s, rank ${r.cars[0].rank}`);
});

test('holding gas alone leaves the road and cannot beat the field', () => {
  const r = green();
  let excursions = 0;
  for (let frame = 0; frame < 100 * 60; frame++) {
    step(r, { gas: true });
    excursions += Number(r.cars[0].offroad);
  }
  assert.ok(excursions > 0);
  assert.ok(r.cars.slice(1).every(c => c.finished));
  assert.equal(r.cars[0].rank, 4);
  assert.equal(r.cars[0].finished, false);
});

test('AI changes lanes, clears a stalled grid and gains places without teleporting', () => {
  const r = green();
  const last = r.cars[3];
  let overtook = false;
  for (let i = 0; i < 100 * 60; i++) {
    const prior = last.s;
    step(r);
    assert.ok(last.s - prior < 1.2);
    if (last.s > r.cars[0].s && Math.abs(last.lane - r.cars[0].lane) > 1.8) overtook = true;
  }
  assert.ok(overtook);
  assert.ok(r.cars.slice(1).every(c => c.gate === GATES * LAPS && c.finished));
  assert.equal(r.cars[0].gate, 0);
  assert.equal(r.cars[0].rank, 4);
  assert.ok(r.cars[2].rank < r.cars[1].rank);
});

// Unit fixtures isolate a short section of track for individual forces.
function isolated(s = 0, speed = 29, lane = 0) {
  const r = green();
  for (const c of r.cars) {
    Object.assign(c, { s: s + 80 * c.id, lane, speed, offroad: Math.abs(lane) > HALF });
  }
  return r;
}

test('steering builds and persists, brakes override throttle, right bend pushes left', () => {
  const r = isolated();
  advance(r, 12, { right: true, gas: true });
  const p = r.cars[0];
  assert.ok(p.drift > 0 && p.steer > 0 && p.steer < 1);
  const { lane, speed } = p;
  step(r, { brake: true, gas: true, boost: true });
  assert.ok(p.lane > lane && p.speed < speed && !p.boosting);
  const bend = isolated(396, 36);
  step(bend, { gas: true });
  assert.ok(bend.cars[0].drift < 0 && bend.cars[0].skid > 0);
  assert.ok(cornerSpeed(360) < cornerSpeed(0));
  assert.ok(Math.abs(cornerSpeed(-5) - cornerSpeed(LENGTH - 5)) < 1e-6);
});

test('off-road drag and recovery do not advance gates, add speed or refill nitro', () => {
  const road = isolated(), dirt = isolated(0, 29, HALF + 0.5);
  advance(road, 20, { gas: true });
  advance(dirt, 20, { gas: true, boost: true });
  const p = dirt.cars[0];
  assert.ok(p.offroad && p.speed < road.cars[0].speed - 5 && !p.boosting);
  const { s, gate, speed, energy } = p;
  step(dirt, { recover: true });
  assert.ok(!p.offroad && Math.abs(p.lane) < 0.01 && p.speed < 0.41 * speed);
  assert.ok(p.s - s < speed * DT);
  assert.equal(p.gate, gate);
  assert.equal(p.energy, energy);
  advance(dirt, 120, { recover: true, gas: true });
  assert.equal(p.gate, gate);
});

test('slipstream requires moving and aligned traffic, boost costs energy and expires', () => {
  const r = isolated(), p = r.cars[0], rival = r.cars[1];
  rival.s = 15;
  rival.lane = 3;
  step(r, { gas: true });
  assert.equal(p.drafting, false);
  const initial = p.energy;
  rival.lane = 0;
  step(r, { gas: true });
  assert.ok(p.drafting && p.energy > initial);
  p.energy = 99.9;
  step(r, { gas: true });
  assert.equal(p.energy, 100);
  rival.s += 100;
  p.energy = 1;
  const control = structuredClone(r);
  advance(r, 2, { gas: true, boost: true });
  advance(control, 2, { gas: true });
  assert.equal(p.energy, 0);
  assert.ok(p.speed > control.cars[0].speed);
  step(r, { gas: true, boost: true });
  assert.ok(!p.boosting && !p.drafting && p.energy === 0);
  const stopped = isolated();
  Object.assign(stopped.cars[1], { s: 12, speed: 0 });
  step(stopped);
  assert.equal(stopped.cars[0].drafting, false);
});

test('rear and side contact also work across the lap seam', () => {
  const rear = isolated(LENGTH - 1, 40);
  Object.assign(rear.cars[1], { s: 3.4, speed: 15 });
  step(rear, { gas: true });
  assert.ok(rear.cars[0].speed < 25 && rear.cars[1].speed > 15);
  assert.ok(rear.cars[0].impact && rear.cars[1].impact);
  assert.ok(rear.cars[1].s + LENGTH - rear.cars[0].s >= 4.3);
  const side = isolated(0, 30);
  Object.assign(side.cars[0], { drift: 4 });
  Object.assign(side.cars[1], { s: LENGTH, lane: 1.91, drift: -2 });
  step(side, { gas: true, right: true });
  assert.ok(side.cars[0].speed < 28 && side.cars[1].speed < 28);
  assert.ok(side.cars[1].lane - side.cars[0].lane >= 1.9);
});

test('crossing a finish after skipping gates, or recrossing a gate, earns no credit', () => {
  const r = isolated(LENGTH - 0.1);
  const p = r.cars[0];
  step(r, { gas: true });
  assert.ok(p.s > LENGTH);
  assert.equal(p.gate, 0);
  p.s = LENGTH / GATES - 0.1;
  step(r, { gas: true });
  assert.equal(p.gate, 1);
  p.s = LENGTH / GATES - 0.1;
  step(r, { gas: true });
  assert.equal(p.gate, 1);
  p.s = LAPS * LENGTH - 0.1;
  step(r, { gas: true });
  assert.equal(p.lap, 1);
  assert.equal(p.finished, false);
  assert.deepEqual(r.laps, []);
});

test('a rear impact taking the car back across a gate is resolved before lap timing', () => {
  const r = isolated(LENGTH - 0.15, 39);
  r.ticks = 24 * 60;
  r.time = 24;
  const [p, rival] = r.cars;
  p.gate = GATES - 1;
  Object.assign(rival, { s: LENGTH + 4.2, speed: 0 });
  step(r, { gas: true });
  assert.ok(p.impact > 0 && p.s < LENGTH);
  assert.equal(p.gate, GATES - 1);
  assert.equal(r.laps.length, 0);
  advance(r, 30, { gas: true });
  assert.equal(p.gate, GATES);
  assert.equal(r.laps.length, 1);
  assert.ok(r.laps[0] > 24 + DT && r.laps[0] <= r.time);
});

test('photo finish ranks by sub-frame crossing time even if the later car travels farther', () => {
  const finish = LAPS * LENGTH;
  const r = isolated();
  r.ticks = 73 * 60;
  r.time = 73;
  const [p, rival] = r.cars;
  for (const c of [p, rival]) {
    c.gate = LAPS * GATES - 1;
    c.lap = LAPS;
    c.laps.push(25, 24);
    c.lastSplit = 49;
  }
  Object.assign(p, { s: finish - 0.35, lane: 2, speed: 45 });
  Object.assign(rival, { s: finish - 0.05, lane: -2, speed: 20 });
  step(r, { gas: true });
  assert.ok(p.s > rival.s && p.finishTime > rival.finishTime);
  assert.equal(p.rank, 2);
  assert.equal(rival.rank, 1);
  assert.ok(r.time > 73 && r.time < 73 + DT);
  assert.equal(r.phase, 'finish');
});


test('a recovery right before a gate neither passes it nor spends or earns energy', () => {
  for (let gate = 0; gate < 24; gate++) {
    const r = green(), [p, a, b, c] = r.cars;
    Object.assign(p, { gate, s: (gate + 1) * LENGTH / GATES - .001, lane: 7, speed: 48, drift: 4 });
    for (const [i, other] of [a, b, c].entries()) {
      Object.assign(other, { s: p.s - (i === 0 ? LENGTH : 0), lane: (i-1) * 2.4, speed: 16 });
    }
    const before = p.s;
    step(r, { recover: true, gas: true, boost: true });
    assert.equal(p.s, before);
    assert.equal(p.gate, gate);
    assert.equal(p.energy, 45);
    assert.equal(p.boosting || p.drafting || p.offroad, false);
    assert.ok(p.speed < 20 && Math.abs(p.lane) <= HALF);
    for (const o of [a, b, c]) assert.ok(Math.abs(o.lane - p.lane) >= 1.9);
  }
});

test('an empty tank cannot pulse on and off while held in a slipstream', () => {
  const r = green(), [p, a] = r.cars;
  Object.assign(p, { s: 30, speed: 20, lane: 0, energy: .1 });
  Object.assign(a, { s: 41, speed: 20, lane: 0 });
  step(r, { gas: true, boost: true });
  assert.equal(p.energy, 0);
  for (let i = 0; i < 15; i++) {
    step(r, { gas: true, boost: true });
    assert.equal(p.boosting, false);
    assert.equal(p.drafting, true);
  }
  assert.ok(p.energy > 5);
  step(r, { gas: true });
  step(r, { gas: true, boost: true });
  assert.equal(p.boosting, true);
});

test('20,000 crowded starts including walls, recovery and lapped traffic', t => {
  let seed = 102, pairs = 0;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const clamp = x => Math.max(-7.3, Math.min(7.3, x));
  for (let i = 0; i < 20000; i++) {
    const r = createRace();
    r.phase = 'race';
    const s = rand() * LENGTH, lane = rand() * 14.6 - 7.3;
    for (const c of r.cars) Object.assign(c, {
      lane: clamp(lane + 6 * (rand() - .5)), speed: rand() * 48, drift: 4 * (rand() - .5),
      s: s + 8 * (rand() - .5) + LENGTH * (c.id % 2),
    });
    step(r, { gas: true, boost: true, recover: i % 7 === 0 });
    for (const p of r.cars) {
      assert.ok(Math.abs(p.lane) <= 7.300001);
      for (const o of r.cars.slice(p.id + 1)) {
        const d = p.s - o.s;
        const gap = Math.abs(d - Math.round(d / LENGTH) * LENGTH);
        assert.ok(gap >= 4.3 - 1e-5 || Math.abs(p.lane - o.lane) >= 1.9 - 1e-5, 'pack ' + i);
        pairs++;
      }
    }
  }
  assert.equal(pairs, 120000);
  t.diagnostic('seed 102 | ' + pairs + ' pairs clear at 0.00001 m tolerance');
});

test('sector milliseconds sum to the lap and deltas use one earlier completed lap', () => {
  const p = keyboardRun(true).r.cars[0];
  assert.equal(p.splits.length, 24);
  for (let i = 0; i < 3; i++) {
    const sum = lapParts(p, i).reduce((a, b) => a + Math.round(1000 * b), 0);
    assert.equal(sum, Math.round(1000 * p.laps[i]));
  }
  assert.equal(latestSplit({...p, gate: 3}).delta, null);
  assert.equal(latestSplit({...p, gate: 5}), null);
  assert.equal(latestSplit({...p, gate: 16}).reference, 1);
  const third = latestSplit({...p, gate: 19});
  assert.equal(third.reference, 2);
  assert.equal(third.delta, p.splits[18] - p.splits[10]);
  assert.equal(latestSplit(p).sector, 3);
  assert.deepEqual(lapParts(createRace().cars[0], 0), [null, null, null]);
});

test('corner signs match geometry and brake prompts depend on approach speed', () => {
  assert.equal(bends.length, 5);
  assert.equal(new Set(bends.map(b => b.right)).size, 2);
  for (const b of bends) {
    const s = b.s - 9;
    const fast = upcoming({s: s + LENGTH, speed: 52});
    assert.equal(fast.distance, 9);
    assert.equal(fast.index, b.index);
    assert.equal(fast.right, point(b.s).k > 0);
    assert.equal(fast.brake, true);
    assert.equal(upcoming({s, speed: 18}).brake, false);
  }
});

test('side warning handles the lap seam, hides finishers and picks nearest traffic', () => {
  const cars = createRace().cars, [p, a, b, c] = cars;
  Object.assign(p, { s: LENGTH + 1, lane: 0 });
  Object.assign(a, { s: -7, lane: -2 });
  Object.assign(b, { s: LENGTH, lane: -3 });
  Object.assign(c, { s: 2 * LENGTH - 9, lane: 2 });
  const [left, right] = trafficBehind(cars);
  assert.equal(left.id, b.id);
  assert.equal(left.alongside, true);
  assert.equal(right.alongside, false);
  assert.ok(Math.abs(right.gap - 10) < 1e-6);
  b.finished = true;
  c.s = p.s + 4;
  assert.equal(trafficBehind(cars)[0].id, a.id);
  assert.equal(trafficBehind(cars)[1], null);
});

test('time display rounds at minute boundaries and never prints signed zero as a gain', () => {
  assert.equal(clock(59.9999), '1:00.000');
  assert.equal(clock(3600.124), '60:00.124');
  assert.equal(deltaText(-.0001), '±0.000');
  assert.equal(deltaText(-.0311), '−0.031');
  assert.equal(deltaText(.9999), '+1.000');
});
