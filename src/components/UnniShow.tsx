import { useEffect, useRef, useState } from 'react';
import { ACTION, BOARDING, BOAT, CLIPS, FPS, LANDING, SHOW, STRIDE, UNNI_UNITS, WAITING_LINE, readingTime, resumeAt, type Beat, type ClipName, type Place, type Spot } from '../data/unniShow';
import { scrollWindowTo } from '../smoothScroll';
import { unniFilmSeen } from './MascotSwing';
import { useMotionPaused } from './MotionToggle';
import '../styles/unni-show.css';

/**
 * After the opening film Unni hops out of the countdown and offers to show the visitor around. He is one canvas over
 * the page, playing the clips in data/unniShow.ts. A clip only ever gives way to another on its last picture, which is
 * the next one's first, and the page only ever moves forward.
 */
const FOLDER = 'images/mascot/show';
const SEEN_KEY = 'ispae-unni-show-seen';
const root = document.documentElement;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const wait = (ms: number) => new Promise<void>((done) => { window.setTimeout(done, ms); });
const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

function showSeen() {
  try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}
function markShowSeen() {
  try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* storage blocked: he may ask again after a reload */ }
}

/** Something else has the visitor's attention: an open window, or a form being filled in. */
const busy = () => !!document.querySelector('dialog[open], .ms-scene.is-open')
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

/** Read every frame, so he keeps his place when the window changes size and stays with the boat. */
function stanceAt(spot: Spot | 'home'): Stance {
  const vw = root.clientWidth;
  const vh = window.innerHeight;
  const phone = vw < 700;
  const h = phone ? clamp(vh * 0.25, 130, 215) : clamp(vh * 0.34, 170, 380);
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
  if (spot === 'stage') {
    const [from, to] = ACTION.walk!;
    return { ...corner, x: Math.min(corner.x + (to - from) * STRIDE * h, vw - h * 0.55) };
  }
  return corner;
}

function placeTop({ section, at }: Place) {
  const el = document.querySelector<HTMLElement>(section);
  if (!el) return undefined;
  const box = el.getBoundingClientRect();
  const top = box.top + window.scrollY;
  const limit = root.scrollHeight - window.innerHeight;
  if (at === undefined) {
    const middle = top - Math.max(70, (window.innerHeight - box.height) / 2);
    // On a phone he stands under the section's text, not over it.
    const { h } = stanceAt('corner');
    const clear = (el.lastElementChild ?? el).getBoundingClientRect().bottom + window.scrollY - (window.innerHeight - h - 80);
    return Math.min(limit, root.clientWidth < 700 ? Math.max(middle, clear) : middle);
  }
  return Math.min(limit, top + at * (box.height - (el.firstElementChild?.clientHeight ?? window.innerHeight)));
}

interface Bubble { text: string; answers?: readonly [string, string] }
interface Parts { figure: HTMLDivElement; canvas: HTMLCanvasElement; near: HTMLImageElement; shadow: HTMLDivElement; bubble: () => HTMLDivElement | null }

