// Draws the table: the two halves, and the hand. The other half is turned round, as on a real table: its Characters face yours. If the
// table lies sideways, the halves are next to each other, and the Characters of both are in the middle. Each player's cards face that player
// then: so an active card lies on its side on the screen, and a rested one stands.

import { paintOf, pictureOf, smallCard } from './cards.js';
import { esc, SEATS } from './sight.js';

export const cardKey = uid => `card${uid}`;
export const donKey = (kind, side) => `${kind}${side}`; // the active or the rested DON!! cards of a player

const SIGNS = [
  '<svg viewBox="0 0 24 24"><path d="M12 2.5a8.5 8.5 0 0 0-8.5 8.5c0 2.9 1.3 4.7 3 5.8V20a1.5 1.5 0 0 0 1.5 1.5h8A1.5 1.5 0 0 0 17.5 20v-3.2c1.7-1.1 3-2.9 3-5.8A8.5 8.5 0 0 0 12 2.5zM8.5 9a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6zm7 0a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6zM12 13.5l1.3 2.6h-2.6z" fill="currentColor" fill-rule="evenodd"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M12 8v13M7.5 11.5h9M4 13.5a8 7.5 0 0 0 16 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="5" r="2.3" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
];
/** The sign of the Pirate or the Marine: a skull or an anchor, always the same for a player, also when the table turns. */
export const signHtml = side => `<i class="sign${side + 1} drawn">${SIGNS[side]}</i>`;
/** Against the computer the names are enough. */
export const plateHtml = ({ names }, side, words = '') => `<b class="plate">${names === SEATS ? signHtml(side) : ''}${names[side]}${words && ` <small>${words}</small>`}</b>`;
/** If one person plays both sides at one screen, it says who of them decides. */
const nameplate = (sight, side) => plateHtml(sight, side, sight.solo && sight.screen !== 'table' ? (side === sight.view.player ? 'decides now' : 'waits') : '');
const empty = words => `<span class="void">${words}</span>`;
/** The distance between cards that lie in a row or a pile, so that they fit: as far apart as possible, up to `most`. */
const stepFor = (cards, room, most) => Math.min(most, room / Math.max(1, cards - 1)).toFixed(2);

/** The cards lie on their side, as the player sees them, one over the other: the top one is seen whole. Sideways it is the nearest to the player, and otherwise the lowest on the screen. */
function lifeHtml({ view, bottom, isSideways }, side) {
  const cards = view.players[side].life;
  const step = isSideways ? stepFor(cards.length, 11.6 - 6, 1.4) : stepFor(cards.length, 11.8 - 6, 1.7); // a card is 6rem high, see .lifecard
  const from = isSideways ? (side === bottom ? 'left' : 'right') : 'top';
  const pile = cards.toReversed().map((card, i) => {
    const place = `${from}:${((isSideways ? cards.length - 1 - i : i) * step).toFixed(2)}rem`; // sideways the top one is next to the number
    if (!card) return `<i class="lifecard" style="${place}"></i>`;
    const { colors, name } = view.cards[card.id];
    return `<button class="lifecard up" tabindex="-1" data-uid="${card.uid}" data-key="" style="${place};--paint:${paintOf(colors)}">${esc(name)}</button>`;
  });
  const isOut = !cards.length && view.turn > 0;
  return `<div class="life ${isOut ? 'out' : ''}">
    <div class="total"><b>${cards.length}</b>Life</div><div class="stack">${pile.join('') || empty(isOut ? 'No Life left' : 'Life')}</div></div>`;
}

/** The cost area: active DON!! cards upright, rested ones on their side, as the player sees them, and each kind with its number. */
function costArea({ active, rested, held }, side, mark, isSideways) {
  const group = (kind, amount) => {
    const { marks = '', count = 0, which, tab } = mark(donKey(kind, side));
    const isLying = (kind === 'rested') !== isSideways;
    const step = isLying ? stepFor(amount, 16.2, 4.8) : stepFor(amount, 17.6, 3.6);
    const cards = Array.from({ length: amount }, (_, i) => {
      const isPicked = which ? which.includes(i) : i < count;
      const place = `left:${(i * step).toFixed(2)}rem`;
      return `<button class="don ${kind} ${isLying ? 'lying' : ''} ${marks.replace('picked', '')} ${isPicked ? 'picked' : ''}" data-key="${donKey(kind, side)}" data-i="${i}" tabindex="${tab && !i ? 0 : -1}" aria-label="${kind} DON!!" style="${place}">DON!!</button>`;
    });
    return `<div class="dongroup ${kind}"><div class="total"><b>${amount}</b>${kind}</div><div class="row">${cards.join('')}</div></div>`;
  };
  return `<div class="costarea">${group('active', active)}${group('rested', rested)}
    ${held ? `<small class="held">${held} rested: not active next turn</small>` : ''}</div>`;
}

