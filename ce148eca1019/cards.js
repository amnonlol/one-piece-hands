// Draws one card: small for the table and the hand, or big with its whole text.

import { esc, plural } from './sight.js';

/** Long names may break at a dot, a quote or a bracket: Miss.Goldenweek(Marianne). */
const nameHtml = name => esc(name).replace(/(\.|&quot;)(?=\w)/g, '$1<wbr>').replace(/(?=\()/g, '<wbr>');

// A card with two colours has both, next to each other.
const across = ([first, second = first], paint) => `linear-gradient(90deg, ${paint(first)} 50%, ${paint(second)} 50%)`;
const colorStyle = colors => `--paint:${across(colors, color => `var(--${color})`)};--tint:${across(colors, color => `color-mix(in srgb, var(--${color}) 20%, transparent)`)}`;
export const paintOf = colors => across(colors, color => `var(--${color})`);
const colorWords = colors => colors.map(color => `<i class="${color}">${color}</i>`).join('');

// ---- Pictures ----

export let pictureOf = name => `/pictures/${name}`;
/** A phone has them from somewhere else. */
export const setPictures = where => (pictureOf = where);
/** It is there at once when the table is drawn again (`decoding`), and a click that moves a little doesn't drag it away. */
const pictureHtml = (id, { hasPicture }, size = '') => (hasPicture ? `<img class="picture ${size}" src="${pictureOf(id)}" alt="" decoding="sync" draggable="false">` : '');

// ---- Texts ----

const KEYWORDS = ['Blocker', 'Rush', 'Rush: Character', 'Double Attack', 'Banish', 'Unblockable'];
const MOMENTS = ['On Play', 'Activate: Main', 'When Attacking', "On Your Opponent's Attack", 'On Block', 'On K.O.', 'End of Your Turn', 'Main', 'Counter', 'Trigger'];
const OTHER_TAGS = ['Once Per Turn', 'Your Turn', "Opponent's Turn", "End of Your Opponent's Turn"];
const TAGS = new Set([...KEYWORDS, ...MOMENTS, ...OTHER_TAGS]);
export const isTag = words => TAGS.has(words) || /^DON!! x\d+$/.test(words); // other words in square brackets are names of cards

/** The class of a keyword: on the cards these are orange. */
const keyClass = tag => (KEYWORDS.includes(tag) ? 'key' : '');

/** A text as on the card: [tags] as labels, {types} bold, and its own line breaks. */
export const textHtml = text =>
  esc(text)
    .replace(/\[([^\]]+)\]/g, (whole, words) => (isTag(words) ? `<b class="${['tag', keyClass(words), words].filter(Boolean).join(' ')}">${words}</b>` : `<b>${whole}</b>`))
    .replace(/\{([^}]+)\}/g, '<b>$1</b>')
    .replace(/\n/g, '<br>');

const SHORT = { 'Activate: Main': 'Main', 'When Attacking': 'Attacking', "On Your Opponent's Attack": 'Defending', 'End of Your Turn': 'End of turn', 'Rush: Character': 'Rush: Char.' };
/** The labels at the start of the abilities: what kind of card is it? */
export function printedTags({ abilities, counter }) {
  const starts = abilities.map(text => text.match(/^(?:\[[^\]]+\]|[/\s])+/)?.[0] ?? '').join('');
  return [...KEYWORDS, ...MOMENTS].filter(tag => (tag !== 'Counter' || !counter) && starts.includes(`[${tag}]`)); // a Counter with a number has a place of its own
}

const chip = (words, kind = '') => `<i class="chip ${kind}">${words}</i>`;
/** What matters about a card on the field now, and elsewhere what is printed on it. */
function chipsFor(card, record, isInPlay) {
  if (!isInPlay) return printedTags(record).map(tag => chip(SHORT[tag] ?? tag, tag === 'Trigger' ? 'trigger' : keyClass(tag)));
  const more = card.notes.filter(note => !/^(gains|gets|has a base power)/.test(note)); // keywords and numbers can be seen already
  const cannotAttack = more.some(note => /^cannot attack(?! certain)/.test(note));
  return [
    ...(card.negated ? [chip('No effects', 'bad')] : []),
    ...(card.isNew && record.category !== 'Leader' ? [chip('New', 'new')] : []),
    ...card.keywords.map(keyword => chip(keyword, 'key')),
    ...(card.used.length ? [chip('Used', 'used')] : []),
    ...(cannotAttack ? [chip("Can't attack", 'bad')] : []),
    ...(more.length > Number(cannotAttack) + Number(card.negated) ? [chip('Changed')] : []),
  ];
}

