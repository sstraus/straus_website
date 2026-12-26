/**
 * Moves the six dice: waiting in the hand, the throw (played back from the simulation), the
 * line-up along the divider and the duel. A die always has a target pose; when the act changes,
 * it blends from where it is to the new target, so nothing ever jumps.
 */
import * as THREE from 'three/webgpu';
import { SIDES, other } from './rules.js';
import { FRAME, faceTurn, handPosition, samplePose } from './throw.js';

const SIGN = { attack: -1, defence: 1 };
const ROW = { front: 1.35, beaten: 3.3, spare: 5.3, gap: 1.9 };
const LINE_UP = 0.75; // seconds to form the row
const STRIKE = 0.5; // seconds from one pair to the next
const BLOW = 0.3; // seconds from the jump of the winner to the hit
const AFTER = 0.75;

const ease = (k) => k * k * (3 - 2 * k);
const clamp01 = (k) => Math.min(1, Math.max(0, k));
const UP = new THREE.Vector3(0, 1, 0);

/** The nearest orientation with every face square to the tray. */
export function squared(q, out = new THREE.Quaternion()) {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  m.extractBasis(x, y, new THREE.Vector3());
  const snap = (v, taken) => {
    const parts = v.toArray();
    if (taken >= 0) parts[taken] = 0;
    const axis = parts.reduce((best, n, i) => (Math.abs(n) > Math.abs(parts[best]) ? i : best), taken === 0 ? 1 : 0);
    v.set(0, 0, 0).setComponent(axis, Math.sign(parts[axis]));
    return axis;
  };
  snap(y, snap(x, -1));
  return out.setFromRotationMatrix(m.makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
}

export function createChoreography({ dice, waves, sparks, events }) {
  const all = [];
  for (const side of SIDES) {
    dice[side].forEach(({ group, mesh }, index) => {
      all.push({
        side, index, sign: SIGN[side], group, mesh, info: mesh.userData,
        act: 'hand', shown: 1, blend: null, glow: 0, fade: 0,
        rest: new THREE.Vector3(), square: new THREE.Quaternion(),
      });
    });
  }
  const of = (side) => all.filter((d) => d.side === side);
  const counts = { attack: dice.attack.length, defence: dice.defence.length };
  const throws = { attack: null, defence: null };
  let duel = null;
  let clock = 0;

  const position = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const euler = new THREE.Euler();

  function changeAct(die, act, seconds, arc = 0) {
    die.act = act;
    die.blend = { p: die.group.position.clone(), q: die.group.quaternion.clone(), t: 0, seconds, arc };
  }

  function toHand(side) {
    throws[side] = null;
    for (const die of of(side)) if (die.act !== 'hand') changeAct(die, 'hand', 0.6, 1.6);
  }

  const targets = {
    hand(die) {
      const visible = Math.min(die.index, counts[die.side] - 1);
      position.fromArray(handPosition(die.sign, visible, counts[die.side]));
      const t = clock + die.index * 1.7 + die.sign;
      position.y += Math.sin(t * 1.9) * 0.09;
      turn.setFromEuler(euler.set(0.5 + Math.sin(t * 0.6) * 0.35, t * 0.55, 0.45 + Math.cos(t * 0.5) * 0.3));
    },
    fly(die) {
      const flight = throws[die.side];
      const k = samplePose(flight.run, die.index, flight.time, position, qa, qb);
      turn.slerpQuaternions(qa, qb, k);
    },
    row(die) {
      const { slot, hitAt, won } = die.part;
      const x = slot.paired ? ROW.front : ROW.spare;
      position.set(die.sign * x, 0.5, slot.z);
      turn.copy(die.square);
      if (!slot.paired) return;
      const t = duel.time - hitAt; // 0 = the blow lands
      if (won) {
        // Up, towards the opponent, and down hard on its own place.
        const k = clamp01((t + BLOW) / BLOW);
        const back = clamp01(t / 0.35);
        position.y += Math.sin(k * Math.PI * 0.86) * 1.5 * (1 - back) * (t < 0 ? 1 : 1 - back);
        position.x -= die.sign * 0.5 * k * (1 - ease(back));
        turn.premultiply(qa.setFromAxisAngle(new THREE.Vector3(0, 0, 1), die.sign * 0.5 * Math.sin(k * Math.PI) * (t < 0 ? 1 : 0)));
      } else {
        // Knocked over backwards, one full turn, so the same face is up again.
        const k = clamp01(t / 0.62);
        const slide = 1 - (1 - k) ** 2;
        position.x += die.sign * (ROW.beaten - ROW.front) * slide;
        position.y += Math.sin(k * Math.PI) * 1.05;
        turn.premultiply(qa.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -die.sign * Math.PI * 2 * slide));
      }
    },
    rest(die) {
      position.copy(die.rest);
      turn.copy(die.group.quaternion);
    },
  };

  /** Dice set down softly by the show, not by the simulation. */
  function tap(die, level) {
    events.sound('felt', level, die.group.position.x, die.group.position.z);
  }

  function updateThrow(side, dt) {
    const flight = throws[side];
    if (!flight || flight.landed) return;
    if (flight.wait > 0) {
      flight.wait -= dt;
      return;
    }
    flight.time += dt;
    while (flight.next < flight.run.impacts.length && flight.run.impacts[flight.next].time <= flight.time) {
      const hit = flight.run.impacts[flight.next++];
      events.contact(hit);
      if (hit.kind !== 'felt' || hit.speed < 2.5) continue;
      const force = Math.min(1, hit.speed / 16);
      waves.add(hit.x, hit.z, force * 1.1, side);
      if (force > 0.45) sparks[side].burst(hit.x, 0.05, hit.z, Math.round(force * 9), 3 + force * 4);
    }
    if (flight.time < flight.run.duration + FRAME) return;
    flight.landed = true;
    for (const die of of(side).slice(0, flight.run.count)) {
      die.act = 'rest';
      die.rest.copy(die.group.position);
    }
    events.landed(side);
  }

  function updateDuel(dt) {
    if (!duel) return;
    duel.time += dt;
    duel.hits.forEach((hit) => {
      if (hit.done || duel.time < hit.at) return;
      hit.done = true;
      const sign = SIGN[hit.loser];
      waves.add(sign * 0.6, hit.z, 2, hit.winner);
      sparks[hit.winner].burst(sign * 0.75, 0.9, hit.z, 44, 8);
      events.hit(hit);
    });
    for (const die of all) {
      // The beaten die comes down after its somersault.
      if (die.act !== 'row' || !die.part.slot.paired || die.part.won || die.part.down) continue;
      if (duel.time < die.part.hitAt + 0.6) continue;
      die.part.down = true;
      tap(die, 0.4);
    }
    if (!duel.over && duel.time > duel.end) {
      duel.over = true;
      events.over();
    }
  }

  return {
    setCount(side, count) { counts[side] = count; },
    gather() {
      duel = null;
      SIDES.forEach(toHand);
    },
    /** Throws the dice of `side`: `run` from simulateThrow, `values` from the random generator. */
    launch(side, run, values) {
      const mine = of(side).slice(0, run.count);
      const far = mine.some((d) => d.blend && d.blend.t < 0.5 && d.blend.arc > 0);
      const wait = far ? 0.55 : 0.26;
      mine.forEach((die, i) => {
        // New pips on the cube: turn the cube the other way, so the eye sees no change.
        const face = new THREE.Quaternion(...faceTurn(values[i], run.up[i]));
        die.group.quaternion.multiply(die.mesh.quaternion).multiply(qa.copy(face).invert());
        die.mesh.quaternion.copy(face);
        changeAct(die, 'fly', wait, 0.7);
      });
      throws[side] = { run, wait, time: 0, next: 0, landed: false };
    },
    /** Lines the dice up and fights the pairs of `battle` one after the other. */
    fight({ pairs }) {
      const rowZ = (i, n) => (i - (n - 1) / 2) * ROW.gap;
      const hits = pairs.map((pair, i) => ({
        at: LINE_UP + 0.35 + BLOW + i * STRIKE, z: rowZ(i, pairs.length), index: i,
        winner: pair.winner, loser: other(pair.winner), done: false,
      }));
      for (const side of SIDES) {
        const mine = of(side).slice(0, throws[side].run.count);
        const spare = mine.filter((d) => !pairs.some((p) => p[side] === d.index));
        for (const die of mine) {
          const i = pairs.findIndex((p) => p[side] === die.index);
          die.part = i >= 0
            ? { slot: { paired: true, z: hits[i].z }, hitAt: hits[i].at, won: pairs[i].winner === side }
            : { slot: { paired: false, z: rowZ(spare.indexOf(die), spare.length) }, hitAt: 0, won: false };
          squared(die.group.quaternion, die.square);
          changeAct(die, 'row', LINE_UP, 1.3);
        }
      }
      duel = { time: 0, hits, over: false, end: hits.at(-1).at + AFTER };
    },
    update(dt) {
      clock += dt;
      for (const side of SIDES) updateThrow(side, dt);
      updateDuel(dt);
      for (const die of all) {
        targets[die.act](die);
        if (die.blend) {
          die.blend.t = Math.min(1, die.blend.t + dt / die.blend.seconds);
          const k = ease(die.blend.t);
          position.lerpVectors(die.blend.p, position, k).addScaledVector(UP, Math.sin(k * Math.PI) * die.blend.arc);
          turn.slerpQuaternions(die.blend.q, turn, k);
          if (die.blend.t === 1) {
            die.blend = null;
            if (die.act === 'row') tap(die, 0.22);
          }
        }
        die.group.position.copy(position);
        die.group.quaternion.copy(turn);

        const follow = (value, goal, rate) => value + (goal - value) * (1 - Math.exp(-dt * rate));
        const fought = die.act === 'row' && die.part.slot.paired && duel?.time >= die.part.hitAt;
        const spare = die.act === 'row' && !die.part.slot.paired;
        die.glow = follow(die.glow, fought && die.part.won ? 0.55 : die.act === 'fly' ? 0.28 : 0.06, fought ? 9 : 4);
        die.fade = follow(die.fade, fought && !die.part.won ? 0.86 : spare ? 0.6 : 0, 7);
        die.shown = follow(die.shown, die.index < counts[die.side] ? 1 : 0, 14);
        die.info.glow = die.glow;
        die.info.fade = die.fade;
        die.group.scale.setScalar(Math.max(die.shown, 0.0001));
      }
    },
  };
}
