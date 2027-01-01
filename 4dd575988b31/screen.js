// Puts the screen together: the table with the band in the middle, the tray, the menu next to a card, and what happened.

import { bigCard, smallCard, textHtml } from './cards.js';
import { esc, namesOf, plural, withNames } from './sight.js';
import { cardKey, edgeHtml, halfHtml, handHtml } from './table.js';
import { fightOf, waitingHint } from './words.js';

const BIG_CARDS = 5; // up to so many cards in the tray are shown with their text

/** @param button { words, small, first: the usual answer, off, pick: numbers of options, or do: something for the page itself } */
export function buttonHtml({ words, small, first, long, off, pick, do: what }) {
  const action = what ? `data-do="${what}"` : `data-pick="${pick ?? ''}"`;
  const kind = [first && 'first', long && 'long'].filter(Boolean).join(' ');
  return `<button ${action} class="${kind}" ${off ? 'disabled' : ''}><b>${textHtml(words)}</b>${small ? `<small>${small}</small>` : ''}</button>`;
}

/**
 * @param sight see sight.js
 * @param question from ask.js, or null if nobody at the screen has to decide
 * @param ui what is open on the page now: { sure, list, keys, aside, message, isFast }, and `canUndo`, see main.js. If a match is
 * watched again, `replay` has what is there instead of the usual: { band, links, keys }, see replay-html.js. If the hands are on
 * phones, `phones` says for each player whether theirs is there, `hasOldPage` whether one shows an old page, and `codes` is what they scan, if that is open
 */
export function tableHtml(sight, question, ui) {
  const { view, bottom, isSideways } = sight;
  const isShared = sight.screen === 'table';
  const mark = key => question?.mark(key) ?? {};
  const usual = () => [['undo', 'Undo'], ['keys', 'Keys'], ['pace', ui.isFast ? 'Computer: fast' : 'Computer: calm'], ['layout', isSideways ? 'Table: sideways' : 'Table: turning'], ['codes', ui.hasOldPage ? 'Phones: old page' : 'Phones'], ...(view.result ? [] : [['giveUp', 'Give up']])].filter(([what]) => (what !== 'pace' || !sight.solo) && (!['layout', 'codes'].includes(what) || isShared));
  const links = (ui.replay?.links ?? usual()).map(([what, words]) => `<button data-do="${what}" ${what === 'undo' && !ui.canUndo ? 'disabled' : ''}>${words}</button>`).join('');
  const band = ui.replay?.band ?? bandHtml(sight, question, ui);
  const halves = isSideways
    ? [edgeHtml(sight, '', 0), `<nav class="links">${links}</nav>`, edgeHtml(sight, '', 1), halfHtml(sight, 0, mark), halfHtml(sight, 1, mark), band]
    : [edgeHtml(sight, links, isShared ? 1 - bottom : undefined), halfHtml(sight, 1 - bottom, mark), band, halfHtml(sight, bottom, mark), isShared ? edgeHtml(sight, '', bottom) : handHtml(sight, mark)];
  return [
    ...halves,
    trayHtml(sight, question, ui, mark),
    question?.menu && ui.list === null && !ui.keys && !ui.codes ? menuHtml(question.menu) : '',
  ].join('');
}

// ---- The band in the middle: whose turn, the battle, the question and its buttons ----

export function turnHtml({ view, bottom, solo, seats, names, isSideways }) {
  if (!view.turn) return '<div class="turnbox"><b>Start</b></div>';
  const isNear = view.active === bottom;
  return `<div class="turnbox"><b>Turn ${view.turn}</b><span>${(isSideways ? '◀▶' : '▼▲')[isNear ? 0 : 1]} ${isNear && !solo && !seats ? 'Your' : `${names[view.active]}'s`} turn</span></div>`;
}

export function battleHtml(sight) {
  const fight = fightOf(sight);
  if (!fight) return '';
  const succeeds = fight.lead >= 0;
  const [from, to] = fight.names.map((name, i) => `<span><small>${esc(name)}</small><b>${fight.powers[i]}</b></span>`);
  return `<div class="battle ${succeeds === (sight.view.active === sight.view.player) ? 'good' : 'bad'}">${from}<i>▶</i>${to}<em>${succeeds ? 'succeeds' : 'fails'}</em></div>`;
}

const RESULTS = { true: 'You win!', false: 'You lose' };
export function resultWords({ view, solo, names }) {
  const { winner, reason } = view.result;
  if (winner === null) return { title: 'Nobody wins', hint: esc(reason) };
  const loser = names[1 - winner];
  return { title: solo ? `${names[winner]} wins` : RESULTS[winner === view.player], hint: esc(reason === 'conceded' ? `${loser} gave up.` : `${loser} lost: ${reason}.`) };
}

