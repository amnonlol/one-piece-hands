// The page on a phone: the hand of one player, while the table is on the big screen. It gets everything over the line in link.js, and asks
// nothing from the server it came from (GitHub Pages) once it is loaded. The code that was scanned has the key, and whose hand it is.

import { NOTHING_CLICKED, readQuestion } from './ask.js';
import { cardPanel, setPictures } from './cards.js';
import { listenToHolding } from './hold.js';
import { callComputer, isKey } from './link.js';
import { recall, remember } from './memory.js';
import { cardWidth, groupsOf, phoneHtml, RATIO } from './phone-html.js';
import { namesOf, sightOf } from './sight.js';

const BUILD = import.meta.url.split('/').at(-2); // the published page has its files in a folder with this name, see publish-phone-page.js
const TOO_SOON = 300; // a tap so soon after a new question was meant for the one before it
const ANSWERED = 3000; // if the simulator says nothing for so long, the player can try again
const AT_ONCE = 2; // pictures that are on their way
const [GAP, LEAST, MOST_REM] = [10, 84, 16]; // in pixels: between two cards, the smallest card, and the largest rem

const $ = selector => document.querySelector(selector);
const [page, reading] = ['#hand', '#reading'].map($);

/** The key is in the address after the code was scanned, and kept for the next time. */
function readKey() {
  const [name, key] = location.hash.slice(1).split('.');
  const seat = namesOf(true).findIndex(each => each.toLowerCase() === name);
  if (seat >= 0 && isKey(key)) {
    remember('hand', { seat, key });
    return { seat, key };
  }
  const kept = recall('hand');
  return isKey(kept?.key) ? { seat: kept.seat === 1 ? 1 : 0, key: kept.key } : { seat: 0, key: null };
}

const { seat, key } = readKey();
let state = 'calling'; // of the line
let line = null;
let game = null; // { id, at, view }
let drawn = null; // the game as it is on the page: what is tapped is about that
let sight = null; // see sight.js
let question = null; // see ask.js
let ui = { ...NOTHING_CLICKED }; // what is tapped (see ask.js) and open: { sure, aside, read: what card is read, isSent }
let askedAt = 0;
let isDown = false; // a finger is on the screen: nothing is drawn, or the tap would be lost
let isStale = false; // something has to be drawn

// ---- Pictures ----

const pictures = new Map(); // the addresses of those that have come, by the card. They are only kept as long as the page is open
const wanted = new Set();
const coming = new Set();
setPictures(id => pictures.get(id));

function askForPictures() {
  const next = [...wanted].find(id => !coming.has(id));
  if (state !== 'open' || !next || coming.size >= AT_ONCE) return;
  coming.add(next);
  line.send({ picture: next });
  askForPictures();
}
function takePicture(id, file) {
  wanted.delete(id);
  coming.delete(id);
  if (file) {
    pictures.set(id, URL.createObjectURL(file));
    if (game) look();
    draw();
  }
  askForPictures();
}

// ---- What the simulator says ----

const look = () => (sight = sightOf({ view: game.view, people: [seat], phones: true, screen: 'hand' }, new Set(pictures.keys())));
const isAsked = () => Boolean(sight?.prompt);

function take(message, file) {
  if (message.picture) return takePicture(message.picture, file);
  if (message.player !== seat) return; // the code of one player with the name of the other: nobody makes that by scanning
  const [before, wasAsked] = [game, isAsked() && sight.prompt.question];
  game = message.game;
  if (!game) {
    sight = null;
    wanted.clear(); // without a game nobody answers that
    coming.clear();
  } else {
    look();
    const { hand } = sight.view.players[seat];
    const inHand = new Set(hand.map(({ id }) => id));
    for (const id of message.pictures.toSorted((a, b) => inHand.has(b) - inHand.has(a))) if (!pictures.has(id)) wanted.add(id);
    askForPictures();
  }
  if (!game || before?.id !== game.id || before.at !== game.at) {
    const isNew = Boolean(sight?.view.result) || (isAsked() && sight.prompt.question !== wasAsked); // in the Main Phase it is asked again after every move, and the player knows that
    if (isNew) navigator.vibrate?.(60);
    ui = { ...NOTHING_CLICKED, read: !isNew && sight?.card(ui.read?.uid) ? ui.read : null };
    askedAt = performance.now();
  }
  ui.isSent = false;
  draw();
}

function changed(next) {
  state = next;
  if (state === 'open') {
    coming.clear();
    line.send({ hello: { build: BUILD } });
    askForPictures();
    stayAwake();
  }
  ui.isSent = false;
  draw();
}

/** The hand has to be in sight for a whole game. */
let awake = null;
async function stayAwake() {
  if (document.visibilityState !== 'visible' || (awake && !awake.released)) return;
  awake = await navigator.wakeLock?.request('screen').catch(() => null);
}
document.addEventListener('visibilitychange', stayAwake);

