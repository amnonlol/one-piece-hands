// What each question of the engine is called on the screen, and the words on its buttons. The questions are listed in engine.md.

import { textHtml } from './cards.js';
import { esc } from './sight.js';

const signed = amount => (amount < 0 ? `−${-amount}` : `+${amount}`);
const oneOr = ({ max }, one, several) => (max === 1 ? one : several);

/** "up to 2 cards" */
const howMany = ({ min, max }) => (min === max ? `${min}` : min ? `${min} to ${max}` : `up to ${max}`);

// ---- What a card is picked for ----

const PLACES = {
  hand: 'in the hand',
  deck: 'in the deck',
  deckTop: 'on top of the deck',
  deckBottom: 'at the bottom of the deck',
  deckTopOrBottom: 'at the top or bottom of the deck',
  lifeTop: 'on top of Life',
  lifeBottom: 'at the bottom of Life',
  lifeTopOrBottom: 'at the top or bottom of Life',
};
const CANNOT = {
  attack: 'attacking',
  activateBlocker: 'using [Blocker]',
  becomeActive: 'becoming active',
  beKoed: "being K.O.'d",
  beRested: 'being rested',
  leave: 'being removed from the field',
};
const CAN = { attackActive: 'attack active Characters too', attackCharacters: 'attack Characters at once' };
/** The end of "Pick 1 card ...", by the step of the effect that asks it. */
const PURPOSES = {
  trash: () => 'to trash',
  ko: () => 'to K.O.',
  rest: () => 'to rest',
  setActive: () => 'to set as active',
  play: ({ active, othersUpTo: most }) => (active ? `to play as active (the other one ${most === undefined ? 'comes rested' : `only comes if it costs ${most} or less, rested`})` : 'to play'),
  reveal: () => 'to reveal',
  turnLife: ({ to }) => `to turn ${to === 'faceUp' ? 'face-up' : 'face-down'}`,
  move: ({ to }) => (PLACES[to] ? `to put ${PLACES[to]}` : 'to return to the hand or the deck'),
  activate: ({ timing }) => `to use its [${timing}] effect`,
  activateEvent: () => 'to use its [Main] effect',
  changeTarget: () => 'to be attacked instead',
  giveDon: () => 'to get DON!!',
  addPower: ({ amount }) => `to get ${signed(amount)} power`,
  addCost: ({ amount }) => `to get ${signed(amount)} cost`,
  setPower: ({ to }) => `to have its power set to ${to}`,
  setCost: ({ to }) => `to have its cost set to ${to}`,
  setBasePower: ({ to }) => (to === undefined ? 'to get another base power' : `to get a base power of ${to}`),
  swapBasePower: () => 'to swap their base power',
  gainKeyword: ({ keyword }) => (keyword ? `to gain [${keyword}]` : 'to gain a keyword'),
  gainAttribute: ({ attribute }) => `to gain the <${attribute}> attribute`,
  negate: () => 'to have its effects negated',
  can: ({ action }) => `to let it ${CAN[action]}`,
  cannot: ({ action }) => `to keep from ${CANNOT[action]}`,
};
const purposeOf = doing => PURPOSES[doing?.do]?.(doing) ?? '';

/** The button for the picked cards: "Trash Nami". */
const DOES = {
  trash: names => `Trash ${names}`,
  ko: names => `K.O. ${names}`,
  rest: names => `Rest ${names}`,
  play: names => `Play ${names}`,
  reveal: names => `Reveal ${names}`,
};

/** What the order of the picks means. */
export const orderHint = ({ doing }) =>
  doing?.others === undefined ? 'Your first pick ends up on top, the last one lowest.' : `Your first pick gets ${signed(doing.amount)} power, the second ${signed(doing.others)}.`;

function pickTitle({ prompt }) {
  const { min, max, options, ordered, picked, doing, banned } = prompt;
  if (!max && banned && doing?.do === 'play') return 'You are not allowed to play a card with this effect now';
  if (!max) return `There is no ${picked?.length ? 'other ' : ''}card ${purposeOf(doing)}`.trim();
  if (ordered && min === options.length) return `Put these ${min} cards in order`;
  const isDon = options.every(option => option.don);
  const what = isDon ? 'DON!!' : oneOr(prompt, 'card', 'cards');
  const purpose = isDon && doing?.do === 'giveDon' ? 'to give' : purposeOf(doing);
  const pick = ['Pick', howMany(prompt), picked?.length && 'more', what].filter(Boolean).join(' ');
  if (doing?.others !== undefined && max > 1) return `${pick}: one gets ${signed(doing.amount)} power, the other ${signed(doing.others)}`;
  return `${pick} ${purpose}`.trim() + (ordered && doing?.others === undefined ? ', in order' : '');
}

// ---- Numbers ----

