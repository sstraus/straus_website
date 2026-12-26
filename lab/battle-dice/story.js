/** The words on screen, free of the DOM. */
export const NAMES = { attack: 'Attack', defence: 'Defence' };
const tag = (side) => `<b class="${side}">${NAMES[side].toLowerCase()}</b>`;

/** The sentence under the title for the state of the round. */
export function sentence(round, losses) {
  if (round.phase === 'duel') return 'Highest against highest. A tie goes to the defence.';
  if (round.phase === 'over') {
    const { attack, defence } = losses;
    if (attack && defence) return `The ${tag('attack')} loses ${attack}, the ${tag('defence')} loses ${defence}.`;
    const loser = attack ? 'attack' : 'defence';
    return `The ${tag(loser)} loses ${attack || defence}. The other side loses nothing.`;
  }
  const a = round.status('attack');
  const d = round.status('defence');
  if (a === 'ready' && d === 'ready') return 'Pick your dice, then throw. Each side throws its own.';
  if (a !== 'ready' && d !== 'ready') return 'The dice decide.';
  return `Now the ${tag(a === 'ready' ? 'attack' : 'defence')} throws.`;
}
