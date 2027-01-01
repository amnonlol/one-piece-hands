// Turns the question of the engine into what is drawn: marks on the table, a tray with cards or choices, a menu, and buttons. And clicks
// into answers. What is clicked has a key: a card, the DON!! cards of one kind, or a choice in the tray. Several options can have the same
// key, such as one for each DON!! card. As soon as a click leaves nothing else to choose it is the answer, as everything can be taken back.
// Buttons are for what can't be clicked. `pick` is the list of options that is sent.

import { textHtml } from './cards.js';
import { esc, plural } from './sight.js';
import { cardKey, donKey } from './table.js';
import { carefulHtml, effectHint, orderHint, QUESTIONS } from './words.js';

/** Questions about choices that are not cards on the table. */
const IN_TILES = ['chooseOne', 'firstEffect', 'instead', 'howMany', 'chooseCost'];

function keyOf({ prompt, view }, option, i) {
  if (IN_TILES.includes(prompt.question)) return `tile${i}`;
  if (option.don) return donKey(option.don, option.owner);
  if (option.from && option.from !== 'card') return donKey(option.from, view.player);
  return option.card === undefined ? `button${i}` : cardKey(option.card);
}

/** Nothing is clicked yet: { picks: numbers of options, in order; open: the key of the card that was clicked; to: that of the one that gets the Counters; dons: which of the DON!! cards } */
export const NOTHING_CLICKED = { picks: [], open: null, to: null, dons: [] };

/**
 * @param sight see sight.js; somebody at the screen has to decide
 * @param clicked see NOTHING_CLICKED
 * @returns { keys, title, hint, mark, buttons, menu, tray, gives, click }: `keys` has one for each option, but none if they are only buttons. `gives` is the key of the DON!! cards
 * that can be given. `click` tells what a click on a key does: with a `pick` it is the answer, and otherwise it has what is clicked from now on.
 * On a phone, `receivers` are the cards on the table that a Counter can be for, as { key, name, power, isAttacked, isNow }
 */
export function readQuestion(sight, clicked) {
  const { prompt } = sight;
  const words = QUESTIONS[prompt.question];
  const question = {
    keys: prompt.options.map((option, i) => keyOf(sight, option, i)),
    title: words.title(sight),
    hint: words.hint ? esc(words.hint(sight)) : effectHint(sight),
    mark: () => ({}),
    buttons: [],
    menu: null,
    tray: null,
    gives: null,
    click: () => ({}),
  };
  const answer = { ...question, ...{ main: readMain, counter: readCounter, pick: readPicks, buttons: readButtons }[words.kind ?? 'buttons'](sight, clicked, question, words) };
  return { ...answer, mark: withSubject(prompt, answer.mark) };
}

/** Marks the cards that the question is about too, such as Nami in "How many DON!! cards for Nami?". For an "instead" they have a mark of their own. */
function withSubject({ question, card, cards = [] }, mark) {
  const subjects = question === 'instead' ? [] : [...(card === undefined ? [] : [card]), ...cards].map(cardKey);
  return key => (subjects.includes(key) ? { ...mark(key), marks: `${mark(key).marks ?? ''} subject`.trim() } : mark(key));
}

/** The numbers of the options that a click on this key could mean. */
const optionsOf = (keys, key) => [...keys.keys()].filter(i => keys[i] === key);

/** The mark of a card that can be used: a paler one if nothing would come of it now, whatever is done with it. @param possible the numbers of its options */
const markFor = ({ prompt }, possible) => possible.length > 0 && (possible.every(i => prompt.options[i].nothing) ? 'can idle' : 'can');

// ---- Main Phase ----