const AMOUNTS = {
  look: () => 'How many cards do you look at?',
  draw: () => 'Do you draw a card?',
  addDon: ({ state }) => `How many DON!! cards do you add${state === 'rested' ? ', rested' : ''}?`,
  activateDon: () => 'How many DON!! cards become active?',
  restDon: ({ whose }) => `How many of ${whose === 'opponent' ? "your opponent's" : 'your'} DON!! cards do you rest?`,
  reveal: () => 'Do you reveal your top Life card?', // no card says "up to" about the deck
  // "Up to 1 card from the top of ..." is only trashed or added to a hand if it is the opponent's Life.
  trash: () => "How many of your opponent's Life cards do you trash?",
  move: ({ to }) => (to === 'hand' ? "How many Life cards go to your opponent's hand?" : `How many cards do you put ${PLACES[to]}?`),
};
function amountTitle(sight) {
  const { card, doing } = sight.prompt;
  return card !== undefined ? `How many DON!! cards for ${sight.name(card)}?` : (AMOUNTS[doing?.do]?.(doing) ?? 'How many?');
}

// ---- Battles ----

/** Who fights whom. `lead` is how far the attacker is ahead: at 0 the attack still succeeds. */
export function fightOf({ view, card, name }) {
  const { attacker, target } = (!view.result && view.battle) || {};
  const [from, to] = [attacker, target].map(card);
  return from && to && { names: [name(attacker), name(target)], powers: [from.power, to.power], lead: from.power - to.power };
}

function counterHint(sight) {
  const fight = fightOf(sight);
  if (!fight) return 'One of the two cards has left, so nothing comes of this attack.';
  const { lead } = fight;
  if (!sight.prompt.options.length) return `The attack ${lead < 0 ? 'fails' : 'succeeds'} as it is now.`;
  return lead < 0 ? `The attack already fails by ${-lead}.` : `You need +${Math.floor(lead / 1000) * 1000 + 1000} or more to stop it.`;
}

function mainHint({ prompt: { options }, screen }) {
  const can = (...what) => options.some(option => what.includes(option.do));
  // Neither screen says that there is nothing on the other one: on the table that would tell something about the hand.
  if (screen === 'hand') {
    const words = can('activate') ? 'Tap a card with a gold edge to play it or to use its effect.' : can('play') ? 'Tap a card with a gold edge to play it.' : 'There is no card that you can play now.';
    return `${words} Everything else is on the table.`;
  }
  if (screen === 'table') {
    return [
      `${can('activate', 'attack') ? 'Click a card with a gold edge to use its effect or to attack.' : 'Nothing on the table can attack or be used now.'} What needs your hand is on your phone.`,
      can('giveDon') && 'To give DON!!, click one or go over several, and then click the card that gets them.',
    ].filter(Boolean).join(' ');
  }
  return [
    can('play', 'activate', 'attack') ? 'Click a card with a gold edge to play it, to use its effect or to attack.' : 'There is nothing left to play or attack with.',
    can('giveDon') && 'To give DON!!, click one or go over several with the button down, and then click the card that gets them.',
  ].filter(Boolean).join(' ');
}

// ---- The questions ----

const HAPPENS = { ko: "would be K.O.'d", leave: 'would leave the field', rest: 'would be rested', takeDamage: 'would take damage' };
const isPossible = ({ prompt }) => prompt.options.length > 1;
const pileOf = to => (/^life/.test(to) ? 'Life' : 'the deck');

/**
 * `kind` is how it is answered, see ask.js: "main", "counter", "pick" (click cards or choices), or else every option is a button, with the
 * `words` for it. `title` and `hint` get the sight of the game (sight.js); without a hint it
 * is the text of the effect. `none` is the button for picking nothing, `go` the one for what is picked, `first` the usual answer.
 */
