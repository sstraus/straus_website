/**
 * The rules of one battle, free of three.js: fair dice, the comparison and the round.
 * A round is one throw per side. Each side throws its own dice, once, in any order.
 */
export const SIDES = ['attack', 'defence'];
export const MAX_DICE = 3;
export const other = (side) => (side === 'attack' ? 'defence' : 'attack');

const cryptoByte = () => crypto.getRandomValues(new Uint8Array(1))[0];

/** `count` fair values 1..6. Bytes from 252 up are thrown away: 256 is not a multiple of 6. */
export function rollDice(count, byte = cryptoByte) {
  return Array.from({ length: count }, () => {
    let b;
    do b = byte(); while (b >= 252);
    return (b % 6) + 1;
  });
}

/** Dice indices from the highest value to the lowest; equal values keep their order. */
export const ranked = (values) => values.map((_, i) => i).sort((a, b) => values[b] - values[a] || a - b);

/**
 * Highest against highest, then second against second. A tie goes to the defence. Dice without
 * an opponent do not count. `pairs` holds dice indices, so the scene can move the right dice.
 */
export function resolveBattle(attack, defence) {
  const a = ranked(attack);
  const d = ranked(defence);
  const pairs = [];
  const losses = { attack: 0, defence: 0 };
  for (let i = 0; i < Math.min(a.length, d.length); i++) {
    const winner = attack[a[i]] > defence[d[i]] ? 'attack' : 'defence';
    losses[other(winner)] += 1;
    pairs.push({ attack: a[i], defence: d[i], winner });
  }
  return { pairs, losses };
}

/**
 * The state of the round. A side goes ready → rolling → settled. When both are settled the duel
 * runs, then the round is over and the next throw, by either side, starts a new one.
 */
export function createRound() {
  const sides = { attack: null, defence: null };
  const counts = { attack: MAX_DICE, defence: MAX_DICE };
  let phase = 'throwing'; // throwing | duel | over
  const clear = () => { for (const s of SIDES) sides[s] = null; };
  clear();

  return {
    get phase() { return phase; },
    counts,
    values: (side) => sides[side]?.values ?? null,
    status: (side) => (sides[side] ? (sides[side].settled ? 'settled' : 'rolling') : 'ready'),
    /** A side may throw once per round, or start the next round when this one is over. */
    canThrow: (side) => phase === 'over' || (phase === 'throwing' && !sides[side]),
    /** The dice in the hand can change until they are thrown. */
    canSetCount(side) { return this.canThrow(side); },
    /** Returns true when this throw started a new round (the old dice must leave the table). */
    throwDice(side, values) {
      if (!this.canThrow(side)) throw new Error(`${side} cannot throw now`);
      const fresh = phase === 'over';
      if (fresh) this.next();
      sides[side] = { values, settled: false };
      return fresh;
    },
    /** The dice of `side` stopped. Returns the battle when both sides are down, or null. */
    settle(side) {
      sides[side].settled = true;
      if (!SIDES.every((s) => sides[s]?.settled)) return null;
      phase = 'duel';
      return resolveBattle(sides.attack.values, sides.defence.values);
    },
    finishDuel() { phase = 'over'; },
    next() { clear(); phase = 'throwing'; },
  };
}