/** Playing a card, using an effect and attacking takes one click for each card. For DON!! it is first those, and then the card that gets them. */
function readMain(sight, { open, dons }, { keys, title, hint }) {
  const { prompt, view, name } = sight;
  const { options } = prompt;
  const can = (key, ...what) => optionsOf(keys, key).filter(i => what.includes(options[i].do));
  const gives = options.some(option => option.do === 'giveDon') ? donKey('active', view.player) : null;
  const ends = optionsOf(options.map(option => option.do), 'endTurn'); // on a phone there is none
  const end = first => ends.map(i => ({ words: 'End turn', pick: [i], first }));
  const markDon = { tab: true, marks: 'canlittle', which: dons };
  const clickDon = i => ({ open: null, dons: donsAfter(dons, i, i) });

  if (dons.length) {
    return {
      gives,
      title: `Give ${dons.length} DON!!`,
      hint: `Click the card that gets ${dons.length === 1 ? 'it' : 'them'}. Each is +1000 power during your turn.`,
      mark: key => (key === gives ? markDon : can(key, 'giveDon').length ? { tab: true, marks: 'can' } : {}),
      buttons: end(false),
      click: (key, i) => (key === gives ? clickDon(i) : can(key, 'giveDon').length ? { pick: can(key, 'giveDon'), times: dons.length, open: key } : { dons: [] }), // it often attacks next
    };
  }

  const attacks = can(open, 'attack');
  const onTarget = key => attacks.filter(i => cardKey(options[i].target) === key);
  const priced = attacks.map(i => options[i]).filter(option => option.trash);
  const which = priced.length < attacks.length ? ` if you attack ${priced.map(option => name(option.target)).join(' or ')}` : '';
  const price = priced.length ? ` First you trash ${plural(priced[0].trash, 'card')} from your hand${which}.` : '';
  return {
    gives,
    mark(key) {
      if (key === gives) return markDon;
      const doing = [can(key, 'attack').length && 'Attack', can(key, 'activate').length && 'Effect'].filter(Boolean);
      const isTarget = onTarget(key).length > 0;
      const canDo = markFor(sight, can(key, 'attack', 'activate', 'play'));
      return { tab: Boolean(canDo) || isTarget, doing, marks: [canDo, isTarget && 'target', open === key && 'open'].filter(Boolean).join(' ') };
    },
    buttons: end(!open),
    menu: menuFor(sight, open, can(open, 'activate', 'play')),
    tray: trayFor(sight, keys),
    ...(attacks.length && { title: `${name(options[attacks[0]].card)} can attack`, hint: `Click a card with a red edge to attack it.${esc(price)}` }),
    click(key, i) {
      if (key === gives) return clickDon(i);
      if (onTarget(key).length) return { pick: onTarget(key) };
      return can(key, 'attack').length && key !== open ? { open: key } : useOrOpen(sight, can(key, 'activate', 'play'), key, open);
    },
  };
}

/** A card with one thing to do does it at once, unless the player would pay for nothing. With more, a menu opens. */
function useOrOpen({ prompt, name }, possible, key, open) {
  if (possible.length !== 1 || key === open) return { open: possible.length && key !== open ? key : null };
  const { do: what, card, nothing } = prompt.options[possible[0]];
  if (!nothing) return { pick: possible };
  const words = what === 'play' ? 'Play it anyway' : 'Use it anyway';
  return { open: null, sure: { title: `The effect of ${name(card)} would do nothing now`, hint: nothing, yes: { words, pick: possible } } };
}

/**
 * The picked DON!! cards after going from one of them to another: all on the way are picked too. Or none of them is, if the first one was picked already.
 * @param before the places in the row of those that were picked
 */
export function donsAfter(before, from, to) {
  const way = Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => Math.min(from, to) + i);
  return [...before.filter(i => !way.includes(i)), ...(before.includes(from) ? [] : way)];
}

// ---- Counters ----

/** A click on a card in the hand uses it for the card that is attacked. It can be for another one too, but that has to be clicked first. */
function readCounter(sight, { open, to }, { keys }) {
  const { prompt: { options, used }, view, name } = sight;
  const getting = new Set(options.flatMap(option => (option.to === undefined ? [] : cardKey(option.to))));
  const attacked = cardKey(view.battle.target); // it can have left in the meantime
  const [receiver] = [to, attacked, ...getting].filter(key => getting.has(key));
  const receiverOf = uid => ({ key: cardKey(uid), name: name(uid), power: sight.card(uid).power, isAttacked: cardKey(uid) === attacked, isNow: cardKey(uid) === receiver });
  const possible = key => optionsOf(keys, key).filter(i => options[i].to === undefined || cardKey(options[i].to) === receiver);
  return {
    mark: key => ({
      tab: keys.includes(key) || getting.has(key),
      marks: [markFor(sight, optionsOf(keys, key)), getting.has(key) && key !== receiver && 'canlittle', [open, to].includes(key) && 'open'].filter(Boolean).join(' '),
    }),
    buttons: [{ words: used ? 'End counter' : options.length ? 'No Counter' : 'Go on', pick: [], first: !open }],
    menu: menuFor(sight, open, possible(open)),
    receivers: getting.size > 1 ? [...getting].map(key => receiverOf(options.find(option => cardKey(option.to) === key).to)) : [],
    ...(to && { title: `Counters are for ${name(options.find(option => cardKey(option.to) === to).to)} now`, hint: 'Click it again, and they are for the card that is attacked.' }),
    click: key => (getting.has(key) ? { open: null, to: key === to || key === attacked ? null : key } : useOrOpen(sight, possible(key), key, open)),
  };
}