export const QUESTIONS = {
  order: { title: () => 'Do you want to go first?', words: { goFirst: 'Go first', goSecond: 'Go second' } },
  redraw: { title: () => 'Keep this hand?', hint: () => 'You can take a new hand only once, and have to keep that one.', words: { keep: 'Keep this hand', redraw: 'Take a new hand' }, first: 'keep' },
  main: {
    kind: 'main',
    title: () => 'Your turn',
    hint: mainHint,
  },
  counter: {
    kind: 'counter',
    title: ({ prompt: { options, used } }) => (options.length ? `Use ${used ? 'another' : 'a'} Counter?` : `You have no ${used ? 'other ' : ''}Counter to use`),
    hint: counterHint,
  },
  block: { kind: 'pick', title: () => 'Use a Blocker?', hint: () => 'The attack then goes to the Blocker, which gets rested.', none: 'No Blocker', go: names => `Block with ${names}` },
  makeRoom: {
    kind: 'pick',
    title: ({ name, prompt }) => `No room for ${name(prompt.source)}: trash one of your Characters`,
    hint: () => 'You can have 5 Characters. This is not a K.O.',
    go: names => `Trash ${names}`,
  },
  damage: {
    title: ({ prompt }) => (prompt.text ? 'You take damage from an effect' : 'You take damage'),
    hint: ({ prompt }) => `This is your top Life card. ${prompt.looking[0].faceUp ? 'It was face-up.' : 'It was face-down.'}`,
    words: { toHand: 'Add it to your hand', trigger: 'Use its [Trigger]' },
    first: 'toHand',
  },
  pay: {
    title: sight => (!isPossible(sight) ? "You can't pay for this effect" : sight.prompt.nothing ? 'Pay for this effect? It would do nothing now' : 'Pay for this effect and use it?'),
    words: { pay: 'Pay and use it', decline: "Don't use it" },
    first: 'pay',
  },
  may: {
    title: sight => {
      if (!isPossible(sight)) return "This can't be done now";
      if (sight.prompt.nothing) return 'Do you want to do this? Nothing would come of it now';
      return sight.prompt.sourceOwner === sight.view.player ? 'Do you want to do this?' : 'Your opponent lets you choose. In this text “your opponent” is you. Do you want to do this?';
    },
    words: { yes: 'Yes, do it', no: 'No' },
    first: 'yes',
  },
  instead: {
    kind: 'pick',
    title: ({ name, prompt }) => `${prompt.cards.map(name).join(', ') || 'You'} ${HAPPENS[prompt.event]}. Do something else instead?`,
    hint: ({ prompt }) => (!prompt.options.length ? 'There is nothing that you can do.' : prompt.min ? 'You have to pick one.' : 'Pick one, or let it happen.'),
    none: 'Let it happen',
    go: () => 'Do this instead',
  },
  pickCards: { kind: 'pick', title: pickTitle, none: 'Pick none', go: (names, amount, { doing }) => (amount > 2 ? `Pick these ${amount} cards` : (DOES[doing?.do]?.(names) ?? `Pick ${names}`)) },
  howMany: { kind: 'pick', title: amountTitle, none: 'None', go: names => `Choose ${names}` },
  givenDon: {
    kind: 'pick',
    title: ({ name, prompt }) => `Take ${howMany(prompt)} given DON!!${prompt.card === undefined ? ' back' : ` for ${name(prompt.card)}`}`,
    hint: () => 'Click a marked card once for each DON!! card.',
    none: 'Take none',
    go: (names, amount) => `Take ${amount} DON!!`,
  },
  returnDon: {
    kind: 'pick',
    title: ({ prompt }) => `Return ${howMany(prompt)} DON!! to the DON!! deck`,
    hint: () => 'Click DON!! in your cost area, or a card that has some.',
    none: 'Return none',
    go: (names, amount) => `Return ${amount} DON!!`,
  },
  chooseOne: {
    kind: 'pick',
    title: ({ prompt, view }) => (prompt.sourceOwner === view.player ? 'Choose one' : 'Your opponent lets you choose. In these lines “your opponent” is you, and “you” is your opponent.'),
    go: () => 'Choose this',
  },
  chooseCost: { kind: 'pick', title: () => 'Choose a cost', go: names => `Choose ${names}` },
  firstEffect: { kind: 'pick', title: () => 'Which effect comes first?', hint: () => 'They come at the same moment. You decide the order.', go: () => 'This one first' },
  chooseKeyword: { title: () => 'What does the card gain?', words: {} },
  topOrBottom: {
    title: ({ name, prompt: { cards = [], looking, from, doing } }) => {
      if (from) return `Take the top or the bottom card of ${pileOf(from)}?`;
      const all = [...cards, ...looking.map(({ uid }) => uid)];
      return `${all.length > 1 ? `These ${all.length} cards` : all.map(name)[0] ?? 'This card'}: to the top or to the bottom of ${pileOf(doing?.to)}?`;
    },
    words: { top: 'Top', bottom: 'Bottom' },
  },
  place: { title: ({ name, prompt }) => `Where does ${prompt.cards.length === 1 ? name(prompt.cards[0]) : 'the card'} go?`, words: { hand: "To the owner's hand", deckBottom: 'To the bottom of the deck' } },
  whoseLife: { title: () => 'Whose top Life card do you want to look at?', words: { yours: 'Your Life', opponent: "Opponent's Life" }, none: 'Neither' },
  look: { title: ({ prompt }) => `You look at ${prompt.looking.length === 1 ? 'this card' : 'these cards'}`, words: { done: 'Done' }, first: 'done' },
};

/** What the other player is thinking about. */
const THINKS = {
  order: 'They decide who goes first.',
  redraw: 'They look at their first hand.',
  main: 'It is their Main Phase.',
  block: 'They decide about a Blocker.',
  counter: 'They decide about a Counter.',
  damage: 'They look at their Life card.',
  makeRoom: 'They make room for a Character.',
};
export const waitingHint = question => THINKS[question] ?? 'They decide about an effect.';

/** A warning before a text. */
export const carefulHtml = words => (words ? `<b class="careful">${esc(words)}</b> ` : '');

/** The text of the effect that asks, as a hint. In an effect of the opponent, "you" is the opponent. */
export function effectHint({ view, prompt, name }) {
  if (!prompt.text) return '';
  const isTheirs = prompt.sourceOwner !== view.player;
  const text = prompt.question === 'chooseOne' ? prompt.text.split('\n')[0] : prompt.text;
  return `${carefulHtml(prompt.nothing ?? (!isTheirs && prompt.banned))}${isTheirs ? 'Your opponent’s ' : ''}<b>${esc(name(prompt.source))}:</b> ${textHtml(text)}`;
}