// ---- Numbers ----

const hasPower = ({ category }) => category === 'Leader' || category === 'Character';
const compare = (now, printed) => (now > printed ? 'up' : now < printed ? 'down' : '');
function costHtml(card, { category, cost }) {
  if (category === 'Leader') return '';
  const now = card.pays ?? card.cost;
  // In your hand it is what the card costs you: less is good. On the field a change is neither good nor bad.
  const mark = now === cost ? '' : card.rested === undefined ? compare(now, cost) : 'changed';
  return `<i class="cost ${mark}">${now}</i>`;
}
/** Only the number: on a picture it lies where the Counter is printed. */
const counterHtml = ({ counter }) => `<b class="counter">+${counter}</b>`;
const powerHtml = (card, record) => (hasPower(record) ? `<b class="power ${compare(card.power, record.power)}">${card.power}</b>` : `<b class="power word">${record.category}</b>`);

function givenDon({ don }) {
  if (!don) return '';
  const cards = Array.from({ length: Math.min(don, 5) }, (_, i) => `<i style="--i:${i}">DON</i>`).join('');
  return `<span class="given" style="--n:${don}">${cards}<b>${don}</b></span>`;
}

// ---- Cards ----

/**
 * With a picture, what matters now lies over what is printed there: cost, power and name are in the same places. In the hand that is only
 * the cost, the power and the Counter: the picture says the rest, and more words on it only distract.
 * @param record what is printed on the card
 * @param zone where it lies: "field", "hand", "pile" for the top of the trash, and so on
 * @param key what a click on it is called (see ask.js); a card without one can only be read
 * @param isLying it is drawn on its side. Its words stay upright
 * @param mark { marks, number, doing, tab } from the question
 */
export function smallCard(card, record, { zone, key, isLying = card.rested, mark: { marks = '', number, doing = [], tab } = {} }) {
  const { category, colors, name, hasPicture } = record;
  const isBare = hasPicture && zone === 'hand';
  const counter = zone !== 'field' && zone !== 'pile' && card.counter ? counterHtml(card) : '';
  const said = [name, category, card.rested && 'rested', hasPower(record) && `${card.power} power`].filter(Boolean).join(', ');
  const element = zone === 'pile' ? 'span' : 'button';
  const foot = hasPicture ? '' : `<span class="foot">${colorWords(colors)}${card.rested ? '<i class="resting">Rested</i>' : ''}</span>`; // a picture shows both itself
  const attributes = zone === 'pile' ? '' : `data-uid="${card.uid}" data-key="${key ?? ''}" tabindex="${tab ? 0 : -1}" aria-label="${esc(said)}"`;
  return `<span class="spot ${card.rested ? 'rested' : ''} ${isLying ? 'lying' : ''}">${givenDon(card)}
    <${element} class="card ${hasPicture ? 'pictured' : ''} ${marks}" ${attributes} style="${colorStyle(colors)}">
      ${pictureHtml(card.id, record)}<span class="face">
        <span class="top">${costHtml(card, record)}${isBare && !hasPower(record) ? '' : powerHtml(card, record)}</span>
        ${isBare ? '' : `<span class="name">${nameHtml(name)}</span><span class="chips">${chipsFor(card, record, zone === 'field').join('')}</span>`}
        ${counter}${doing.length ? `<span class="doing">${doing.map(words => `<i>${words}</i>`).join('')}</span>` : ''}
      </span>
      ${foot}
    </${element}>${number ? `<b class="number">${number}</b>` : ''}</span>`;
}

/**
 * A card to build a deck from. There can be many of them, so a picture is only loaded when it comes into sight.
 * @param act what a click on it does (see deck-area.js), or nothing if it can only be read
 * @param badge a few words on it, such as how popular it is
 * @param copies how many are in the deck
 */
