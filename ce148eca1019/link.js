// The line between the simulator and a phone. Both have the same secret key: it is in the code that the phone has scanned. With it they find
// each other through a public message board on the internet, which only sees random names and encrypted text. From then on they talk to each
// other directly (WebRTC, always encrypted), usually without leaving the Wi-Fi. No card ever goes over the message board.

/**
 * Public servers with the program ntfy. Everything goes to all of them, so one is enough. They are named in phone.html too. The best known one,
 * ntfy.sh, refuses such messages.
 */
export const BOARDS = ['ntfy.envs.net', 'ntfy.adminforge.de', 'ntfy.hostux.net'];
/** They tell each side what its address looks like from outside. That is only needed if the phone can't reach the computer within the Wi-Fi. */
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };

// In milliseconds
const GATHERING = 1500; // for the addresses of this device; the first ones come at once
const ANSWERING = 6000;
const CONNECTING = 12_000;
const PAUSES = [2000, 4000, 8000, 15_000, 30_000, 60_000]; // between two calls. The simulator says when it is there, so there is no hurry
const REOPENING = [1000, 3000, 10_000, 30_000];

const sleep = time => new Promise(done => setTimeout(done, time));
const within = (time, work) => Promise.race([work, sleep(time)]);
/** A promise, and what fulfils it. */
function later() {
  let done;
  return { promise: new Promise(resolve => (done = resolve)), done };
}

// ---- The key ----

const encoder = new TextEncoder();
const decoder = new TextDecoder();
/** In letters that can be in an address. */
const toText = bytes => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const toBytes = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), sign => sign.charCodeAt(0));
const randomBytes = amount => crypto.getRandomValues(new Uint8Array(amount));

export const newKey = () => toText(randomBytes(16));
export const isKey = text => /^[\w-]{22}$/.test(text ?? '');

/** What both sides make of the key: where they leave messages for each other, and what these are encrypted with. */
export async function secretsOf(key) {
  const base = await crypto.subtle.importKey('raw', toBytes(key), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const from = purpose => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: encoder.encode(`one-piece-hands ${purpose}`) });
  const nameFor = async purpose => `h${toText(new Uint8Array(await crypto.subtle.deriveBits(from(purpose), base, 160))).replaceAll('-', '0').replaceAll('_', '1')}`;
  const [toComputer, toPhone] = await Promise.all(['to the computer', 'to the phone'].map(nameFor));
  const lock = await crypto.subtle.deriveKey(from('lock'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { toComputer, toPhone, lock };
}

export async function seal(lock, message) {
  const iv = randomBytes(12);
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, lock, encoder.encode(JSON.stringify(message)));
  return toText(new Uint8Array([...iv, ...new Uint8Array(sealed)]));
}
/** @returns the message, or null if it was not sealed with this key */
export async function unseal(lock, text) {
  try {
    const bytes = toBytes(text);
    return JSON.parse(decoder.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, lock, bytes.slice(12))));
  } catch {
    return null;
  }
}

// ---- The message board ----

/**
 * Hears what is left under a name, for as long as it is not closed.
 * @param hear is told each text; the same one can come from several boards
 * @returns { isReady: a promise that one of the boards listens, close }
 */
function listen(name, hear) {
  let isOver = false;
  const sockets = new Set();
  const { promise: isReady, done: listens } = later();
  function open(board, tries = 0) {
    if (isOver) return;
    const socket = new WebSocket(`wss://${board}/${name}/ws`);
    sockets.add(socket);
    socket.onopen = () => {
      tries = 0;
      listens();
    };
    socket.onmessage = ({ data }) => {
      const { event, message } = JSON.parse(data);
      if (event === 'message') hear(message);
    };
    socket.onclose = () => {
      sockets.delete(socket);
      setTimeout(open, REOPENING[Math.min(tries, REOPENING.length - 1)], board, tries + 1);
    };
  }
  for (const board of BOARDS) open(board);
  return {
    isReady,
    close() {
      isOver = true;
      for (const socket of sockets) socket.close();
    },
  };
}

/** The boards don't keep it: only who listens now gets it. @returns whether one of them took it */
async function leave(name, text) {
  const tries = BOARDS.map(async board => {
    const { ok } = await fetch(`https://${board}/${name}?cache=no&firebase=no`, { method: 'POST', body: text, signal: AbortSignal.timeout(ANSWERING) });
    if (!ok) throw new Error(board);
  });
  return Promise.any(tries).then(() => true, () => false);
}

// ---- Addresses ----

const isAddress = line => line.startsWith('a=candidate:');
/** Browsers hide the address of their device in the Wi-Fi behind a made-up name, and not every phone can look that up. The simulator knows the real ones. */
export function withAddresses(sdp, addresses) {
  return sdp.split('\r\n').flatMap(line => {
    const parts = line.split(' ');
    if (!isAddress(line) || !parts[4].endsWith('.local')) return [line];
    return [line, ...addresses.map((address, i) => [`${parts[0]}${i + 1}`, ...parts.slice(1, 4), address, ...parts.slice(5)].join(' '))];
  }).join('\r\n');
}

