/** The two player panels, the live sentence and the essay. */
import { SIDES, MAX_DICE, ranked } from './rules.js';
import { sentence } from './story.js';

const $ = (id) => document.getElementById(id);

export function createUi({ round, onThrow, onCount, onView, sound }) {
  const panels = Object.fromEntries(SIDES.map((side) => {
    const root = $(side);
    return [side, {
      root,
      counts: [...root.querySelectorAll('[data-count]')],
      go: root.querySelector('.go'),
      values: root.querySelector('.values'),
      loss: root.querySelector('.loss'),
    }];
  }));
  let losses = null; // shown so far in this duel
  let beaten = { attack: 0, defence: 0 };

  for (const side of SIDES) {
    panels[side].counts.forEach((b) => b.addEventListener('click', () => onCount(side, Number(b.dataset.count))));
    panels[side].go.addEventListener('click', () => onThrow(side));
  }
  const essay = $('essay');
  const toggleEssay = (open) => { essay.hidden = !open; };
  $('about').addEventListener('click', () => toggleEssay(essay.hidden));
  $('essay-close').addEventListener('click', () => toggleEssay(false));
  const showMuted = () => {
    $('sound').classList.toggle('muted', sound.muted);
    $('sound').setAttribute('aria-pressed', !sound.muted);
  };
  $('sound').addEventListener('click', () => { sound.toggle(); showMuted(); });
  showMuted();
  $('view').addEventListener('click', onView);
  window.addEventListener('keydown', (event) => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape') toggleEssay(false);
    const side = { a: 'attack', d: 'defence' }[event.key.toLowerCase()];
    if (side) onThrow(side);
  });

  function render() {
    $('live').innerHTML = sentence(round, losses);
    for (const side of SIDES) {
      const { root, counts, go, values, loss } = panels[side];
      const open = round.canThrow(side);
      counts.forEach((b) => {
        const on = Number(b.dataset.count) === round.counts[side];
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
        b.disabled = !round.canSetCount(side);
      });
      go.disabled = !open;
      root.classList.toggle('turn', open && round.phase === 'throwing');
      const thrown = round.status(side) === 'settled' ? round.values(side) : null;
      const pairs = Math.min(round.counts.attack, round.counts.defence);
      const shown = thrown ? ranked(thrown).map((i) => thrown[i]) : Array(round.counts[side]).fill('·');
      values.innerHTML = Array.from({ length: MAX_DICE }, (_, i) => {
        if (i >= shown.length) return '<i class="none"></i>';
        const state = !thrown ? 'empty' : losses && i >= pairs ? 'spare' : losses?.results[i] === undefined ? '' : losses.results[i] === side ? 'won' : 'lost';
        return `<i class="${state}">${shown[i]}</i>`;
      }).join('');
      loss.textContent = beaten[side] ? `−${beaten[side]}` : '';
    }
  }

  return {
    render,
    /** A new round: nothing lost yet. */
    clear() {
      losses = null;
      beaten = { attack: 0, defence: 0 };
    },
    startDuel(battle) { losses = { ...battle.losses, results: {} }; },
    hit({ index, winner, loser }) {
      losses.results[index] = winner;
      beaten[loser] += 1;
      render();
      panels[loser].loss.animate([{ transform: 'scale(1.9)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)' });
    },
  };
}