// ---- Drawing ----

function draw() {
  isStale = isDown;
  if (isDown) return;
  drawn = game;
  question = sight?.prompt && state === 'open' ? readQuestion(sight, ui) : null;
  const { scrollTop = 0 } = $('.cards') ?? {};
  page.innerHTML = phoneHtml({ seat, sight, question, ui, state, hasKey: Boolean(key) });
  page.classList.toggle('waiting', Boolean(ui.isSent) || state !== 'open');
  drawReading();
  $('.cards').scrollTop = scrollTop;
}

/** The card that is read lies over the page, which stays as it is: a finger may still be on it. */
function drawReading() {
  const { read } = ui;
  reading.hidden = !read;
  if (read) reading.innerHTML = `${cardPanel(sight.card(read.uid), sight.view.cards[read.id], sight.prompt?.text)}<p>Tap to go back</p>`;
  fit();
}

/** All cards in sight at once, as large as possible. What lies on them grows with them (see base.css), but only until it can be read well. */
function fit() {
  const { style } = document.documentElement;
  if (ui.read) return void (style.fontSize = `${MOST_REM}px`);
  const room = $('.cards');
  const groups = sight ? groupsOf(sight, question, ui).map(({ cards }) => cards.length) : [];
  const { paddingLeft, paddingTop } = getComputedStyle(room);
  const others = [...document.querySelectorAll('.cards h2, .cards .tiles')].reduce((sum, { offsetHeight }) => sum + offsetHeight + GAP, 0);
  const width = room.clientWidth - 1 - 2 * parseFloat(paddingLeft); // it can be rounded up
  const height = room.clientHeight - 2 * parseFloat(paddingTop) - others - GAP * Math.max(0, groups.length - 1);
  const wide = cardWidth(groups, { width, height }, GAP, LEAST);
  style.setProperty('--w', `${wide}px`);
  style.setProperty('--h', `${wide * RATIO}px`);
  style.fontSize = `${Math.min(MOST_REM, wide / 8.4)}px`;
}
addEventListener('resize', draw);

// ---- Taps ----

const DO = {
  aside: () => change({ aside: !ui.aside }),
  notSure: () => change({ sure: null }),
  clear: () => change({ picks: [] }),
  reload: () => location.reload(),
};
function change(parts) {
  Object.assign(ui, parts);
  draw();
}

function answer(picks) {
  if (ui.isSent || state !== 'open' || !isAsked() || !drawn) return;
  const { id, at } = drawn; // if there is something newer by now, the simulator sends that again instead
  line.send({ game: id, at, picks });
  change({ isSent: true });
  setTimeout(() => game?.id === id && game.at === at && ui.isSent && change({ isSent: false }), ANSWERED);
}

/** Taps on a card that can't be used now show it large, and so does a finger that stays on any card. */
function readCard({ uid }) {
  const { id } = sight?.card(Number(uid)) ?? {};
  if (!id) return;
  ui.read = { uid: Number(uid), id };
  drawReading();
}

function tap(target) {
  if (ui.read) {
    ui.read = null;
    return drawReading();
  }
  const { dataset } = target.closest?.('button') ?? {};
  if (!dataset || performance.now() - askedAt < TOO_SOON) return;
  if (dataset.do) return DO[dataset.do]();
  if (dataset.pick !== undefined) return answer(dataset.pick ? dataset.pick.split(',').map(Number) : []);
  if (!question?.keys.includes(dataset.key) && !question?.receivers?.some(each => each.key === dataset.key)) return readCard(dataset);
  if (ui.isSent) return;
  const { pick, ...clicked } = question.click(dataset.key);
  if (pick) answer(pick);
  else if (drawn.id === game?.id && drawn.at === game.at) change({ sure: null, ...clicked }); // or it would be about what was asked before
}

const letGo = () => {
  isDown = false;
  setTimeout(() => isStale && draw(), 50); // after the tap that comes from it
};
document.addEventListener('pointerdown', () => (isDown = true));
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, letGo);

const cardAt = ({ target }) => target.closest?.('#hand [data-uid]');
const isEndOfHolding = listenToHolding({
  dons: () => null,
  pick() {},
  canRead: event => Boolean(cardAt(event)),
  read: event => readCard(cardAt(event).dataset),
});
document.addEventListener('click', event => {
  if (!isEndOfHolding(event)) tap(event.target);
});
document.addEventListener('touchstart', () => {}, { passive: true }); // without it, an iPhone doesn't show that a button is pressed

// ---- Start ----

addEventListener('hashchange', () => location.reload()); // another code was scanned
draw();
if (key) line = await callComputer(key, { changed, hear: take });