// ---- What a card can do, if that is more than one thing ----

/** @param possible the numbers of the options */
function menuFor({ prompt, view, card, name }, open, possible) {
  if (!open || !possible.length) return null;
  const ENTRIES = {
    play: ({ pays }) => ({ words: `Play for ${pays} DON!!` }),
    activate: ({ id }, { ability, nothing }) => ({ words: 'Use effect', small: carefulHtml(nothing && `This would do nothing now. ${nothing}`) + textHtml(view.cards[id].abilities[ability]), long: true }),
    counter: ({ counter }, { to }) => ({ words: `Counter +${counter} for ${name(to)}` }),
  };
  return { at: open, entries: possible.map((i, place) => ({ ...ENTRIES[prompt.options[i].do](card(prompt.options[i].card), prompt.options[i]), pick: [i], first: !place && !prompt.options[i].nothing })) };
}

/**
 * Before going back: whether the same cards come again is for the players to say, if chance had a part in anything since then.
 * @param to the number of the decision, see history.js. @param amount how many decisions are taken back
 */
export const sureToGoBack = ({ to, hadLuck }, amount) => ({
  to,
  title: `Take back the last ${amount === 1 ? 'decision' : `${amount} decisions`}?`,
  hint: hadLuck ? 'Chance had a part in what came after. Put every card back where it was, or shuffle the decks and Life, except for cards that were seen or placed there?' : '',
  yes: hadLuck ? [{ words: 'Put them back', do: 'backSame', first: true }, { words: 'Shuffle', do: 'backShuffled' }] : { words: 'Take back', do: 'backSame', first: true },
});

// ---- Every option is a button ----

const whoSees = ({ looking, doing }) => `${doing?.open || doing?.do === 'reveal' || looking.every(card => card.faceUp) ? 'Both players' : 'Only you'} see ${looking.length === 1 ? 'this card' : 'these cards'}`;

function readButtons({ prompt }, _, __, { words, first, none }) {
  const { options, min, looking, question, nothing } = prompt;
  const isOnly = options.length === 1;
  const usual = nothing ? options.at(-1).do : first; // rather not pay for nothing
  const buttons = options.map((option, i) => ({
    words: isOnly && ['pay', 'may'].includes(question) ? 'Go on' : (words[option.do] ?? option.keyword),
    pick: [i],
    first: isOnly || (usual !== undefined && option.do === usual),
  }));
  if (!min) buttons.push({ words: none, pick: [] });
  return { keys: [], buttons, tray: looking.length ? { title: question === 'damage' ? 'Your Life card' : whoSees(prompt), cards: looking } : null };
}

// ---- Click cards, DON!! cards or tiles, until there are enough ----

function readPicks(sight, { picks }, { keys, hint }, { none, go }) {
  const { prompt, view, place, name } = sight;
  const { options, min, max, ordered } = prompt;
  const picked = key => picks.filter(i => keys[i] === key).length;
  const isOneOfMany = key => optionsOf(keys, key).length > 1;
  const numberFor = key => (isOneOfMany(key) ? `${picked(key)} DON!!` : ordered ? picks.findIndex(i => keys[i] === key) + 1 : '✓');
  const isInDanger = key => prompt.question === 'instead' && prompt.cards.some(uid => cardKey(uid) === key);
  const mark = key => {
    if (!keys.includes(key)) return { marks: isInDanger(key) ? 'target' : '' };
    return { tab: true, marks: picked(key) ? 'can picked' : 'can', count: picked(key), number: picked(key) ? numberFor(key) : '' };
  };

  // If there are cards of both players, the button says whose it is, so that nobody picks one of their own by mistake.
  const sides = new Set(options.map(({ card }) => place(card)?.side));
  const nameFor = ({ card, don, amount, cost }) => {
    if (card === undefined) return don ? `1 ${don} DON!!` : `${amount ?? cost}`;
    return `${sides.size > 1 && place(card)?.side === view.player ? 'your ' : ''}${name(card)}`;
  };
  const goButton = some => ({ words: go(some.map(i => nameFor(options[i])).join(' and '), some.length, prompt), pick: some, first: true });

  const missing = min - picks.length;
  const isAboutOrder = ordered && min === options.length; // all of them are picked, only not when
  const inOrder = some => [...new Set([...some, ...options.keys()])];
  const buttons = [];
  if (picks.length > 1) buttons.push({ words: 'Clear', do: 'clear' });
  if (isAboutOrder) buttons.push({ words: picks.length ? 'The others as shown' : 'Keep this order', pick: inOrder(picks) });
  if (missing > 0 && max > 1) buttons.push({ words: `Pick ${missing}${picks.length ? ' more' : ''}`, off: true });
  if (!min && !picks.length) buttons.push({ words: !options.length ? 'Go on' : prompt.picked?.length ? 'No more' : none, pick: [], first: !options.length || prompt.question === 'block' }); // nobody gives away an effect by pressing Space
  if (picks.length && missing <= 0) buttons.push(goButton(picks));
  if (prompt.question === 'howMany' && !isPrice(prompt)) buttons.push(goButton([options.length - 1])); // as many as possible is nearly always what they want

  const more = [
    ordered && orderHint(prompt),
    prompt.picked?.length && `Picked already: ${prompt.picked.map(name).join(', ')}.`,
  ].filter(Boolean);
  return {
    mark,
    buttons,
    hint: `${more.length ? `<b>${esc(more.join(' '))}</b> ` : ''}${hint}`,
    tray: trayFor(sight, keys, mark),
    click(key) {
      const next = picksAfter(optionsOf(keys, key), picks);
      if (next.length < picks.length) return { picks: next };
      if (isAboutOrder && next.length >= min - 1) return { pick: inOrder(next) }; // the last one has no choice
      return { [next.length === max ? 'pick' : 'picks']: next };
    },
  };
}