const MOST = 2800; // in bytes: a board takes texts of up to 4096 letters
/** Without the ways that hardly ever work, so that it fits on the board. */
export function shortened(sdp) {
  const lines = sdp.split('\r\n').filter(line => !isAddress(line) || !/ tcp /i.test(line));
  while (encoder.encode(lines.join('\r\n')).length > MOST && lines.some(isAddress)) lines.splice(lines.findLastIndex(isAddress), 1);
  return lines.join('\r\n');
}

async function describe(peer, description) {
  await peer.setLocalDescription(description);
  if (peer.iceGatheringState !== 'complete') await within(GATHERING, new Promise(done => peer.addEventListener('icegatheringstatechange', () => peer.iceGatheringState === 'complete' && done())));
  return peer.localDescription.sdp;
}

// ---- What is said on the line ----

const PART = 16_000; // in bytes: every browser can send so much at once

/**
 * Sends and receives messages of any length over a data channel. A message is JSON, and can have a file with it.
 * @param hear gets (message, file)
 */
export function lineOver(channel, hear) {
  channel.binaryType = 'arraybuffer';
  let coming = null; // { message, isFile, missing, parts }
  channel.onmessage = ({ data }) => {
    if (typeof data === 'string') coming = { ...JSON.parse(data), parts: [] };
    else {
      coming.parts.push(new Uint8Array(data));
      coming.missing -= data.byteLength;
    }
    if (coming.missing > 0) return;
    const { message, isFile, parts } = coming;
    coming = null;
    if (isFile) hear(message, new Blob(parts));
    else hear(parts.length ? JSON.parse(decoder.decode(joined(parts))) : message);
  };
  return {
    /** @param file an ArrayBuffer. If the line is gone nothing happens: the other side gets everything anew when it is back */
    send(message, file) {
      if (channel.readyState !== 'open') return;
      const bytes = file ? new Uint8Array(file) : encoder.encode(JSON.stringify(message));
      const isShort = !file && bytes.length < PART;
      channel.send(JSON.stringify({ ...((isShort || file) && { message }), ...(file && { isFile: true }), missing: isShort ? 0 : bytes.length }));
      if (!isShort) for (let from = 0; from < bytes.length; from += PART) channel.send(bytes.subarray(from, from + PART));
    },
  };
}
function joined(parts) {
  const all = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

// ---- The simulator's end ----

/**
 * Waits for the phone with this key, and takes its call as often as it comes. A new call takes the place of the one before, for example from another phone.
 * @param addresses of this computer in the Wi-Fi
 * @param changed is told when the phone comes or goes
 * @param hear gets (message, send) of the phone
 * @returns { isThere, send }
 */
export function waitForPhone(key, { addresses, changed, hear }) {
  let now = null; // { peer, line }
  const taken = new Set(); // the calls that were answered: each one comes from every board
  const end = { send: (message, file) => now?.line.send(message, file), get isThere() { return now?.peer.connectionState === 'connected'; } };

  async function answer({ call, offer }, { lock, toPhone }) {
    if (!offer || taken.has(call)) return;
    taken.add(call);
    const peer = new RTCPeerConnection(ICE);
    let isOpen = false;
    peer.ondatachannel = ({ channel }) => {
      const line = lineOver(channel, message => now?.peer === peer && hear(message, end.send));
      const open = () => {
        isOpen = true;
        now?.line.send({ isElsewhere: true });
        const before = now?.peer;
        setTimeout(() => before?.close(), 1000); // or it would not get that message any more
        now = { peer, line };
        changed();
      };
      if (channel.readyState === 'open') open();
      else channel.onopen = open;
      channel.onclose = () => {
        peer.close();
        if (now?.peer !== peer) return;
        now = null;
        changed();
      };
    };
    peer.onconnectionstatechange = () => {
      const isGone = peer.connectionState === 'failed';
      if (isGone) peer.close();
      if (now?.peer !== peer) return;
      if (isGone) now = null;
      changed();
    };
    setTimeout(() => isOpen || peer.close(), ANSWERING + CONNECTING);
    await peer.setRemoteDescription({ type: 'offer', sdp: offer });
    const sdp = await describe(peer, await peer.createAnswer());
    await leave(toPhone, await seal(lock, { call, answer: shortened(withAddresses(sdp, addresses)) }));
  }

  secretsOf(key).then(async secrets => {
    const { lock, toComputer, toPhone } = secrets;
    const board = listen(toComputer, async text => {
      const message = await unseal(lock, text);
      if (message) answer(message, secrets).catch(error => console.warn(`A phone could not be answered: ${error.message}`));
    });
    addEventListener('pagehide', () => now?.peer.close());
    await board.isReady;
    await leave(toPhone, await seal(lock, { isHere: true })); // a phone that waits calls at once
  });
  return end;
}

// ---- The phone's end ----

/**
 * Calls the simulator, and again whenever the line is lost.
 * @param changed is told how it goes: "calling", "absent" (nobody answers), "offline" (no internet), "unreachable" (it answers, but there
 * is no way to it), "open", "lost", or "elsewhere" if another phone has taken this hand
 * @param hear gets (message, file)
 * @returns { send }
 */
export async function callComputer(key, { changed, hear }) {
  const { lock, toComputer, toPhone } = await secretsOf(key);
  let now = null; // { peer, channel, line } once it is open
  let isOver = false;
  let isCalling = false;
  let tries = 0;
  let timer = null;
  let answered = () => {};
  let isJustHere = false; // the simulator has come while this phone was calling: it didn't hear that call
  let heardAt = 0;

  // No two messages are sealed alike. So one that comes again is a copy: from another board, or from somebody who has kept it.
  const known = new Set();
  async function hearBoard(text) {
    const message = await unseal(lock, text);
    if (!message) return;
    const seal = String(toBytes(text).slice(0, 12)); // the text itself can be written in more than one way
    if (known.has(seal)) return;
    known.add(seal);
    if (message.isHere) {
      isJustHere = isCalling;
      callNow();
    }
    answered(message);
  }
  let board = listen(toPhone, hearBoard);
  let older = null;
  /** After a sleep, a phone can go on believing that it still hears the boards. Until the new ones listen it keeps the old ones, or it could miss that the simulator is there. */
  function listenAnew() {
    if (isOver) return;
    older?.close();
    const before = (older = board);
    board = listen(toPhone, hearBoard);
    board.isReady.then(before.close);
  }

  function callNow() {
    if (isOver || isCalling || now || document.visibilityState === 'hidden') return; // a forgotten tab must not take the hand from the one in use
    clearTimeout(timer);
    isCalling = true;
    call().catch(() => 'unreachable').then(state => {
      isCalling = false;
      if (isOver) return;
      changed(state);
      if (state !== 'open' && !isJustHere) listenAnew();
      if (state !== 'open') timer = setTimeout(callNow, isJustHere ? 0 : PAUSES[Math.min(tries++, PAUSES.length - 1)]);
      isJustHere = false;
    });
  }

  /** @returns how it went */
  async function call() {
    if ((await within(ANSWERING, board.isReady.then(() => 'ready'))) !== 'ready') return 'offline';
    const peer = new RTCPeerConnection(ICE);
    const channel = peer.createDataChannel('hand');
    const id = toText(randomBytes(9));
    const { promise: answer, done } = later();
    answered = message => (message.isHere || (message.call === id && message.answer)) && done(message.answer);
    const isOpen = new Promise(tell => {
      channel.onopen = () => tell(true);
      peer.onconnectionstatechange = () => peer.connectionState === 'failed' && tell(false);
    });
    try {
      const offer = shortened(await describe(peer, await peer.createOffer()));
      if (!(await leave(toComputer, await seal(lock, { call: id, offer })))) return 'offline';
      const sdp = await within(ANSWERING, answer);
      if (!sdp) return 'absent';
      await peer.setRemoteDescription({ type: 'answer', sdp });
      if (!(await within(CONNECTING, isOpen))) return 'unreachable';
    } finally {
      if (channel.readyState !== 'open') peer.close();
    }
    begin(peer, channel);
    return 'open';
  }

  function begin(peer, channel) {
    tries = 0;
    const line = lineOver(channel, (message, file) => {
      heardAt = performance.now();
      if (message.isElsewhere) return end();
      if (!message.isAlive) hear(message, file);
    });
    now = { peer, channel, line };
    channel.onclose = () => lost(peer);
    peer.onconnectionstatechange = () => ['disconnected', 'failed', 'closed'].includes(peer.connectionState) && lost(peer);
  }
  function lost(peer) {
    if (now?.peer !== peer) return;
    now = null;
    peer.close();
    if (isOver) return;
    changed('lost');
    callNow();
  }
  function end() {
    isOver = true;
    board.close();
    older?.close();
    now?.peer.close();
    now = null;
    changed('elsewhere');
  }

  /** A phone that was in a pocket doesn't know yet that its line is gone. */
  async function check() {
    if (!isCalling) listenAnew();
    if (!now) {
      tries = 0;
      return callNow();
    }
    const { peer, line } = now;
    const asked = performance.now();
    line.send({ isAlive: true });
    await sleep(1500);
    if (heardAt < asked) lost(peer);
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  addEventListener('online', check);

  changed('calling');
  callNow();
  return { send: message => now?.line.send(message) };
}
