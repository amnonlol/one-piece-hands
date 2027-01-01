// The view of the game that the server sends (see engine.md), with what is needed all the time: finding a card, and its name.

const PLAYERS = ['Player 1', 'Player 2'];
/** Two people at one screen, each with their hand on a phone. */
const SEATS = ['Pirate', 'Marine'];
/** @param phones whether the players have their hands on phones */
export const namesOf = phones => (phones ? SEATS : PLAYERS);
/** The log says "Player 1" and "Player 2". */
export const withNames = (text, names) => text.replace(/\bPlayer ([12])\b/g, (_, number) => names[number - 1]);

/**
 * @param people the players that sit at the screen: one of them, or both
 * @param seats what each player is called besides their name, if a match is watched again
 * @param phones the players have their hands on phones
 * @param screen which of these screens it is then: "table", or "hand" for a phone
 * @param layout how the table lies then: "turning", or "sideways" with the players next to each other
 * @param pictures the names of all pictures that there are, a Set
 */
export function sightOf({ view: { cards: records, ...rest }, people, seats, phones = false, screen, layout }, pictures = new Set()) {
  const view = { ...rest, cards: Object.fromEntries(Object.entries(records).map(([id, record]) => [id, { ...record, hasPicture: pictures.has(id) }])) };
  const places = new Map();
  const put = (cards, side, zone) => cards.filter(Boolean).forEach(card => places.set(card.uid, { card, side, zone }));
  view.players.forEach(({ leader, characters, stage, hand, life, trash }, side) => {
    put([leader, ...characters, stage], side, 'field');
    Object.entries({ hand, life, trash }).forEach(([zone, cards]) => put(cards, side, zone));
  });
  for (const card of [...view.revealed, ...(view.prompt?.looking ?? [])]) put([card], card.owner, view.revealed.includes(card) ? 'revealed' : 'looking');

  const { prompt, cards, player, active } = view;
  const solo = people.length === 2;
  const isSideways = screen === 'table' && layout === 'sideways';
  const card = uid => places.get(uid)?.card;
  const record = uid => cards[card(uid)?.id ?? (uid === prompt?.source ? prompt?.sourceId : undefined)]; // a card that left to pay its own cost is only in the question
  return {
    view,
    prompt: prompt?.options && prompt, // only if somebody at the screen has to decide
    /** Both players are at this screen: then the table turns to the player whose turn it is. If one person plays both, the hand is that of the one who decides. */
    solo,
    seats,
    phones,
    screen,
    names: namesOf(phones),
    isSideways,
    /** The player at the bottom, or on the left if the table lies sideways: it doesn't turn then. */
    bottom: isSideways ? 0 : solo ? (active ?? player) : player,
    place: uid => places.get(uid),
    card,
    record,
    name: uid => record(uid)?.name ?? 'this card',
  };
}

export const plural = (amount, word) => `${amount} ${word}${amount === 1 ? '' : 's'}`;

/** For names and texts that go into the page. */
export const esc = text => String(text).replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);