/** What the table says while somebody decides with their hand. */
function phoneWords({ view: { prompt }, names }, phones) {
  const name = names[prompt.player];
  if (phones[prompt.player]) return { title: `${name}: look at your phone`, hint: waitingHint(prompt.question), buttons: [], kind: '' };
  return { title: `${name} needs a phone now`, hint: 'Their hand is only there.', buttons: [{ words: 'Show the codes', do: 'codes', first: true }], kind: '' };
}

function bandWords(sight, question, { sure, message, phones, codes }) {
  const { view, solo, names } = sight;
  if (message) return { title: message, hint: '', buttons: [{ words: 'Try again', do: 'open', first: true }], kind: 'trouble' };
  // The safe answer lies where the button was that asked for it, in case of a double click.
  if (sure) return { title: sure.title, hint: esc(sure.hint), buttons: [sure.yes, { words: view.result ? 'Leave it' : 'Go on playing', do: 'notSure' }].flat(), kind: 'yours' };
  if (view.result) return { ...resultWords(sight), buttons: [{ words: 'Watch the replay', do: 'watch' }, { words: 'Other decks', do: 'decks' }, { words: 'Play again', do: 'again', first: true }], kind: solo || view.result.winner === view.player ? 'won' : 'lost' };
  if (!question && sight.screen === 'table') return codes ? { ...phoneWords(sight, phones), buttons: [] } : phoneWords(sight, phones);
  if (!question) return { title: `${names[view.prompt.player]} is thinking…`, hint: waitingHint(view.prompt.question), buttons: [], kind: '' };
  const { title, hint, buttons, tray } = question;
  return { title: solo ? `${names[view.player]}: ${title}` : title, hint, buttons, tray, kind: 'yours' };
}

function bandHtml(sight, question, ui) {
  const { title, hint, buttons, tray, kind } = bandWords(sight, question, ui);
  const aside = tray ? [{ words: ui.aside ? `Show the ${tray.tiles ? 'choices' : 'cards'}` : 'See the table', do: 'aside' }] : [];
  return `<section class="band ${kind}">${turnHtml(sight)}${battleHtml(sight)}
    <div class="question" role="status"><b>${textHtml(title)}</b><p>${hint}</p></div><div class="buttons">${[...aside, ...buttons].map(buttonHtml).join('')}</div></section>`;
}

// ---- The tray, over the other half of the table: cards that are not on the table, and choices in words ----

const KEYS = [
  ['Arrow keys', 'go from card to card; the panel on the right shows its text'],
  ['Tab', 'go to the next thing that you can use'],
  ['Enter', 'click the card, or press the button'],
  ['Space', 'press the dark button'],
  ['1 to 9', 'press the buttons next to the card or the question'],
  ['Esc', 'take back your picks, or close something'],
  ['Ctrl+Z', 'take back the last decision'],
];
const trayBox = (title, inside, kind = '', button = '') => `<section class="tray ${kind}">${title ? `<header><b>${title}</b>${button}</header>` : ''}<div class="inside">${inside}</div></section>`;
const closeButton = buttonHtml({ words: 'Close', do: 'close' });

function trayHtml({ view, names, isSideways }, question, { keys, list, aside, replay, codes }, mark) {
  const over = isSideways ? (view.player ? ' left' : ' right') : ''; // the half of the other player, as always
  if (codes) return trayBox('Scan your code with the camera of your phone', codes, 'codes', closeButton);
  if (keys) return trayBox('Keys', (replay?.keys ?? KEYS).map(([key, does]) => `<p><kbd>${key}</kbd> ${does}</p>`).join(''), 'keys', closeButton);
  if (list !== null) {
    const { trash } = view.players[list];
    return trayBox(`Trash of ${names[list]}: ${trash.length ? `${plural(trash.length, 'card')}, the newest first` : 'no cards yet'}`, trash.map(card => smallCard(card, view.cards[card.id], { zone: 'list' })).join(''), over, closeButton);
  }
  if (!question?.tray || aside) return '';
  const { title, cards, tiles } = question.tray;
  if (tiles) return trayBox('', tiles.map(tileHtml).join(''), `tiles${over}`);
  const draw = cards.length <= BIG_CARDS ? bigCard : smallCard;
  return trayBox(title, cards.map(card => draw(card, view.cards[card.id], { zone: 'looking', key: cardKey(card.uid), mark: mark(cardKey(card.uid)) })).join(''), (cards.length <= BIG_CARDS ? 'bigs' : '') + over);
}
const tileHtml = ({ key, marks, uid, html, isNumber }) => `<button class="tile ${isNumber ? 'digit' : 'words'} ${marks}" data-key="${key}" ${uid === undefined ? '' : `data-uid="${uid}"`} tabindex="0">${html}</button>`;

