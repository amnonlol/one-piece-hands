// What this browser remembers from one game to the next. If that is not allowed, it is kept until the page is closed.

const kept = new Map();

export function remember(name, value) {
  kept.set(name, value);
  try {
    localStorage.setItem(`one-piece-${name}`, JSON.stringify(value));
  } catch {
    // site data is blocked
  }
}

export function recall(name) {
  try {
    return JSON.parse(localStorage.getItem(`one-piece-${name}`));
  } catch {
    return kept.get(name) ?? null;
  }
}