/** @param mark what the question says about a key: { marks, number, doing, count, which, tab }, see ask.js: `count` and `which` are about DON!! cards */
export function halfHtml(sight, side, mark) {
  const { view, bottom, names, isSideways } = sight;
  const { leader, characters, stage, deck, trash, don } = view.players[side];
  const draw = (card, more) => smallCard(card, view.cards[card.id], { ...more, isLying: Boolean(card.rested) !== isSideways });
  const slot = (area, card, words) => {
    const key = card && cardKey(card.uid);
    return `<div class="slot" style="grid-area:${area}">${card ? draw(card, { zone: 'field', key, mark: mark(key) }) : empty(words)}</div>`;
  };
  const [top] = trash;
  const shown = view.revealed.filter(card => card.owner === side).at(-1); // next to the deck
  return `<section class="half ${side === bottom ? 'near' : 'far'} ${view.active === side ? 'turn' : ''}" aria-label="${names[side]}">
    ${[0, 1, 2, 3, 4].map(i => slot(`c${i + 1}`, characters[i], 'Character')).join('')}${slot('leader', leader, 'Leader')}${slot('stage', stage, 'Stage')}
    ${lifeHtml(sight, side)}${costArea(don, side, mark, isSideways)}
    <div class="pile dondeck"><div class="back don ${don.deck ? '' : 'none'}"><span><b>${don.deck}</b>DON!! deck</span></div></div>
    <div class="pile deck"><div class="back ${deck ? '' : 'none'} ${deck > 0 && deck < 6 ? 'low' : ''}"><span><b>${deck}</b>Deck</span></div></div>
    <button class="pile trash" data-do="trash${side}" aria-label="Trash of ${names[side]}, ${trash.length} cards: show them">
      ${top ? draw(top, { zone: 'pile' }) : empty('')}<b>Trash ${trash.length}</b></button>
    <div class="free">${shown ? `${draw(shown, { zone: 'revealed' })}<b>Revealed</b>` : ''}</div>
    ${isSideways ? `<div class="notes">${notesHtml(view.players[side])}</div>` : ''}
  </section>`;
}

const notesHtml = ({ notes }) => notes.map(words => `<span class="note" title="${esc(words)}">${esc(words)}</span>`).join('');

/** A card in the hand of the other player, when a match is watched again. */
const miniHtml = ({ uid, id }, { name, colors, hasPicture }) => `<button class="mini" tabindex="-1" data-uid="${uid}" data-key="" aria-label="${esc(name)}" style="--paint:${paintOf(colors)}">${hasPicture ? `<img src="${pictureOf(id)}" alt="" decoding="sync" draggable="false">` : esc(name)}</button>`;

/** An edge of the table: a player with the backs of their hand. That is the other one, or both of them if their hands are on phones. Sideways it is half as wide, so the backs lie closer, and the notes are on the table. */
export function edgeHtml(sight, links, side = 1 - sight.view.player) {
  const { view, bottom, screen, isSideways } = sight;
  const player = view.players[side];
  const place = isSideways ? (side === bottom ? 'left' : 'right') : screen === 'table' && side === bottom ? 'below' : '';
  const step = isSideways ? ` style="--step:${stepFor(player.hand.length, 10.8, 2.4)}rem"` : '';
  return `<header class="edge ${place}">${nameplate(sight, side)}<span class="backs"${step}>${player.hand.map(card => (card ? miniHtml(card, view.cards[card.id]) : '<i></i>')).join('')}</span>
    <b class="amount">Hand ${player.hand.length}</b>${isSideways ? '' : `${notesHtml(player)}<span class="links">${links}</span>`}</header>`;
}

export function handHtml(sight, mark) {
  const { view } = sight;
  const player = view.players[view.player];
  const { hand } = player;
  const cards = hand.map(card => smallCard(card, view.cards[card.id], { zone: 'hand', key: cardKey(card.uid), mark: mark(cardKey(card.uid)) }));
  return `<footer class="hand"><div class="who">${nameplate(sight, view.player)}<b class="amount">Hand ${hand.length}</b>${notesHtml(player)}</div>
    <div class="fan ${hand.length > 9 ? 'crowded' : ''}" style="--step:${stepFor(hand.length, 77, 9.6)}rem">${cards.join('') || empty('No cards in hand')}</div></footer>`;
}
