import { useEffect, useRef, useState } from 'react';
import { ACTION, BOAT, CANOPY, CLIPS, FPS, PARTING_LINE, SHOW, STRIDE, UNNI_UNITS, WAITING, readingTime, type Beat, type ClipName, type Place, type Screen, type Spot } from '../data/unniShow';
import { scrollWindowTo } from '../smoothScroll';
import { filmIsBehind, unniFilmSeen } from './MascotSwing';
import { useMotionPaused } from './MotionToggle';
import '../styles/unni-show.css';

/**
 * After the opening film Unni hops out of the countdown and offers to show the visitor around. He is one canvas over
 * the page, playing the clips in data/unniShow.ts. A clip only ever gives way to another on its last picture, which is
 * the next one's first. A yes takes the page back to the countdown, and from there it only ever moves forward, until his
 * umbrella hides it at the end.
 *
 * Everything of his is in one see-through dialog. From the visitor's yes it is modal, so nothing under it can be
 * scrolled, clicked or reached until it closes, whatever way the tour ends.
 */
const FOLDER = 'images/mascot/show';
/** Browsers keep his files for a day. Raise this when a file changes under its own name, or yesterday's visitors get the old one. */
const EDITION = '?2';
const SEEN_KEY = 'ispae-unni-show-seen';
const root = document.documentElement;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const wait = (ms: number) => new Promise<void>((done) => { window.setTimeout(done, ms); });
/** The frame of `talk` in which his hand is furthest out. */
const PRESS = 30;
const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

function showSeen() {
  try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}
function markShowSeen() {
  try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* storage blocked: he may ask again after a reload */ }
}

/** Something else has the visitor's attention: an open window, or a form being filled in. */
const busy = () => !!document.querySelector('dialog[open]:not(.unni-show), .ms-scene.is-open')
  || (document.activeElement instanceof HTMLElement && document.activeElement.matches('input, textarea, select'));

const VERTEX = 'attribute vec2 p; varying vec2 uv; void main() { uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }';
/** The picture is in the top half of the video and its transparency in the bottom half. */
const FRAGMENT = `precision mediump float; varying vec2 uv; uniform sampler2D film; uniform float edge;
void main() {
  float y = clamp(uv.y, edge, 1. - edge) * .5;
  float a = clamp((texture2D(film, vec2(uv.x, y + .5)).r - .02) / .96, 0., 1.);
  gl_FragColor = vec4(min(texture2D(film, vec2(uv.x, y)).rgb, vec3(a)), a);
}`;