export function deckCard(record, act = '', { badge = '', copies = 0 } = {}) {
  const { id, name, category, colors, cost, power, counter, hasPicture, isPlayable } = record;
  const said = [name, id, category, cost !== null && `cost ${cost}`, hasPower(record) && `${power} power`, badge, !isPlayable && "can't be played yet"].filter(Boolean).join(', ');
  const picture = hasPicture ? `<img class="picture" src="${pictureOf(id)}" alt="" loading="lazy" decoding="async" draggable="false">` : '';
  return `<span class="spot"><button type="button" class="card ${hasPicture ? 'pictured' : ''} ${isPlayable ? '' : 'notyet'}" data-act="${act}" data-card="${id}" aria-label="${esc(said)}" style="${colorStyle(colors)}">
      ${picture}<span class="face">
        <span class="top">${costHtml(record, record)}${powerHtml(record, record)}</span>
        <span class="name">${nameHtml(name)}</span>
        <span class="chips">${chipsFor(record, record, false).join('')}${isPlayable ? '' : chip('Not yet', 'bad')}</span>
        ${counter ? counterHtml(record) : ''}
      </span>${hasPicture ? '' : `<span class="foot">${colorWords(colors)}</span>`}
    </button>${badge ? `<i class="badge">${esc(badge)}</i>` : ''}<b class="copies" data-of="${id}" ${copies ? '' : 'hidden'}>${copies}</b></span>`;
}

const headLine = (card, record) => `<span class="top">${costHtml(card, record)}<span class="name">${nameHtml(record.name)}</span>${hasPower(record) ? powerHtml(card, record) : ''}</span>`;
function kindLines(card, record) {
  const kind = [record.category, record.attributes.join('/'), card.counter && `<b>Counter +${card.counter}</b>`, record.life && `Life ${record.life}`].filter(Boolean).join(' · ');
  return `<span class="line">${kind}</span><span class="line types">${esc(record.types.join(' / '))} · <span class="id">${card.id}</span></span>`;
}
const bigHead = (card, record) => `${headLine(card, record)}${pictureHtml(card.id, record)}${kindLines(card, record)}`;
const NO_TEXT = '<span>No text.</span>';

/** A card with its whole text, for when only a few cards are shown. */
export function bigCard(card, record, { key, mark: { marks = '', number, tab } = {} }) {
  return `<span class="spot">
    <button class="card big ${marks}" data-uid="${card.uid}" data-key="${key ?? ''}" tabindex="${tab ? 0 : -1}" style="${colorStyle(record.colors)}">
      <span class="face">${bigHead(card, record)}<span class="text">${record.abilities.map(text => `<span>${textHtml(text)}</span>`).join('') || NO_TEXT}</span></span>
      <span class="foot">${colorWords(record.colors)}</span>
    </button>${number ? `<b class="number">${number}</b>` : ''}</span>`;
}

const sentence = words => words[0].toUpperCase() + words.slice(1);
/** Everything about a card that is not printed on it. */
function stateOf(card, record) {
  if (card.rested === undefined) return card.pays !== undefined && card.pays !== record.cost ? [`Costs ${card.pays} DON!! now`] : [];
  return [
    card.rested ? 'Rested' : 'Active',
    card.isNew && record.category !== 'Leader' && 'Played this turn',
    card.don && `${plural(card.don, 'DON!! card')} given`,
    card.power !== record.power && record.power !== null && `Printed power ${record.power}`,
    card.cost !== record.cost && `Printed cost ${record.cost}`,
    ...card.notes.map(sentence),
  ].filter(Boolean);
}

/**
 * The panel next to the table: one card with everything there is to know about it. If it has a picture, that comes first, as large as
 * fits, and the rest is below it: first what the picture doesn't say. Pointing at the picture shows it even larger.
 * @param card only { id } for a card that is not in sight now
 * @param asked the ability that the question is about
 */
export function cardPanel(card, record, asked) {
  if (!record) return '<p class="empty">Point at a card, or go to it with the arrow keys, to read it here.</p>';
  const now = { cost: record.cost, power: record.power, counter: record.counter, ...card };
  const abilities = record.abilities.map(text => {
    if (text === asked) return `<span class="asked">${textHtml(text)}</span>`;
    return card.used?.includes(text) ? `<span class="spent">${textHtml(text)} <b>Used this turn</b></span>` : `<span>${textHtml(text)}</span>`;
  });
  const text = `<span class="text">${abilities.join('') || NO_TEXT}</span>`;
  const words = stateOf(now, record).map(each => `<li>${textHtml(each)}</li>`).join('');
  const state = words && `<ul class="state">${words}</ul>`;
  if (record.hasPicture) {
    return `<div class="card big panel art">${pictureHtml(card.id, record, 'whole')}
      <span class="face">${headLine(now, record)}${state}${text}${kindLines(now, record)}</span>${pictureHtml(card.id, record, 'large')}</div>`;
  }
  return `<div class="card big panel" style="${colorStyle(record.colors)}">
    <span class="face">${bigHead(now, record)}${text}${state}</span><span class="foot">${colorWords(record.colors)}</span></div>`;
}
