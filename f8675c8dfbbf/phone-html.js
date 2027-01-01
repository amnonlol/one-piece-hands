// Draws the page on a phone: the hand, and what is asked about it.

import { smallCard } from './cards.js';
import { battleHtml, buttonHtml, resultWords } from './screen.js';
import { esc, namesOf } from './sight.js';
import { cardKey, signHtml } from './table.js';
import { waitingHint } from './words.js';

/** What the page says while there is no line to the simulator, by the state in link.js. */
const LINES = {
  calling: ['Looking for the big screen…', ''],
  absent: ['The big screen does not answer', 'Start a game there for two players with their hands on their phones. This page keeps looking for it.'],
  offline: ['No internet', 'This phone needs it to find the big screen. This page keeps trying.'],
  unreachable: ['The big screen can’t be reached from here', 'Use the same Wi-Fi as the computer, not the one for guests, and switch off a VPN. This page keeps trying.'],
  lost: ['The connection is gone', 'Looking for the big screen again…'],
  elsewhere: ['This hand is on another phone now', ''],
};
const NO_KEY = ['Scan the code on the big screen', 'It opens your hand here. The codes are there when two players start a game with their hands on their phones.'];

/** @returns { title, hint, buttons, kind } of the box at the top */
function wordsFor({ sight, question, ui, state, hasKey }) {
  const line = !hasKey ? NO_KEY : state !== 'open' ? LINES[state] : null;
  if (line) return { title: line[0], hint: line[1], buttons: state === 'elsewhere' ? [{ words: 'Take it back', do: 'reload', first: true }] : [], kind: hasKey && state !== 'calling' ? 'trouble' : '' };
  if (!sight) return { title: 'Connected', hint: 'Your hand comes here as soon as a game starts on the big screen.', buttons: [], kind: '' };
  const { view, names } = sight;
  if (ui.sure) return { title: ui.sure.title, hint: esc(ui.sure.hint), buttons: [{ words: 'Leave it', do: 'notSure' }, ui.sure.yes], kind: 'yours' };
  if (view.result) return { ...resultWords(sight), buttons: [], kind: view.result.winner === view.player ? 'won' : 'lost' };
  if (question) return { ...question, buttons: [...(question.menu?.entries ?? []), ...question.buttons], kind: 'yours' };
  const { player, question: asked } = view.prompt;
  if (player === view.player) return { title: 'Look at the big screen', hint: 'What you decide now is on the table.', buttons: [], kind: 'there' };
  return { title: `${names[player]} is deciding`, hint: waitingHint(asked), buttons: [], kind: '' };
}

function headHtml(seat, sight, state, hasKey) {
  if (!hasKey) return '<header><b class="who">One Piece hands</b></header>';
  const name = `<b class="who">${signHtml(true, seat)}${namesOf(true)[seat]}</b>`;
  const { turn, active, players } = sight?.view ?? {};
  const facts = turn ? `<span>Turn ${turn}: ${active === seat ? 'yours' : namesOf(true)[active]}</span><span class="dons"><b>${players[seat].don.active}</b> DON!!</span>` : '';
  return `<header>${name}${facts}<i class="light ${state === 'open' ? 'on' : ''}" title="${state === 'open' ? 'Connected' : 'Not connected'}"></i></header>`;
}

/** A card on this page lies upright and alone, also if it is rested on the table or has DON!! cards. */
const cardHtml = (card, sight, question) => smallCard({ ...card, rested: undefined, don: 0 }, sight.view.cards[card.id], { zone: 'hand', key: cardKey(card.uid), mark: question?.mark(cardKey(card.uid)) });
const groupHtml = (title, cards, sight, question) => `<section class="group">${title ? `<h2>${esc(title)}</h2>` : ''}<div class="fan">${cards.map(card => cardHtml(card, sight, question)).join('')}</div></section>`;