function painter(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  const program = gl?.createProgram();
  if (!gl || !program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) {
    gl.texParameteri(gl.TEXTURE_2D, key, value);
  }
  const edge = gl.getUniformLocation(program, 'edge');
  return {
    draw(video: HTMLVideoElement, w: number, h: number) {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform1f(edge, 1 / h);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    release: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}

/** The feet on the screen, and the height, umbrella included. */
interface Stance { x: number; y: number; h: number }

const boatBox = () => document.querySelector<HTMLElement>('.ks-vessel')?.getBoundingClientRect();
const onScreen = (box?: DOMRect) => !!box && box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;

/** Where the guide's film of him and Mochi has his feet, and his height, when he stands as he does at rest. */
const FILM = { feetX: 0.454, feetY: 0.929, height: 0.6685, time: 0.9 };

/** The guide's left edge during the tour, as unni-show.css sets it. */
const guideLeft = (vw: number) => {
  const width = Math.min(690, vw * 0.94);
  return vw - width - Math.max(24, (vw - 690) / 2 - 160);
};

/** Read every frame, so he keeps his place when the window changes size and stays with the boat. */
function stanceAt(spot: Spot | 'home'): Stance {
  const vw = root.clientWidth;
  const vh = window.innerHeight;
  const phone = vw < 700;
  const h = phone ? clamp(vh * 0.22, 130, 190) : clamp(vh * 0.34, 170, 380);
  const corner = { x: Math.max(h * 0.66, vw * 0.11), y: vh - (phone ? 10 : 16), h };
  if (spot === 'home') {
    const img = document.querySelector('.countdown-unni')?.getBoundingClientRect();
    if (img) return { x: img.left + (300.3 / 520) * img.width, y: img.top + (488.3 / 510) * img.height, h: (429.9 / 510) * img.height };
  }
  if (spot === 'boat') {
    const boat = boatBox();
    if (boat) return { x: boat.left + BOAT.feetX * boat.width, y: boat.top + BOAT.feetY * boat.width, h: BOAT.height * boat.width };
  }
  if (spot === 'button') {
    const button = document.querySelector('.unni-launch')?.getBoundingClientRect();
    if (button) return { x: button.left + button.width / 2, y: button.bottom + 4, h: button.height * 0.8 };
  }
  if (spot === 'front') return { x: phone ? vw * 0.46 : Math.max(vw * 0.2, h * 0.9), y: vh - (phone ? 14 : 22), h: h * (phone ? 1.15 : 1.3) };
  if (spot === 'bank') return { ...corner, x: vw * (phone ? 0.46 : 0.5) };
  if (spot === 'ask') {
    const button = document.querySelector('.unni-launch')?.getBoundingClientRect();
    return { ...corner, x: Math.max(corner.x, (button?.left ?? vw - 100) - h * (phone ? 0.3 : 0.5)) };
  }
  if (spot === 'middle') return { x: vw * (phone ? 0.46 : 0.5), y: vh - (phone ? 14 : 22), h: h * (phone ? 1.15 : 1.3) };
  if (spot === 'close') return { x: vw * 0.5, y: vh + vh * 0.05, h: Math.min(vh * 0.8, vw * 1.25) };
  if (spot === 'film') {
    const film = document.querySelector('.makers-film')?.getBoundingClientRect();
    if (film) return { x: film.left + FILM.feetX * film.width, y: film.top + FILM.feetY * film.height, h: FILM.height * film.height };
  }
  if (spot === 'desk' || spot === 'film') {
    // Beside his guide, or under it on a phone: unni-show.css puts the guide where this expects it.
    if (phone) return { ...corner, x: h * 0.36, h: h * 0.7 };
    return { ...corner, x: guideLeft(vw) - h * 0.55 };
  }
  if (spot === 'stage') {
    const [from, to] = ACTION.walk!;
    return { ...corner, x: Math.min(corner.x + (to - from) * STRIDE * h, vw - h * 0.55) };
  }
  return corner;
}

function placeTop({ section, at, card }: Place) {
  const el = document.querySelector<HTMLElement>(section);
  if (!el) return undefined;
  const box = el.getBoundingClientRect();
  const top = box.top + window.scrollY;
  const limit = root.scrollHeight - window.innerHeight;
  const travel = box.height - (el.firstElementChild?.clientHeight ?? window.innerHeight);
  if (card !== undefined) {
    // The row slides with the page, as ExploreDeck does it: this is where the card is in the middle of its window.
    const view = el.querySelector<HTMLElement>('.ks-explore-window');
    const row = view?.firstElementChild as HTMLElement | undefined;
    const item = row?.children[card] as HTMLElement | undefined;
    if (!view || !row || !item) return undefined;
    const left = item.getBoundingClientRect().left - row.getBoundingClientRect().left;
    const along = clamp((left - (view.clientWidth - item.offsetWidth) / 2) / Math.max(1, row.offsetWidth - view.clientWidth), 0, 1);
    return Math.min(limit, top + (0.06 + 0.88 * along) * travel);
  }
  if (at === undefined) {
    const middle = top - Math.max(70, (window.innerHeight - box.height) / 2);
    // On a phone he and his words are under the section's text, not over it.
    const { h } = stanceAt('corner');
    const clear = (el.lastElementChild ?? el).getBoundingClientRect().bottom + window.scrollY - (window.innerHeight - h - 168);
    return Math.min(limit, root.clientWidth < 700 ? Math.max(middle, clear) : middle);
  }
  return Math.min(limit, top + at * travel);
}

interface Bubble { text: string; answers?: readonly [string, string] }
interface Parts { figure: HTMLDivElement; canvas: HTMLCanvasElement; near: HTMLImageElement; shadow: HTMLDivElement; shade: HTMLImageElement; layer: HTMLDialogElement; bubble: () => HTMLDivElement | null }

/** The tour itself. Returns the ways in from outside: an answer, and leaving. */
function perform(parts: Parts, setBubble: (bubble: Bubble | null) => void, onTour: (touring: boolean) => void) {
  const { figure, canvas, near, shadow, shade, layer } = parts;
  const stage = figure.parentElement!;
  const brush = painter(canvas);
  const abort = new AbortController();
  const { signal } = abort;
  const videos = new Map<ClipName, HTMLVideoElement>();
  const pictured = new Map<ClipName, number>(); // the time of the picture each clip has really put up
  const urls = new Map<ClipName, string>();
  const opening = new Map<ClipName, Promise<HTMLVideoElement>>();
  let over = false;
  let raf = 0;

  // --- Clips ---
  let showing: ClipName | null = null; // the clip on the canvas
  let coming: { name: ClipName; began: () => void; since?: number; asked?: number } | null = null;
  let ended: (() => void) | null = null;
  let endedAt = 0;
  let hurry = false;
  let from: Stance | null = null; // where he set off from
  let here: Stance = stanceAt('home');
  let spot: Spot | 'home' = 'home';
  let to: Spot | null = null;
  let aboard = false;
  let ashore = false; // time to stop rowing
  let rowing: Promise<void> | undefined;

  const load = (names: readonly ClipName[]) => Promise.all(names.map((name) => fetchClip(name)
    .catch(async (error: Error) => {
      if (over) throw error;
      await wait(1500); // a dropped connection or a busy device: once more
      return fetchClip(name);
    })));
  async function fetchClip(name: ClipName) {
    const response = await fetch(`/${FOLDER}/${name}.m4v${EDITION}`, { signal });
    if (!response.ok) throw new Error(`Clip: ${response.status}`);
    const url = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: 'video/mp4' }));
    if (over) return URL.revokeObjectURL(url);
    urls.set(name, url);
  }
  function openClip(name: ClipName) {
    const known = opening.get(name);
    if (known) return known;
    const fresh = makeVideo(name);
    opening.set(name, fresh);
    fresh.catch(() => opening.delete(name));
    return fresh;
  }
  /** Only the clips he needs next are open: a phone can play just a few at a time. */
  function keep(names: readonly ClipName[]) {
    for (const [name, video] of videos) {
      if (names.includes(name) || name === showing || name === coming?.name) continue;
      close(video);
      videos.delete(name);
      opening.delete(name);
    }
    for (const name of names) if (urls.has(name)) openClip(name).catch(() => undefined);
  }
  function close(video: HTMLVideoElement) {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  async function makeVideo(name: ClipName) {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = urls.get(name)!;
    await new Promise<void>((done, fail) => {
      video.addEventListener('loadeddata', () => done(), { once: true });
      video.addEventListener('error', () => fail(new Error(`Clip: ${name}`)), { once: true });
      video.load();
    });
    if (over) close(video);
    videos.set(name, video);
    const watch = () => video.requestVideoFrameCallback?.((_now, { mediaTime }) => { pictured.set(name, mediaTime); watch(); });
    watch();
    return video;
  }

  /** Plays a clip from its first picture; the last picture of the one before stays up until that is ready. */
  async function play(name: ClipName) {
    const mine = Symbol(name);
    playing = mine;
    try {
      await run(name);
    } finally {
      if (playing === mine) playing = null;
    }
  }
  let playing: symbol | null = null; // the clip he is waiting for, so `watch` can tell sitting still from being stuck
  async function run(name: ClipName) {
    const video = await openClip(name);
    return new Promise<void>((done, fail) => {
      video.playbackRate = 1;
      // It starts to run only once its first picture is drawn, so however slow the device, he never appears in mid-move.
      const began = () => {
        ended = done;
        video.play().catch((error: DOMException) => { if (error.name !== 'AbortError') fail(error); });
      };
      const fresh = () => { coming = { name, began }; };
      if (video.currentTime !== 0) {
        video.currentTime = 0;
        video.addEventListener('seeked', () => { fresh(); }, { once: true });
      } else fresh();
    });
  }

  const frameOf = (name: ClipName) => videos.get(name)!.currentTime * FPS;
  /** How far through its movement the clip on screen is. */
  const progress = () => {
    const span = showing && ACTION[showing];
    if (!showing || !span) return 1;
    return clamp((frameOf(showing) - span[0]) / (span[1] - span[0]), 0, 1);
  };

  /** The same, as shown: a slow device that skips pictures still sees him travel, and he waits for his clip to begin. */
  let moved = 1;
  let underWay = false;

  /** Part of the way on a longer walk. */
  let leg = 0;
  const whereIs = (at: Spot | 'home') => (at === 'leg' ? { ...stanceAt('corner'), x: leg } : stanceAt(at));

  function stance(): Stance & { lift: number } {
    if (!to) return { ...whereIs(spot), lift: 0 };
    const a = from ?? whereIs(spot);
    const b = whereIs(to);
    const t = moved;
    // Steady steps when he walks; a thrown arc when he jumps.
    const arc = to === 'stage' || to === 'leg' || to === 'ask' ? 0 : to === 'boat' ? Math.max(window.innerHeight * 0.2, a.y - b.y + b.h * 0.35) : to === 'button' ? a.h * 0.7 : to === 'bank' ? b.h * 0.75 : to === 'desk' || to === 'film' || spot === 'film' ? a.h * 0.3 : a.h * 0.12;
    const lift = arc * 4 * t * (1 - t);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - lift, h: a.h + (b.h - a.h) * t, lift };
  }

  /** Whether the next clip's first picture is really up. A browser can say so while it still holds an old one: then ask again. */
  function first(tick: number) {
    if (!coming) return false;
    const video = videos.get(coming.name)!;
    coming.since ??= tick;
    if (video.readyState < 2 || video.seeking) return false;
    if ((pictured.get(coming.name) ?? 0) < 1 / FPS || tick - coming.since > 2000) return true;
    if (tick - (coming.asked ?? coming.since) > 150) {
      coming.asked = tick;
      video.currentTime = 0;
    }
    return false;
  }

  /** How far his open umbrella has come out of the picture and over the whole window, 0 to 1, and how far it has turned. */
  let canopy = 0;
  let turned = 0;
  /** The size at which it covers the window: `r` pixels of the clip reach past the corners. */
  const wholeWindow = () => (Math.hypot(window.innerWidth, window.innerHeight) * 0.53) / CANOPY.r;
  /** A film is soft at that size, so a drawing of the same umbrella lies over it, all but the moment it leaves the clip. */
  function overAll(x: number, y: number, scale: number) {
    const full = Math.max(scale, wholeWindow());
    const size = scale * (full / scale) ** canopy; // each moment as many times larger as the last, as things coming nearer are
    const part = full > scale ? (size - scale) / (full - scale) : 1;
    const middle = { x: x + CANOPY.x * scale, y: y + CANOPY.y * scale };
    const pose = (across: number) => `translate(${middle.x + (window.innerWidth / 2 - middle.x) * part}px, ${middle.y + (window.innerHeight / 2 - middle.y) * part}px) rotate(${turned}deg) scale(${(size * CLIPS.umbrella.w) / across}) translate(${(-CANOPY.x * across) / CLIPS.umbrella.w}px, ${(-CANOPY.y * across) / CLIPS.umbrella.w}px)`;
    shade.style.visibility = 'visible';
    const shown = shade.naturalWidth ? clamp((canopy - 0.04) * 6, 0, 1) : 0; // without the drawing the film has to do
    shade.style.opacity = String(shown);
    canvas.style.opacity = shown === 1 ? '0' : '1'; // its tassels are not quite where the drawing's are
    shade.style.transform = pose(shade.offsetWidth);
    return pose(CLIPS.umbrella.w);
  }
  /**
   * It comes over the window, or goes back. `scale`: his size in the clip it leaves or joins. In both clips the umbrella
   * grows or shrinks at CANOPY.rate as they meet this, so it goes on at that speed and the two are one movement.
   */
  async function spread(goal: 0 | 1, ms: number, scale: number, turn: (t: number) => void) {
    const pace = Math.min(2.8, ((CANOPY.rate * ms) / 1000) / Math.log(Math.max(1.2, wholeWindow() / scale)));
    const start = performance.now();
    for (let t = 0; !over && t < 1;) {
      await new Promise(requestAnimationFrame);
      t = clamp((performance.now() - start) / ms, 0, 1);
      const left = goal ? t : 1 - t; // from the clip's end of the movement
      canopy = pace * left * (1 - left) ** 2 + left * left * (3 - 2 * left);
      turn(t);
    }
    canopy = goal;
  }

  function paint(tick: number) {
    let begin: (() => void) | undefined;
    if (coming && first(tick)) {
      const old = showing && showing !== coming.name ? videos.get(showing) : null;
      showing = coming.name;
      pictured.set(showing, 0);
      begin = coming.began;
      coming = null;
      endedAt = 0;
      moved = 0;
      underWay = !!to;
      old?.pause();
      if (old) old.currentTime = 0;
      figure.style.visibility = filmed ? 'hidden' : 'visible';
      if (showing === 'sit') {
        near.style.visibility = shadow.style.visibility = 'hidden';
        document.querySelector('.ks-vessel')?.append(figure);
        root.classList.add('unni-is-aboard');
      } else if (figure.parentElement !== stage && showing !== 'row' && showing !== 'stand') {
        // Out of the boat: over the page again, and still behind the boat's near side.
        stage.prepend(figure);
        root.classList.remove('unni-is-aboard');
      }
    }
    if (!showing) return;
    moved = to && !underWay ? 0 : Math.min(progress(), moved + 0.08);
    const video = videos.get(showing)!;
    const clip = CLIPS[showing];
    if (video.readyState >= 2 && !video.seeking) brush!.draw(video, clip.w, clip.h);
    begin?.(); // only now: a stall between the two would lose his first pictures
    if (showing === 'sit' || showing === 'row' || showing === 'stand') {
      const boat = boatBox();
      if (boat) {
        const scale = boat.width / (BOAT.units * clip.unit);
        canvas.style.transform = `translate(${-clip.x * scale}px, ${-clip.y * scale}px) scale(${scale})`;
      }
    } else {
      const now = stance();
      here = now;
      const scale = now.h / (UNNI_UNITS * clip.unit);
      canvas.style.transform = canopy ? overAll(now.x - clip.x * scale, now.y - clip.y * scale, scale) : `translate(${now.x - clip.x * scale}px, ${now.y - clip.y * scale}px) scale(${scale})`;
      const landing = !covering && (spot === 'home' || spot === 'boat') ? clamp(moved * 2 - 1, 0, 1) : 1; // he comes down on it
      const ground = to === 'boat' || to === 'button' ? 0 : now.h / 300;
      const jump = showing === 'cheer' || showing === 'out' ? Math.sin(Math.PI * moved) : 0;
      shadow.style.visibility = ground && !filmed && !canopy ? 'visible' : 'hidden';
      shadow.style.transform = `translate(${now.x}px, ${now.y + now.lift}px) scale(${ground * 1.7 * (1 - 0.35 * jump)})`;
      shadow.style.opacity = String((1 - 0.5 * jump) * landing);
    }
    if ((to === 'boat' || (to === 'bank' && spot === 'boat')) && showing === 'cheer') {
      // On the way down he drops behind the boat's near side, and on the way out he rises from behind it.
      const boat = boatBox();
      if (to === 'bank' && moved >= 0.5) near.style.visibility = 'hidden';
      else if (boat && (to === 'bank' || moved >= 0.5)) {
        near.style.visibility = 'visible';
        near.style.width = `${boat.width}px`;
        near.style.transform = `translate(${boat.left}px, ${boat.top}px)`;
      }
    }
    video.playbackRate = hurry && showing === 'idle' && !to ? 3 : 1;
    // A slow device can say it has finished before its last picture is up, or skip that picture: then he asks for it.
    const last = (pictured.get(showing) ?? 0) >= (clip.frames - 1.5) / FPS;
    if (!endedAt && video.ended) endedAt = tick;
    else if (endedAt && !last && tick - endedAt > 200 && video.ended) video.currentTime = (clip.frames - 0.5) / FPS;
    const complete = last || tick - endedAt > 2000;
    if (endedAt && ended && complete && moved >= 1) {
      const done = ended;
      ended = null;
      if (to) { spot = to; to = null; from = null; underWay = false; }
      done();
    }
  }

  // --- The page ---
  let scrolled = 0;
  let glide: { slow: boolean; back?: true; from: number; to: number; start: number; ms: number; done: () => void } | null = null;
  let place: Place | null = null; // where the page is, or is going
  function move(next: Place, ms: number) {
    const top = placeTop(next);
    const y = window.scrollY;
    place = next;
    if (top === undefined || top <= y + 1 || leaving) return Promise.resolve();
    return new Promise<void>((done) => {
      glide = { slow: next.ms === 'line', from: y, to: top, start: performance.now(), ms: ms || clamp(700 + (top - y) * 0.6, 1300, 2300), done };
    });
  }
  /** Where the page has the countdown in the middle of the window, or just under the header if it does not fit. */
  function countdownTop() {
    const box = document.querySelector('.countdown')?.getBoundingClientRect();
    return box && Math.max(0, window.scrollY + box.top - Math.max(84, (window.innerHeight - box.height) / 2));
  }
  /** He sets off from the countdown: back there, up or down, if the visitor has scrolled on before saying yes. */
  function comeBack() {
    const to = countdownTop();
    const y = window.scrollY;
    scrollWindowTo(y, false); // a page still coasting stops here
    if (to === undefined || leaving || Math.abs(y - started) < 4 || Math.abs(to - y) < 4) return Promise.resolve();
    return new Promise<void>((done) => {
      glide = { slow: false, back: true, from: y, to, start: performance.now(), ms: clamp(700 + Math.abs(to - y) * 0.6, 900, 2300), done };
    });
  }
  function scroll(now: number) {
    const gone = now - scrolled;
    scrolled = now;
    if (!glide) return;
    if (asked && glide.slow) glide.start += gone; // it keeps time with his words, so it waits with them
    if (glide.back) glide.to = countdownTop() ?? glide.to; // wherever it is by now
    const t = clamp((now - glide.start) / glide.ms, 0, 1);
    const y = glide.from + (glide.to - glide.from) * inOut(t);
    scrollWindowTo(glide.back ? y : Math.max(window.scrollY, y), false);
    if (t < 1) return;
    const { done } = glide;
    glide = null;
    done();
  }
  /** The window has a new size or shape: the page stays at the same place of the tour. */
  const resized = () => {
    if (covering && spot === 'home') { // the umbrella is on its way back
      const home = countdownTop();
      if (home !== undefined) scrollWindowTo(home, false);
    }
    const top = place && placeTop(place);
    if (!touring || leaving || covering || top === null || top === undefined) return;
    if (glide) glide.to = Math.max(top, glide.from);
    else scrollWindowTo(top, false);
  };

  // --- The visitor tries to scroll or click: does he go on, or stop here? ---
  let parting = false; // the visitor told him to stop, so he takes his leave in words
  const part = () => { parting = answered; leave(); };
  let asked: Promise<void> | null = null;
  let questions = 0; // how many times he has had to ask
  let quiet = 0; // until then a flick of the wheel that has not died down yet counts for nothing
  const attempt = () => {
    if (!layer.matches(':modal') || asked || leaving || covering || performance.now() < quiet) return;
    questions++;
    asked = ask(WAITING.say, WAITING.ask).then((yes) => {
      asked = null;
      quiet = performance.now() + 900;
      if (!yes) part();
    });
  };
  const wheel = (e: Event) => {
    if (!layer.matches(':modal')) return; // over his bubble, before the tour has begun
    if (e instanceof WheelEvent && e.ctrlKey) return; // zooming
    e.preventDefault();
    e.stopPropagation();
    attempt();
  };
  const pressed = (e: Event) => {
    if (e.target === layer) attempt();
  };
  const keys = (e: KeyboardEvent) => {
    const locked = layer.matches(':modal');
    if (!locked && (e.key !== 'Escape' || busy())) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return leave();
    }
    const inside = e.target instanceof Element && e.target.closest('button');
    if (!['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(e.key) && (e.key !== ' ' || inside)) return;
    e.preventDefault();
    e.stopPropagation();
    attempt();
  };
  const cancelled = (e: Event) => { e.preventDefault(); leave(); };
  /** The browser, or a change of page, has closed his window. */
  const closed = () => { if (!layer.open) leave(); };

  /** His window goes over everything, and nothing under it can be used. Again after each window he opens himself. */
  function lock() {
    const gutter = window.innerWidth - root.clientWidth;
    if (gutter) root.style.setProperty('--unni-gutter', `${gutter}px`);
    root.classList.add('unni-is-touring');
    if (layer.open) layer.close();
    layer.showModal();
  }
  function unlock() {
    root.classList.remove('unni-is-touring');
    root.style.removeProperty('--unni-gutter');
    if (layer.open) layer.close();
  }

  // --- His guide ---
  let guide: Screen | null = null;
  let filmed = false; // he is in the guide's film with Mochi, not over the page
  const film = () => document.querySelector<HTMLVideoElement>('.makers-film video');
  const panel = (screen: Screen) => document.querySelector<HTMLDialogElement>(screen === 'trip' ? 'dialog.kerala-trip' : 'dialog.unni-panel');
  async function show(next: Screen | null) {
    if (next === guide) return;
    const open = guide && panel(guide);
    if (open?.open && (next === null || next === 'trip' || guide === 'trip')) {
      open.querySelector<HTMLButtonElement>('.plan-close')?.click();
      for (let i = 0; open.open && i < 60; i++) await wait(20);
      if (open.open) open.close();
    }
    guide = next;
    if (over || leaving || !next) return;
    if (next === 'trip') window.dispatchEvent(new Event('trip-open'));
    else window.dispatchEvent(new CustomEvent('unni-open', { detail: { guest: true, screen: next } }));
    if (layer.open) lock();
    if (next === 'makers') {
      const video = film();
      video?.pause();
      video?.scrollIntoView({ block: 'nearest' }); // on a small phone it is further down the scroll
    }
  }
  /** He hops to where the film has him, and as he lands the film takes over from him. */
  function enterFilm() {
    const video = film();
    if (!video) return;
    root.classList.add('unni-is-filmed');
    filmed = true;
    figure.style.visibility = shadow.style.visibility = 'hidden';
    void video.play().catch(() => undefined);
  }
  function leaveFilm() {
    if (!filmed) return;
    filmed = false;
    film()?.pause();
    root.classList.remove('unni-is-filmed');
    figure.style.visibility = 'visible';
  }
  /** One of the guide's options gives under his tap, and a ripple spreads from it. It is over when the option is to be chosen. */
  async function press(option: HTMLElement) {
    const face = option.querySelector<HTMLElement>(':scope > input + span') ?? option; // a label is not drawn, its span is
    // Its list may still be scrolling to it.
    for (let i = 0, last = NaN; i < 12 && last !== (last = face.getBoundingClientRect().top); i++) await wait(50);
    const { width, height } = face.getBoundingClientRect();
    if (over || leaving || !width) return;
    const { scale, borderRadius } = getComputedStyle(face);
    const size = Number(scale) || 1; // a lifted card is larger already
    const down = size * (1 - clamp(12 / width, 0.08, 0.2));
    // Drawn in his window, so that it can spread past the option and outlast the screen it was on.
    const ripple = document.createElement('div');
    ripple.className = 'unni-show-ripple';
    ripple.append(document.createElement('i'));
    ripple.addEventListener('animationend', (e) => { if (e.target === ripple) ripple.remove(); });
    const pressed = face.animate([
      { scale: size, easing: 'ease-in' }, { scale: down, offset: 0.4, easing: 'ease-out' }, { scale: size * 1.02, offset: 0.8 }, { scale: size },
    ], { duration: 480 }).finished.catch(() => undefined);
    await wait(170);
    if (over || leaving) return;
    // Pressed in, it still has the same middle.
    const now = face.getBoundingClientRect();
    Object.assign(ripple.style, {
      left: `${now.left + (now.width - width) / 2}px`, top: `${now.top + (now.height - height) / 2}px`, width: `${width}px`, height: `${height}px`, borderRadius,
    });
    stage.append(ripple);
    await pressed;
  }
  /** One tap after another, spread over the time there is. */
  async function tapThrough({ taps = [], scroll }: Beat, ms: number) {
    const open = guide && panel(guide);
    if (!open) return;
    const body = guide === 'trip' ? open : open.querySelector('.scroll-content');
    const steps = taps.length + (scroll ? 1 : 0);
    for (let i = 0; i < steps; i++) {
      await pause(ms / (steps + 1));
      if (over || leaving || !body) return;
      // Of a question's answers, not the first: it may be chosen already.
      const found = [...open.querySelectorAll<HTMLElement>(taps[i] ?? 'none')].filter((el) => !(el as HTMLInputElement).checked);
      const target = found[Math.min(1, found.length - 1)];
      if (i === taps.length && scroll) body.scrollTo({ top: (body.scrollHeight - body.clientHeight) * scroll, behavior: 'smooth' });
      if (!target) continue;
      const box = (target.parentElement?.matches('label') ? target.parentElement : target);
      const top = clamp(body.scrollTop + box.getBoundingClientRect().top - body.getBoundingClientRect().top - body.clientHeight * 0.4, 0, body.scrollHeight - body.clientHeight);
      body.scrollTo({ top, behavior: 'smooth' });
      await wait(350);
      // A busy device may stop half way: wait for it, and in the end put the option there.
      for (let n = 0; n < 16 && Math.abs(body.scrollTop - top) > 2; n++) await wait(50);
      if (over || leaving) return;
      if (Math.abs(body.scrollTop - top) > 2) body.scrollTo({ top, behavior: 'instant' });
      await press(box);
      await pause(1); // not while he is asking whether to carry on
      if (!over && !leaving) target.click();
    }
  }
  /** Time that stands still while he waits for an answer. `again`: and then starts over, to read his line afresh. */
  async function pause(ms: number, again = 0) {
    for (let left = ms, last = performance.now(); left > 0 && !over && !leaving;) {
      await wait(40);
      const now = performance.now();
      if (!asked) left -= now - last;
      else if (left < again) left = again;
      last = now;
    }
  }

  function follow() {
    const el = parts.bubble();
    if (!el) return;
    const vw = root.clientWidth;
    const { offsetWidth: w, offsetHeight: h } = el;
    let x: number;
    let y: number;
    let tail: number;
    let side = ''; // where on the bubble its point is, if not below
    const boat = aboard ? boatBox() : undefined;
    if (aboard && onScreen(boat)) {
      const card = document.querySelector('.ks-card.is-open')?.getBoundingClientRect();
      const mouth = boat!.left + boat!.width * 0.6;
      const left = card && card.left > mouth; // the page's own card is on this side of the boat
      x = clamp(left ? mouth + 20 - w : mouth - 20, 12, vw - w - 12);
      const covers = card && card.left < x + w && card.right > x && card.top < boat!.top;
      y = (covers ? Math.min(card.top, boat!.top) : boat!.top) - h - 14;
      tail = mouth;
    } else if (aboard) {
      x = (vw - w) / 2;
      y = window.innerHeight - h - 90;
      tail = vw / 2;
    } else {
      const phone = vw < 700;
      const at = to ?? spot;
      x = clamp(phone ? here.x - w / 2 : here.x + here.h * 0.1, 12, vw - w - 12);
      y = here.y - here.h - h - 10;
      tail = here.x + here.h * 0.18;
      const desk = guide && at !== 'ask' && !phone;
      const room = desk ? `${guideLeft(vw) - 30}px` : at === 'ask' && !phone ? '420px' : '';
      if (el.style.maxWidth !== room) el.style.maxWidth = room;
      if (desk) x = clamp(here.x - w * 0.4, 12, Math.max(12, guideLeft(vw) - 18 - w));
      const makers = filmed && panel('makers')?.getBoundingClientRect();
      if (makers) {
        // Clear of the film: beside the guide, or under it on a phone.
        side = phone ? 'above' : 'right';
        x = phone ? (vw - w) / 2 : guideLeft(vw) - 24 - w;
        y = phone ? Math.min(makers.bottom + 34, window.innerHeight - h - 16) : here.y - here.h * 0.5 - h / 2;
      } else if (phone && place?.section === '.ks-explore' && at === 'corner') {
        // The cards are what he is showing, so his words go above them.
        side = 'none';
        y = 0;
      } else if (!phone && !desk && (at === 'corner' || at === 'stage')) {
        side = 'left';
        x = Math.min(here.x + here.h * 0.6, vw - w - 12);
        y = here.y - here.h * 0.5 - h / 2;
      }
    }
    el.dataset.point = side;
    el.style.transform = `translate(${x}px, ${Math.max(70, y)}px)`;
    el.style.setProperty('--tail', `${clamp(tail - x, 28, w - 28)}px`);
  }

  /**
   * While the page is locked he must be moving, if only breathing, and a clip he waits for must run wherever he is. If
   * nothing has moved for ten seconds he is stuck: let the visitor go. In the boat he may sit still between strokes.
   */
  let still = { at: -1, for: 0, seen: 0 };
  function watch(now: number) {
    const at = showing ? videos.get(showing)?.currentTime ?? 0 : 0;
    const locked = layer.matches(':modal');
    const due = playing || (locked && !aboard);
    still = { at, for: !due || filmed || asked || at !== still.at ? 0 : still.for + Math.min(100, now - still.seen), seen: now };
    if (still.for > 10000) throw new Error('Unni has stopped');
    // He finishes his movement before he goes, but the visitor does not wait for that longer than this.
    if (leaving && locked && now - left > 3000) {
      left = Infinity; // once
      void release();
    }
  }
  const tick = (now: number) => {
    try {
      scroll(now);
      paint(now);
      follow();
      watch(now);
    } catch {
      return end(); // whatever it was, the page must not stay locked
    }
    if (!over) raf = requestAnimationFrame(tick);
  };

  // --- The story ---
  let answer: ((yes: boolean) => void) | null = null;
  let answered = false; // by the visitor, not by time or by leaving
  let leaving = false;
  let left = 0; // when he was told to go
  let goes: () => void;
  const going = new Promise<void>((done) => { goes = done; });
  let touring = false;
  let started = 0; // where the page was when he hopped out
  class Left extends Error {}

  /** He rests, breathing, until `until` settles. */
  async function rest(until: Promise<unknown>) {
    let waiting = true;
    const done = () => { waiting = false; hurry = true; };
    until.then(done, done);
    await wait(0);
    while (waiting && !aboard) await (filmed ? wait(50) : play('idle')); // in the film he is not drawn here
    hurry = false;
    await until;
  }

  let line: Bubble | null = null; // what he is saying, back again after a question
  let question: Bubble | null = null;
  function say(text?: string) {
    line = text ? { text } : null;
    if (!question) setBubble(line);
  }
  function ask(text: string, answers: readonly [string, string]) {
    question = { text, answers };
    answered = false;
    setBubble(question);
    const began = performance.now();
    return new Promise<boolean>((done) => {
      const settle = (yes: boolean) => {
        window.clearInterval(timer);
        answer = null;
        question = null;
        setBubble(line);
        if (layer.matches(':modal')) layer.focus({ preventScroll: true }); // the button that had it is gone
        done(yes);
      };
      const timer = window.setInterval(() => {
        // No answer to his invitation. Scrolling is not an answer: he comes along, and goes on waiting.
        const gone = !layer.matches(':modal') && performance.now() - began > 30000;
        if (over || leaving || gone) settle(false);
      }, 200);
      answer = settle;
    });
  }

  async function act(beat: Beat) {
    const reading = readingTime(beat.say);
    const before = questions;
    const jobs: Promise<unknown>[] = [];
    if (beat.goes === 'ask') await walk();
    if (beat.goes) { from = whereIs(spot); to = beat.goes; }
    const during = beat.clip || !beat.go || beat.go.ms === 'line'; // else he speaks once the page is there
    say(during ? beat.say : undefined);
    if (beat.guide !== undefined) {
      if (beat.goes !== 'film') leaveFilm();
      if (beat.guide) await show(beat.guide);
      else void show(null);
    }
    if (guide) window.dispatchEvent(new CustomEvent('unni-highlight', { detail: beat.lift ?? null }));
    // On a small phone the card may be further down the scroll, which is only drawn a moment after it opens.
    if (beat.lift) void wait(500).then(() => document.querySelector(`.unni-choices [data-choice="${beat.lift}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    // The card he has lifted is pressed at the end, and opens its screen, as it would for the visitor.
    if (beat.lift) {
      const { lift } = beat;
      jobs.push(pause(Math.max(beat.ms ?? reading, 1100), reading).then(async () => {
        const card = document.querySelector<HTMLElement>(`.unni-choices [data-choice="${lift}"]`);
        if (card) await press(card);
        await pause(330); // the ripple belongs to this screen, not to the next
        if (!over && !leaving) await show(lift);
      }));
    }
    if (beat.taps || beat.scroll) jobs.push(tapThrough(beat, beat.ms ?? reading));
    const began = performance.now();
    if (beat.clip) {
      const { clip, go: next } = beat;
      const clipDone = play(clip);
      const reaches = async (frame: number) => { while (!over && (showing !== clip || frameOf(clip) < frame)) await wait(16); };
      // The page starts to move with his hand (or his feet).
      if (next) jobs.push(reaches(ACTION[clip]?.[0] ?? 0).then(() => move(next, next.ms === 'line' ? Math.max(reading, 1600) : next.ms ?? 0)));
      if (beat.press) jobs.push(reaches(PRESS).then(async () => {
        const button = document.querySelector('.unni-launch');
        await button?.animate([{ scale: 1 }, { scale: 0.86 }, { scale: 1 }], { duration: 300, easing: 'ease-out' }).finished.catch(() => undefined);
        if (!over && !leaving) await show('start');
      }));
      await clipDone;
      if (beat.goes === 'film') enterFilm();
    } else if (beat.go) {
      await move(beat.go, beat.go.ms === 'line' ? reading : beat.go.ms ?? 0);
      say(beat.say);
    }
    // If he had to ask in the middle of a line, it is up again for as long as it takes to read.
    const hold = Math.max(during && before === questions ? reading - (performance.now() - began) : reading, beat.ms ?? (beat.clip || beat.say ? 0 : 500));
    if (hold > 0) jobs.push(pause(hold, reading));
    await rest(Promise.all(jobs));
  }
  /** As many walks as it takes, each to the next place on the way. */
  async function walk() {
    const start = whereIs(spot).x;
    const way = stanceAt('ask').x - start;
    const [a, b] = ACTION.walk!;
    const legs = Math.max(1, Math.ceil(way / ((b - a) * STRIDE * stanceAt('ask').h * 1.2)));
    say();
    for (let i = 1; i < legs && !over && !leaving; i++) {
      const next = start + (way * i) / legs;
      from = whereIs(spot);
      leg = next;
      to = 'leg';
      await play('walk');
    }
  }

  /** Into the boat. From here he rows whenever the page's own rower, hidden under him, takes a stroke. */
  async function board() {
    if (spot !== 'boat') await act({ clip: 'cheer', goes: 'boat' });
    await play('sit');
    aboard = true;
    ashore = false;
    root.classList.add('unni-is-rowing');
    rowing = row();
  }
  async function row() {
    const rower = document.querySelector<HTMLElement>('.ks-boat');
    while (!over && !ashore) {
      if (Number(rower?.dataset.frame) > 0) await play('row');
      await wait(30);
    }
  }
  /** The boat comes to rest, and he puts the paddle down and stands up. */
  async function alight() {
    say();
    ashore = true;
    await rowing;
    const pose = getComputedStyle(figure).transform;
    root.classList.remove('unni-is-rowing');
    await figure.animate([{ transform: pose }, { transform: 'none' }], { duration: 700, easing: 'ease-in-out' }).finished;
    await play('stand');
    aboard = false;
  }
  /** The page's own rower takes over once the boat is out of sight. */
  async function handOver() {
    while (!over && aboard && onScreen(boatBox())) await wait(200);
  }

  async function check() {
    if (asked) await rest(asked);
    if (over || leaving) throw new Left();
  }

  async function tour(others: Promise<unknown>) {
    for (const [i, beat] of SHOW.entries()) {
      if (!i) continue; // he is already out
      if (aboard && (over || leaving)) throw new Left();
      if (spot !== 'boat' || aboard) await check(); // once he has jumped he always sits down first
      const next: ClipName[] = SHOW.slice(i, i + 3).flatMap(({ clip, cover }) => [...(clip ? [clip] : []), ...(cover ? ['umbrella', 'unfurl'] as const : [])]);
      keep([...next, 'idle', 'cheer', ...(aboard || next.includes('sit') ? ['row', 'stand'] as const : [])]);
      if (beat.ask) {
        let yes = false;
        line = null; // his last words are done: they must not come back after the question
        let back: Promise<void> | undefined;
        const reply = ask(beat.say!, beat.ask).then((value) => {
          yes = value;
          if (!yes || over) return;
          // At once, while he finishes his movement: the page is his, and goes back to the countdown.
          quiet = performance.now() + 900;
          lock();
          onTour(true);
          back = comeBack();
        });
        await play(beat.clip!);
        await rest(reply);
        if (!yes) { parting = answered; throw new Left(); }
        if (back) await rest(back);
        // On a slow connection he waits here for the rest of his clips.
        await rest(Promise.race([others, going, wait(25000).then(() => { throw new Error('Clips are late'); })]));
      } else if (beat.clip === 'sit') await board();
      else if (beat.clip === 'stand') await alight();
      else if (beat.cover) await cover(beat);
      else await act(beat);
    }
  }

  /**
   * The end: he comes right up to the screen and opens his umbrella at it until there is nothing else to see. Behind it
   * the page goes back to the countdown, and he folds the umbrella away again in his own place there.
   */
  let covering = false;
  async function cover(beat: Beat) {
    say();
    await act({ clip: beat.clip, goes: beat.goes });
    if (over || leaving) return;
    covering = true;
    onTour(false);
    const sizeOf = (s: Stance) => s.h / (UNNI_UNITS * CLIPS.umbrella.unit);
    shade.style.width = `${Math.ceil(wholeWindow() * CLIPS.umbrella.w)}px`; // as large as it gets, so that it is never enlarged
    // All but see-through while the clip plays: the browser gets the large drawing ready now, not in the middle of the movement.
    shade.style.transform = 'none';
    shade.style.opacity = '0.002';
    shade.style.visibility = 'visible';
    await play('umbrella');
    // Half a turn in all, slowly to begin and to end with. The drawing looks the same after half a turn, the clip does not quite.
    const [out, held, home] = [650, 350, 950];
    const spin = (ms: number) => { const angle = 180 * inOut(clamp(ms / (out + held + home), 0, 1)); turned = angle < 90 ? angle : angle - 180; };
    await spread(1, out, sizeOf(here), (t) => spin(t * out));
    if (over) return;
    // Nothing of the page can be seen from here until the umbrella draws back.
    root.classList.add('unni-is-covered');
    spot = 'home';
    const back = countdownTop();
    if (back !== undefined) scrollWindowTo(back, false);
    root.classList.remove('unni-is-out');
    for (const start = performance.now(); !over && performance.now() - start < held;) {
      await new Promise(requestAnimationFrame);
      spin(out + Math.min(held, performance.now() - start));
    }
    root.classList.remove('unni-is-covered');
    if (over) return;
    // `unfurl` begins on the picture `umbrella` ended with.
    await spread(0, home, sizeOf(stanceAt('home')), (t) => spin(out + held + t * home));
    turned = 0;
    await new Promise(requestAnimationFrame); // `umbrella` is seen all the way back first, or a slow device would jump here
    canvas.style.opacity = '1';
    shade.style.visibility = 'hidden';
    if (over) return;
    await play('unfurl');
    root.classList.remove('unni-has-left'); // the countdown's own Unni, in the same pose, before this one goes
  }

  /** The page is the visitor's again, whatever he is still doing. */
  async function release() {
    say();
    onTour(false);
    leaveFilm();
    await show(null);
    unlock();
  }
  /** He never just vanishes: he gets into his boat if it is there, or hops into his corner button. */
  async function bow() {
    await release();
    if (over || covering) return;
    if (parting) {
      say(PARTING_LINE);
      await Promise.all([wait(readingTime(PARTING_LINE)), aboard || play('talk')]);
      say();
    }
    if (over || aboard) return;
    if (spot === 'boat' || onScreen(boatBox())) return board();
    root.classList.remove('unni-is-out'); // the button he hops into is there all the while
    from = whereIs(spot);
    to = 'button';
    await play('cheer');
    figure.style.visibility = 'hidden';
  }

  function finish() {
    if (over) return;
    over = true;
    abort.abort();
    cancelAnimationFrame(raf);
    for (const [name, on] of listeners) window.removeEventListener(name, on as EventListener, true);
    for (const [name, on] of locks) layer.removeEventListener(name, on as EventListener);
    videos.forEach(close);
    urls.forEach((url) => URL.revokeObjectURL(url));
    figure.style.visibility = near.style.visibility = shadow.style.visibility = shade.style.visibility = 'hidden';
    stage.append(figure);
    stage.querySelector('.unni-show-ripple')?.remove();
    leaveFilm();
    figure.style.visibility = 'hidden';
    if (guide) panel(guide)?.close();
    unlock();
    root.classList.remove('unni-is-covered');
    root.classList.remove('unni-is-touring', 'unni-is-out', 'unni-is-aboard', 'unni-is-rowing');
    brush?.release();
    setBubble(null);
    onTour(false);
    glide = null;
  }
  const leave = () => {
    if (!touring || leaving || covering) return;
    leaving = true;
    left = performance.now();
    stage.querySelector('.unni-show-ripple')?.remove();
    goes();
    const done = glide?.done;
    glide = null;
    done?.();
    answer?.(false);
  };
  const listeners: [string, unknown][] = [['resize', resized], ['keydown', keys]];

  // His window catches these itself: while it is modal nothing else is told of them.
  const locks: [string, unknown][] = [['wheel', wheel], ['touchmove', wheel], ['pointerdown', pressed], ['cancel', cancelled], ['close', closed]];

  /** The countdown gets its own Unni back while nobody is looking at it. */
  function refill() {
    const panel = document.querySelector('.countdown-mascot');
    if (!panel) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting || !over) return;
      observer.disconnect();
      root.classList.remove('unni-is-ready', 'unni-has-left');
    });
    observer.observe(panel);
    return observer;
  }
  let refilling: IntersectionObserver | undefined;

  async function begin() {
    if (!brush) return;
    await load(['out', 'talk', 'idle', 'cheer']);
    await Promise.all((['out', 'talk', 'idle', 'cheer'] as const).map(openClip));
    const others = load(['amazed', 'swipe-up', 'swipe-up-laughing', 'walk', 'sit', 'stand', 'row', 'umbrella', 'unfurl']);
    others.catch(() => undefined);
    near.src = `/${FOLDER}/boat-near.webp`;
    const empty = new Image();
    empty.src = `/${FOLDER}/boat-empty.webp`;
    // The film has washed away, or was passed before it was ready, and the countdown is in front of the visitor.
    const inView = () => {
      const box = document.querySelector('.countdown-mascot')?.getBoundingClientRect();
      return !!box && box.bottom < window.innerHeight + 40 && box.top > 0;
    };
    while (!over && (root.classList.contains('film-lock') || !filmIsBehind() || busy() || !inView())) await wait(150);
    await wait(600);
    if (over) return;
    // A browser that will not play him (a phone saving its battery) keeps its ordinary page.
    const trial = videos.get('idle')!;
    await trial.play();
    trial.pause();
    trial.currentTime = 0;
    markShowSeen();
    touring = true;
    started = window.scrollY;
    for (const [name, on] of listeners) window.addEventListener(name, on as EventListener, true);
    for (const [name, on] of locks) layer.addEventListener(name, on as EventListener, { passive: false });
    raf = requestAnimationFrame(tick);
    try {
      const first = play('out');
      from = null;
      to = 'front';
      // His place in the panel empties in the same frame as he is drawn over it.
      while (!over && showing !== 'out') await wait(4);
      root.classList.remove('unni-is-ready');
      root.classList.add('unni-has-left', 'unni-is-out');
      await first;
      await tour(others);
      await bow();
    } catch {
      await bow().catch(() => undefined);
    }
    touring = false;
    await handOver();
  }
  refilling = refill();
  function end() {
    finish();
    refilling?.disconnect();
    refilling = refill();
  }
  void begin().catch(() => undefined).finally(end);

  return {
    leave,
    answer: (yes: boolean) => { answered = true; answer?.(yes); },
    stop: () => {
      finish();
      refilling?.disconnect();
      root.classList.remove('unni-is-ready', 'unni-has-left');
    },
  };
}

export function UnniShow() {
  const still = useMotionPaused();
  const figure = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const near = useRef<HTMLImageElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLImageElement>(null);
  const layer = useRef<HTMLDialogElement>(null);
  const bubbleBox = useRef<HTMLDivElement>(null);
  const show = useRef<ReturnType<typeof perform> | null>(null);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [touring, setTouring] = useState(false);
  const [staged, setStaged] = useState(() => !showSeen() && !unniFilmSeen());

  // Once a visit, with the opening film: his clips load while it plays, and he holds still under it.
  useEffect(() => {
    if (still || !staged) return;
    const timer = window.setInterval(() => {
      if (!root.classList.contains('film-lock') && !filmIsBehind()) return;
      root.classList.add('unni-is-ready');
      if (root.classList.contains('film-lock') && !document.querySelector('.ms-scene.is-showing, .ms-scene.is-washed')) return;
      window.clearInterval(timer);
      if (!figure.current || !canvas.current || !near.current || !shadow.current || !shade.current || !layer.current) return;
      show.current = perform({
        figure: figure.current, canvas: canvas.current, near: near.current, shadow: shadow.current, shade: shade.current, layer: layer.current, bubble: () => bubbleBox.current,
      }, setBubble, setTouring);
    }, 100);
    return () => {
      window.clearInterval(timer);
      if (show.current) setStaged(false);
      show.current?.stop();
      show.current = null;
      root.classList.remove('unni-is-ready');
    };
  }, [still, staged]);

  if (still || !staged) return null;
  return (
    <dialog ref={layer} className="unni-show" aria-label="Unnikkuttan's tour of the website" tabIndex={-1} data-lenis-prevent="">
      <div className="unni-show-stage" aria-hidden="true">
        <div ref={shadow} className="unni-show-shadow" />
        <div ref={figure} className="unni-show-figure"><canvas ref={canvas} width="2" height="2" /></div>
        <img ref={near} className="unni-show-near" alt="" />
        <img ref={shade} className="unni-show-shade" src={`/${FOLDER}/umbrella.svg${EDITION}`} width="576" height="576" alt="" />
      </div>
      <p className="visually-hidden" role="status">{bubble && `Unnikkuttan says: ${bubble.text}`}</p>
      {bubble && (
        <div ref={bubbleBox} className="unni-bubble" role="group" aria-label="Unnikkuttan, your guide">
          <b aria-hidden="true">Unnikkuttan</b>
          <p key={bubble.text}>{bubble.text}</p>
          {bubble.answers && (
            <div className="unni-bubble-answers">
              {bubble.answers.map((label, i) => <button key={label} type="button" onClick={() => show.current?.answer(i === 0)}>{label}</button>)}
            </div>
          )}
        </div>
      )}
      {touring && <button type="button" className="unni-show-skip" onClick={() => show.current?.leave()}>Skip</button>}
    </dialog>
  );
}