const menuHtml = ({ at, entries }) => `<div class="menu" data-at="${at}">${entries.map(buttonHtml).join('')}</div>`;

// ---- What happened ----

const CARD_IN_LINE = /\(([A-Z]+\d*-\d{3})\)/g;
/** The id of the card that a player played, used or trashed last, for the panel. */
export function lastPlayed(lines, player) {
  const about = new RegExp(`^Player ${player + 1} (?:plays|uses|trashes) .*?${CARD_IN_LINE.source}`);
  return lines.map(line => line.match(about)?.[1]).findLast(Boolean);
}
/** Names of cards can be pointed at. Their numbers only make the line longer. */
export function lineHtml(line, cards, names = namesOf(false)) {
  let html = esc(withNames(line, names));
  for (const [, id] of line.matchAll(CARD_IN_LINE)) if (cards[id]) html = html.replaceAll(`${esc(cards[id].name)} (${id})`, `<span class="named" data-id="${id}">${esc(cards[id].name)}</span>`);
  return html.replace(/ \([A-Z]+\d*-\d{3}\)/g, '');
}
const backButton = ({ to }) => (to === undefined ? '' : `<button data-do="backTo" data-to="${to}" title="Go back to before this" aria-label="Go back to before this">↶</button>`);
const backWords = ({ back, isShuffled }) => `Taken back: ${plural(back, 'decision')}. ${isShuffled ? 'What nobody knew was shuffled.' : 'All cards are where they were.'}`;

/**
 * @param history see history.js
 * @param cards what is printed on the cards
 * @param seen how many lines there were when the player decided something last; those after it are marked
 * @param names what the players are called
 */
export function logHtml(history, cards, seen, names = namesOf(false)) {
  let count = 0; // of the lines that were not taken back
  const stepHtml = step => {
    if (step.back) return `<p>${backWords(step)}</p>`;
    return step.lines.map((line, i) => {
      const isFresh = !step.isUndone && count++ >= seen;
      const button = i ? '' : backButton(step);
      return /^Turn \d+: /.test(line) ? `<h3>${button}${esc(withNames(line, names))}</h3>` : `<p class="${isFresh ? 'fresh' : ''}">${button}${lineHtml(line, cards, names)}</p>`;
    }).join('');
  };
  // What was taken back is one thing to open, with the last time somebody went back as its heading.
  const isGone = step => Boolean(step.isUndone || step.back);
  let html = '';
  for (let from = 0, to; from < history.length; from = to) {
    to = from + 1;
    while (isGone(history[from]) && to < history.length && isGone(history[to])) to++;
    const steps = history.slice(from, to);
    html += isGone(steps[0]) ? `<details data-from="${from}"><summary>${backWords(steps.at(-1))}</summary>${steps.slice(0, -1).map(stepHtml).join('')}</details>` : stepHtml(steps[0]);
  }
  return html;
}

/** An arrow from the attacker to its target, over the cards. All in pixels, from the corner of the table. @param unit 1/720 of the height of the screen */
export function arrowHtml({ width, height }, from, to, unit, isSideways) {
  const isOn = isSideways ? from.left < to.left : from.top < to.top; // or it goes back: to the left, or up
  /** The middle of the side of a card that looks at the other one. */
  const sideOf = ({ left, top, width: wide, height: high }, isEnd) => (isSideways ? [isEnd ? left + wide : left, top + high / 2] : [left + wide / 2, isEnd ? top + high : top]);
  const [[x1, y1], [x2, y2]] = [sideOf(from, isOn), sideOf(to, !isOn)];
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const back = (length, aside) => `${x2 - Math.cos(angle) * length - Math.sin(angle) * aside} ${y2 - Math.sin(angle) * length + Math.cos(angle) * aside}`;
  return `<svg class="arrow" width="${width}" height="${height}"><path d="M ${x1} ${y1} L ${back(20 * unit, 0)}" stroke-width="${9 * unit}"/>
    <polygon points="${x2} ${y2} ${back(26 * unit, 15 * unit)} ${back(26 * unit, -15 * unit)}"/></svg>`;
}