/** Which cards are shown: those that are asked about, and the hand. The hand makes room if nothing in it can be picked, but not in the Main Phase. @returns [{ title, cards }] */
export function groupsOf(sight, question, { aside }) {
  const { hand } = sight.view.players[sight.view.player];
  const tray = !aside && question?.tray;
  const isAsked = sight.prompt?.question === 'main' || hand.some(({ uid }) => question?.keys.includes(cardKey(uid)));
  return [
    ...(tray?.cards ? [{ title: tray.title, cards: tray.cards }] : []),
    ...(!tray || isAsked ? [{ title: tray ? 'Your hand' : '', cards: hand }] : []),
  ];
}

const tileHtml = ({ key, marks, html, isNumber }) => `<button class="tile ${isNumber ? 'digit' : 'words'} ${marks}" data-key="${key}">${html}</button>`;
/** For which card a Counter is. */
const receiversHtml = receivers => (receivers?.length ? `<div class="receivers"><span>For</span>${receivers.map(({ key, name, power, isAttacked, isNow }) => `<button data-key="${key}" class="${isNow ? 'now' : ''}">${esc(name)} ${power}${isAttacked ? ' (attacked)' : ''}</button>`).join('')}</div>` : '');

/**
 * @param seat the player whose hand it is
 * @param sight see sight.js, or null if there is no game
 * @param question from ask.js, or null if nothing is asked here
 * @param ui { sure, aside }
 * @param state of the line, see callComputer() in link.js
 */
export function phoneHtml({ seat, sight, question, ui, state, hasKey = true }) {
  const { title, hint, buttons, kind } = wordsFor({ sight, question, ui, state, hasKey });
  const tray = question?.tray;
  const isHidden = tray && !groupsOf(sight, question, ui).some(group => group.cards === sight.view.players[seat].hand);
  const toggle = tray && (ui.aside || isHidden) ? [{ words: ui.aside ? 'Back to the question' : 'See your hand', do: 'aside' }] : [];
  const tiles = !ui.aside && tray?.tiles;
  const cards = sight ? groupsOf(sight, question, ui) : [];
  const isEmpty = sight && !tiles && !cards.some(group => group.cards.length);
  const isAsking = state === 'open' && question && !ui.sure;
  const isCountering = sight?.prompt?.question === 'counter'; // then only the Counters matter, see phone.css
  return `${headHtml(seat, sight, state, hasKey)}
    <section class="ask ${kind}" role="status"><div><b>${esc(title)}</b>${hint ? `<p>${hint}</p>` : ''}</div>${sight && isAsking ? battleHtml(sight) : ''}</section>
    <div class="cards ${isCountering ? 'countering' : ''}">${tiles ? `<div class="tiles">${tiles.map(tileHtml).join('')}</div>` : ''}${cards.map(({ title: words, cards: some }) => groupHtml(words, some, sight, question)).join('')}
      ${isEmpty ? '<p class="empty">No cards in hand</p>' : ''}</div>
    <footer>${isAsking ? receiversHtml(question.receivers) : ''}<div class="buttons">${[...toggle, ...buttons.filter(({ off }) => !off)].map(buttonHtml).join('')}</div></footer>`;
}

export const RATIO = 11.8 / 8.4; // the height of a card for its width
/**
 * How wide a card can be so that all of them are in sight at once.
 * @param amounts how many cards each group has
 * @param room { width, height } for the cards alone, in pixels
 * @param gap between two cards
 * @param least it never gets smaller than this: then the page can be scrolled
 */
export function cardWidth(amounts, { width, height }, gap, least) {
  let best = least;
  for (let columns = 1; columns <= Math.max(0, ...amounts); columns++) {
    const rows = amounts.reduce((sum, amount) => sum + Math.ceil(amount / columns), 0);
    const wide = (width - gap * (columns - 1)) / columns;
    const high = (height - gap * (rows - 1)) / rows / RATIO;
    best = Math.max(best, Math.min(wide, high));
  }
  return Math.floor(best);
}