/** The picks after a click: one more of what was clicked, or none of it if all of it was picked. @param mine the options that were clicked */
function picksAfter(mine, picks) {
  const another = mine.find(i => !picks.includes(i));
  return another === undefined ? picks.filter(i => !mine.includes(i)) : [...picks, another];
}

/** It costs the player something, so more is not better. */
const isPrice = ({ doing }) => doing?.do === 'restDon' && doing.whose !== 'opponent';

const FROM = { trash: 'From the trash', life: 'From Life', revealed: 'Revealed', field: 'On the table' };
/** What can't be clicked on the table or in the hand. On a phone the table isn't there. */
function trayFor(sight, keys, mark) {
  const { prompt, place, card, view, screen } = sight;
  const isInSight = ({ zone }) => zone === 'hand' || (zone === 'field' && screen !== 'hand');
  const { options, looking, ordered } = prompt;
  if (IN_TILES.includes(prompt.question)) return { tiles: options.map((option, i) => tileFor(sight, option, keys[i], mark(keys[i]))) };
  const elsewhere = [...new Set(options.flatMap(option => place(option.card) ?? []))].filter(each => !isInSight(each));
  if (!looking.length && !elsewhere.length) return null;
  if (!looking.length) return { title: FROM[elsewhere[0].zone] ?? 'Cards', cards: elsewhere.map(each => each.card) };
  // "From your deck or trash": the cards in the trash are options too, but the player doesn't look at them.
  const others = elsewhere.filter(each => !looking.includes(each.card)).map(each => each.card);
  // In a whole deck, what can be picked comes first, and then the others by name.
  const canBePicked = ({ uid }) => keys.includes(cardKey(uid));
  const byName = (a, b) => view.cards[a.id].name.localeCompare(view.cards[b.id].name);
  const cards = ordered || looking.length < 11 ? looking : looking.toSorted((a, b) => canBePicked(b) - canBePicked(a) || byName(a, b));
  return { title: others.length ? `${plural(others.length, 'card')} from the trash first, then the deck` : whoSees(prompt), cards: [...others, ...cards] };
}

/** A choice in words or a number. */
function tileFor({ prompt, view, name, card }, option, key, { marks }) {
  const number = option.amount ?? option.cost;
  const tile = { key, marks, uid: option.card };
  if (number !== undefined) return { ...tile, html: number, isNumber: true };
  if (option.words) return { ...tile, html: textHtml(option.words) };
  const id = option.id ?? card(option.card).id; // of a card that has left, only this is known
  const about = option.that?.length ? `<small>about ${esc(option.that.map(name).join(', '))}</small>` : '';
  const { name: called, abilities, power: printed } = view.cards[id];
  const power = card(option.card)?.power;
  const hasPower = printed !== null && (prompt.question === 'instead' || power); // a Stage has none
  return { ...tile, html: `<b>${esc(called)}${hasPower ? ` (${power ?? 0} power)` : ''}</b>${about}${textHtml(abilities[option.ability])}` };
}
