// What a mouse or a finger does while it is down: going over several DON!! cards picks them, and a finger that stays on a card only reads it,
// as it can't point at a card without clicking it. Nothing is drawn again before it is let go, or a touch screen loses track of it.

import { donsAfter } from './ask.js';

const LONG = 400; // in milliseconds: from then on a finger reads
const FAR = 10; // in pixels: a finger that goes so far wants something else

/** The place in the row of the DON!! card that is at `x`. They lie over each other, so each one goes up to where the next one starts. @param lefts where each starts */
export const donAt = (lefts, x) => Math.max(0, lefts.findLastIndex(left => left <= x));

/**
 * @param dons gives the DON!! cards that can be given now as { elements, picked }, or nothing. `picked` are their places in the row
 * @param pick is told which are picked, when the mouse is let go
 * @param canRead whether there is something to read at an event
 * @param read shows it
 * @returns whether a click only ends what was done here, for the listener to clicks
 */
export function listenToHolding({ dons, pick, canRead, read }) {
  let glide = null; // { from, elements, before, picked }
  let reading = null; // { timer, x, y } of a finger that may stay where it is
  let isOver = false; // the next click is not one
  let isFinger = false;

  const stopReading = () => {
    clearTimeout(reading?.timer);
    reading = null;
  };

  function goOn({ clientX, clientY }) {
    const boxes = glide.elements.map(element => element.getBoundingClientRect());
    const [{ top, height }] = boxes;
    if (clientY < top - height || clientY > top + 2 * height) return; // it has left the row
    glide.picked = donsAfter(glide.before, glide.from, donAt(boxes.map(({ left }) => left), clientX));
    glide.elements.forEach((element, i) => element.classList.toggle('picked', glide.picked.includes(i)));
  }

  document.addEventListener('pointerdown', event => {
    stopReading();
    [isOver, glide, isFinger] = [false, null, event.pointerType === 'touch'];
    if (event.button) return;
    const { elements = [], picked } = dons() ?? {};
    const from = elements.indexOf(event.target.closest?.('.don'));
    if (from >= 0) {
      glide = { from, elements, before: picked, picked };
      goOn(event);
    } else if (isFinger && canRead(event)) {
      const timer = setTimeout(() => {
        isOver = true;
        read(event);
      }, LONG);
      reading = { timer, x: event.clientX, y: event.clientY };
    }
  });
  document.addEventListener('pointermove', event => {
    if (glide) goOn(event);
    else if (reading && Math.hypot(event.clientX - reading.x, event.clientY - reading.y) > FAR) stopReading();
  });
  document.addEventListener('pointerup', () => {
    stopReading();
    if (!glide) return;
    const { picked } = glide;
    [isOver, glide] = [true, null];
    pick(picked);
  });
  document.addEventListener('pointercancel', () => {
    stopReading();
    if (glide) pick(glide.before);
    glide = null;
  });
  document.addEventListener('contextmenu', event => {
    if (isFinger && canRead(event)) event.preventDefault(); // it would come when a finger stays there
  });

  /** A click with the keyboard has no `detail`, and nothing was held for it. */
  return event => Boolean(isOver && event.detail);
}