/** The tour itself. Returns the ways in from outside: an answer, and leaving. */
function perform(parts: Parts, setBubble: (bubble: Bubble | null) => void, onTour: (touring: boolean) => void) {
  const { figure, canvas, near, shadow } = parts;
  const stage = figure.parentElement!;
  const brush = painter(canvas);
  const abort = new AbortController();
  const { signal } = abort;
  const videos = new Map<ClipName, HTMLVideoElement>();
  const pictured = new Map<ClipName, number>(); // the time of the picture each clip has really put up
  const urls: string[] = [];
  let over = false;
  let raf = 0;

  // --- Clips ---
  let showing: ClipName | null = null; // the clip on the canvas
  let coming: { name: ClipName; began: () => void } | null = null;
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
    const response = await fetch(`/${FOLDER}/${name}.m4v`, { signal });
    if (!response.ok) throw new Error(`Clip: ${response.status}`);
    const url = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: 'video/mp4' }));
    if (over) return URL.revokeObjectURL(url);
    urls.push(url);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;
    await new Promise<void>((done, fail) => {
      video.addEventListener('loadeddata', () => done(), { once: true });
      video.addEventListener('error', () => fail(new Error(`Clip: ${name}`)), { once: true });
      video.load();
    });
    videos.set(name, video);
    const watch = () => video.requestVideoFrameCallback?.((_now, { mediaTime }) => { pictured.set(name, mediaTime); watch(); });
    watch();
  }

  /** Plays a clip from its first picture; the last picture of the one before stays up until that is ready. */
  function play(name: ClipName) {
    const video = videos.get(name)!;
    return new Promise<void>((done, fail) => {
      video.playbackRate = 1;
      pictured.delete(name);
      const began = () => { ended = done; };
      const fresh = () => { coming = { name, began }; };
      if (video.currentTime !== 0) {
        video.currentTime = 0;
        video.addEventListener('seeked', () => { fresh(); }, { once: true });
      } else fresh();
      video.play().catch((error: DOMException) => { if (error.name !== 'AbortError') fail(error); });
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

  function stance(): Stance & { lift: number } {
    if (!to) return { ...stanceAt(spot), lift: 0 };
    const a = from ?? stanceAt(spot);
    const b = stanceAt(to);
    const t = moved;
    // Steady steps when he walks; a thrown arc when he jumps.
    const arc = to === 'stage' ? 0 : to === 'boat' ? Math.max(window.innerHeight * 0.2, a.y - b.y + b.h * 0.35) : to === 'button' ? a.h * 0.7 : to === 'bank' ? b.h * 0.75 : a.h * 0.12;
    const lift = arc * 4 * t * (1 - t);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - lift, h: a.h + (b.h - a.h) * t, lift };
  }

  function paint(tick: number) {
    if (coming && videos.get(coming.name)!.readyState >= 2 && !videos.get(coming.name)!.seeking) {
      const old = showing && showing !== coming.name ? videos.get(showing) : null;
      showing = coming.name;
      coming.began();
      coming = null;
      moved = 0;
      underWay = !!to;
      old?.pause();
      if (old) old.currentTime = 0;
      figure.style.visibility = 'visible';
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
      canvas.style.transform = `translate(${now.x - clip.x * scale}px, ${now.y - clip.y * scale}px) scale(${scale})`;
      const landing = spot === 'home' || spot === 'boat' ? clamp(moved * 2 - 1, 0, 1) : 1; // he comes down on it
      const ground = to === 'boat' || to === 'button' ? 0 : now.h / 300;
      const jump = showing === 'cheer' || showing === 'out' ? Math.sin(Math.PI * moved) : 0;
      shadow.style.visibility = ground ? 'visible' : 'hidden';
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
    if (to === 'button' && moved >= 0.4) root.classList.remove('unni-is-out');
    video.playbackRate = hurry && showing === 'idle' ? 3 : 1;
    if (!video.ended) endedAt = 0;
    else endedAt ||= tick;
    // A slow device can say it has finished before its last picture is up.
    const complete = (pictured.get(showing) ?? 0) >= (clip.frames - 1.5) / FPS || tick - endedAt > 500;
    if (video.ended && ended && complete && moved >= 1) {
      const done = ended;
      ended = null;
      if (to) { spot = to; to = null; from = null; underWay = false; }
      done();
    }
  }

  // --- The page ---
  let glide: { from: number; to: number; start: number; ms: number; done: () => void } | null = null;
  let strayed = 0; // when the visitor last scrolled by hand
  function move(place: Place) {
    const top = placeTop(place);
    const y = window.scrollY;
    if (top === undefined || top <= y + 1 || strayed) return Promise.resolve();
    return new Promise<void>((done) => {
      glide = { from: y, to: top, start: performance.now(), ms: place.ms ?? clamp(700 + (top - y) * 0.6, 1300, 2300), done };
    });
  }
  function scroll(now: number) {
    if (!glide) return;
    const t = clamp((now - glide.start) / glide.ms, 0, 1);
    ours = Math.max(window.scrollY, glide.from + (glide.to - glide.from) * inOut(t));
    scrollWindowTo(ours, false);
    if (t < 1) return;
    const { done } = glide;
    glide = null;
    done();
  }
  const stray = () => {
    if (!touring) return;
    strayed = performance.now();
    const done = glide?.done;
    glide = null;
    done?.();
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !busy()) leave();
    const inside = e.target instanceof Element && e.target.closest('button, a, input, textarea, select');
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(e.key) || (e.key === ' ' && !inside)) stray();
  };
  let ours = window.scrollY; // where he last took the page
  const scrolled = () => {
    // The scroll bar, or a link: the page is not where he left it.
    if (!glide && Math.abs(window.scrollY - ours) > 40) stray();
  };

  function follow() {
    const el = parts.bubble();
    if (!el) return;
    const vw = root.clientWidth;
    const { offsetWidth: w, offsetHeight: h } = el;
    let x: number;
    let y: number;
    let tail: number;
    let beside = false;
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
      beside = !phone && (at === 'corner' || at === 'stage');
      x = clamp(phone ? here.x - w / 2 : here.x + here.h * 0.1, 12, vw - w - 12);
      y = here.y - here.h - h - 6;
      tail = here.x + here.h * 0.18;
      if (beside) {
        x = Math.min(here.x + here.h * 0.6, vw - w - 12);
        y = here.y - here.h * 0.5 - h / 2;
      }
    }
    el.classList.toggle('is-beside', beside);
    el.style.transform = `translate(${x}px, ${Math.max(70, y)}px)`;
    el.style.setProperty('--tail', `${clamp(tail - x, 28, w - 28)}px`);
  }

  const tick = (now: number) => {
    scroll(now);
    paint(now);
    follow();
    raf = requestAnimationFrame(tick);
  };

  // --- The story ---
  let answer: ((yes: boolean) => void) | null = null;
  let leaving = false;
  let touring = false;
  class Left extends Error {}

  /** He rests, breathing, until `until` settles. */
  async function rest(until: Promise<unknown>) {
    let waiting = true;
    const done = () => { waiting = false; hurry = true; };
    until.then(done, done);
    await wait(0);
    while (waiting && !aboard) await play('idle');
    hurry = false;
    await until;
  }

  function ask(text: string, answers: readonly [string, string]) {
    setBubble({ text, answers });
    const start = window.scrollY;
    const began = performance.now();
    return new Promise<boolean>((done) => {
      const settle = (yes: boolean) => {
        window.clearInterval(timer);
        answer = null;
        setBubble(null);
        done(yes);
      };
      const timer = window.setInterval(() => {
        // No answer, or the visitor has gone on without him.
        const gone = Math.abs(window.scrollY - start) > window.innerHeight * 0.8 || performance.now() - began > 30000;
        if (over || leaving || gone) settle(false);
      }, 200);
      answer = settle;
    });
  }

  async function act(beat: Beat) {
    const until = performance.now() + readingTime(beat.say);
    const jobs: Promise<unknown>[] = [];
    if (beat.goes) { from = stanceAt(spot); to = beat.goes; }
    if (!beat.go || beat.clip) setBubble(beat.say ? { text: beat.say } : null);
    if (beat.clip) {
      const clip = play(beat.clip);
      if (beat.go) {
        // The page starts to move with his hand (or his feet).
        const [start] = ACTION[beat.clip]!;
        const place = beat.go;
        jobs.push((async () => {
          while (!over && (showing !== beat.clip || frameOf(beat.clip) < start)) await wait(16);
          await move(place);
        })());
      }
      await clip;
    } else if (beat.go) {
      setBubble(null);
      await move(beat.go);
      if (beat.say && !strayed) setBubble({ text: beat.say });
    }
    const read = beat.clip ? until - performance.now() : beat.say ? readingTime(beat.say) : 500;
    if (read > 0 && !strayed && !leaving) jobs.push(Promise.race([wait(read), nudged()]));
    await rest(Promise.all(jobs));
  }
  /** Settles as soon as the visitor scrolls or leaves. */
  async function nudged() {
    while (!over && !strayed && !leaving) await wait(60);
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
    setBubble(null);
    ashore = true;
    await rowing;
    const pose = getComputedStyle(figure).transform;
    root.classList.remove('unni-is-rowing');
    await figure.animate([{ transform: pose }, { transform: 'none' }], { duration: 700, easing: 'ease-in-out' }).finished;
    await play('stand');
    aboard = false;
  }
  /** The boat is out of sight with him in it: he comes back out of his corner. */
  async function rejoin() {
    ashore = true;
    await rowing;
    root.classList.remove('unni-is-rowing');
    aboard = false;
    spot = 'button';
  }
  /** The page's own rower takes over once the boat is out of sight. */
  async function handOver() {
    while (!over && aboard && onScreen(boatBox())) await wait(200);
  }

  async function check() {
    if (over || leaving) throw new Left();
    if (busy()) await rest((async () => { while (!over && busy()) await wait(200); })());
  }

  async function tour(others: Promise<unknown>) {
    let i = 1; // he is already out
    while (i < SHOW.length) {
      if (aboard && (over || leaving)) throw new Left();
      if (spot !== 'boat') await check(); // once he has jumped he always sits down first
      if (strayed && i > 1 && (spot !== 'boat' || aboard)) {
        await rest((async () => { while (!over && performance.now() - strayed < 700) await wait(100); })());
        await check();
        let yes = false;
        await rest(ask(WAITING_LINE, ['Yes, please', 'No, thank you']).then((reply) => { yes = reply; }));
        strayed = 0;
        if (!yes) throw new Left();
        const y = window.scrollY;
        ours = y;
        const next = resumeAt(Math.min(i, SHOW.length - 1), y, SHOW.map((beat) => beat.go && placeTop(beat.go)), window.innerHeight * 0.25);
        if (next < 0) throw new Left();
        if (next > LANDING) {
          if (aboard && onScreen(boatBox())) { i = LANDING; continue; }
          if (aboard) await rejoin();
          if (spot !== 'bank') await act({ clip: 'cheer', goes: 'bank' });
          i = next;
          continue;
        }
        // The boat is already here: he gets in wherever it is.
        i = !aboard && next > BOARDING ? (onScreen(boatBox()) ? BOARDING : next) : next;
        if (!aboard && i > BOARDING) throw new Left();
        continue;
      }
      const beat = SHOW[i];
      if (beat.ask) {
        let yes = false;
        const reply = ask(beat.say!, ['Yes, please', 'Maybe later']).then((value) => { yes = value; });
        await play(beat.clip!);
        await rest(reply);
        strayed = 0;
        ours = window.scrollY;
        if (!yes) throw new Left();
        // On a slow connection he waits here for the rest of his clips.
        await rest(Promise.race([others, wait(25000).then(() => { throw new Error('Clips are late'); })]));
      } else if (beat.clip === 'sit') await board();
      else if (beat.clip === 'stand') await alight();
      else if (beat.go && aboard && (placeTop(beat.go) ?? 0) < window.scrollY - 20) { /* already past this stop */ }
      else await act(beat);
      i++;
    }
  }

  /** He never just vanishes: he gets into his boat if it is there, or hops into his corner button. */
  async function bow() {
    setBubble(null);
    onTour(false);
    if (over || aboard) return;
    if (spot === 'boat' || onScreen(boatBox())) return board();
    from = stanceAt(spot);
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
    for (const video of videos.values()) { video.pause(); video.removeAttribute('src'); video.load(); }
    urls.forEach((url) => URL.revokeObjectURL(url));
    figure.style.visibility = near.style.visibility = shadow.style.visibility = 'hidden';
    stage.append(figure);
    root.classList.remove('unni-is-out', 'unni-is-aboard', 'unni-is-rowing');
    brush?.release();
    setBubble(null);
    onTour(false);
    glide = null;
  }
  const leave = () => {
    if (!touring) return;
    leaving = true;
    const done = glide?.done;
    glide = null;
    done?.();
    answer?.(false);
  };
  const listeners: [string, unknown][] = [['wheel', stray], ['touchmove', stray], ['keydown', keys], ['scroll', scrolled]];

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
    const others = load(['amazed', 'swipe-up', 'swipe-up-laughing', 'swipe-side', 'walk', 'sit', 'stand', 'row']);
    others.catch(() => undefined);
    near.src = `/${FOLDER}/boat-near.webp`;
    const empty = new Image();
    empty.src = `/${FOLDER}/boat-empty.webp`;
    // The film has washed away, and the countdown is in front of the visitor.
    const inView = () => {
      const box = document.querySelector('.countdown-mascot')?.getBoundingClientRect();
      return !!box && box.bottom < window.innerHeight + 40 && box.top > 0;
    };
    while (!over && (root.classList.contains('film-lock') || !unniFilmSeen() || busy() || !inView())) await wait(150);
    await wait(600);
    if (over) return;
    // A browser that will not play him (a phone saving its battery) keeps its ordinary page.
    const trial = videos.get('idle')!;
    await trial.play();
    trial.pause();
    trial.currentTime = 0;
    markShowSeen();
    touring = true;
    ours = window.scrollY;
    onTour(true);
    for (const [name, on] of listeners) window.addEventListener(name, on as EventListener, { capture: true, passive: true });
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
  void begin().catch(() => undefined).finally(() => {
    finish();
    refilling?.disconnect();
    refilling = refill();
  });

  return {
    leave,
    answer: (yes: boolean) => answer?.(yes),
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
  const bubbleBox = useRef<HTMLDivElement>(null);
  const show = useRef<ReturnType<typeof perform> | null>(null);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [touring, setTouring] = useState(false);
  const [staged, setStaged] = useState(() => !showSeen() && !unniFilmSeen());

  // Once a visit, with the opening film: his clips load while it plays, and he holds still under it.
  useEffect(() => {
    if (still || !staged) return;
    const timer = window.setInterval(() => {
      if (!root.classList.contains('film-lock') && !unniFilmSeen()) return;
      root.classList.add('unni-is-ready');
      if (root.classList.contains('film-lock') && !document.querySelector('.ms-scene.is-showing, .ms-scene.is-washed')) return;
      window.clearInterval(timer);
      if (!figure.current || !canvas.current || !near.current || !shadow.current) return;
      show.current = perform({
        figure: figure.current, canvas: canvas.current, near: near.current, shadow: shadow.current, bubble: () => bubbleBox.current,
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
    <>
      <div className="unni-show" aria-hidden="true">
        <div ref={shadow} className="unni-show-shadow" />
        <div ref={figure} className="unni-show-figure"><canvas ref={canvas} width="2" height="2" /></div>
        <img ref={near} className="unni-show-near" alt="" />
      </div>
      <p className="visually-hidden" role="status">{bubble && `Unni says: ${bubble.text}`}</p>
      {bubble && (
        <div ref={bubbleBox} className="unni-bubble" role="group" aria-label="Unni, your guide">
          <p key={bubble.text}>{bubble.text}</p>
          {bubble.answers && (
            <div className="unni-bubble-answers">
              {bubble.answers.map((label, i) => <button key={label} type="button" onClick={() => show.current?.answer(i === 0)}>{label}</button>)}
            </div>
          )}
        </div>
      )}
      {touring && !bubble?.answers && <button type="button" className="unni-show-skip" onClick={() => show.current?.leave()}>Skip</button>}
    </>
  );
}
