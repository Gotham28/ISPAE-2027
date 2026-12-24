/**
 * Boat tour picture, drawn live from full-size photographs of the hotel.
 * Each photo is given simple perspective so the camera can move into it; the next place opens inside
 * a window or doorway of the one before, or fades in over it.
 */
import { HOTEL_STOPS, type HotelStop } from '../../data/hotel';

type Four = readonly [number, number, number, number];

/** Positions are in pixels of a 2560-wide copy of each photo. */
interface Shot {
  image: HotelStop['image'];
  height: number;
  /** Point the camera travels towards. */
  axis: readonly [number, number];
  /** Distance below the axis where the ground starts. */
  floor?: number;
  /** Distances from the axis to the left wall, right wall and ceiling. */
  walls?: readonly [number, number, number];
  /** Tour position, view centre x and y, view width, zoom. */
  keys: readonly (readonly [number, number, number, number, number])[];
  /** Opening x0, y0, x1, y1, then the stretch over which the next place takes over. */
  door?: readonly [number, number, number, number, number, number];
  /** Stretch over which this photo fades in, when it does not open inside a door. */
  mix?: readonly [number, number];
  /** Water that moves: centre x, y and radius x, y. */
  ripple?: Four;
  /** View centre x on phones, where only a tall slice of the photo fits. */
  phone?: number;
}

const SHOTS: readonly Shot[] = [
  { image: 'welcome', height: 1706, axis: [1500, 850], floor: 420,
    keys: [[0, 1240, 960, 2440, 1], [.05, 1270, 950, 2300, 1.04], [.075, 1400, 900, 1900, 1.15], [.105, 1500, 850, 1400, 1.5]] },
  { image: 'beachfront', height: 1707, axis: [1376, 985], floor: 330, mix: [.07, .098],
    keys: [[.065, 1100, 300, 1040, 1], [.085, 1160, 520, 1500, 1], [.115, 1275, 960, 2180, 1], [.16, 1300, 985, 2100, 1.08], [.195, 1376, 985, 1900, 2.4], [.235, 1376, 985, 1900, 22]],
    door: [1303, 926, 1450, 1046, .165, .192] },
  { image: 'room', height: 1605, axis: [1607, 790], floor: 150, walls: [430, 190, 330],
    keys: [[.16, 1330, 830, 2200, 1], [.23, 1300, 810, 2380, 1], [.28, 1390, 800, 2200, 1.18], [.315, 1590, 790, 2000, 3], [.35, 1607, 790, 2000, 15]],
    door: [1508, 660, 1712, 920, .283, .308] },
  { image: 'suite', phone: 1950, height: 1547, axis: [1935, 640], floor: 290, walls: [430, 420, 300],
    keys: [[.28, 1300, 800, 1900, 1], [.35, 1290, 790, 2350, 1], [.4, 1360, 780, 2250, 1.1], [.435, 1900, 650, 1900, 3], [.475, 1935, 640, 1900, 12]],
    door: [1745, 465, 2110, 905, .403, .43] },
  { image: 'pool', height: 1516, axis: [2060, 330], ripple: [700, 1115, 640, 275],
    keys: [[.4, 1240, 800, 2000, 1], [.47, 1280, 760, 2500, 1], [.53, 1330, 745, 2400, 1.05], [.56, 1500, 680, 2000, 1.25], [.59, 1700, 560, 1600, 1.6]] },
  { image: 'spa', phone: 1450, height: 1632, axis: [1150, 820], mix: [.545, .578],
    keys: [[.54, 1250, 820, 1900, 1], [.59, 1270, 810, 2350, 1], [.64, 1230, 800, 2250, 1.05], [.67, 1100, 850, 1700, 1.2], [.7, 1050, 850, 1300, 1.5]] },
  { image: 'restaurant', height: 1570, axis: [1965, 750], mix: [.655, .688],
    keys: [[.65, 1330, 790, 2000, 1], [.71, 1300, 790, 2400, 1], [.765, 1430, 785, 2250, 1.12], [.8, 1960, 750, 1150, 2.2], [.835, 1965, 750, 1100, 7]],
    door: [1850, 595, 2085, 900, .772, .8] },
  { image: 'sunset', height: 1707, axis: [1130, 818], floor: 420,
    keys: [[.768, 1290, 800, 1900, 1], [.83, 1290, 800, 2300, 1], [.88, 1250, 860, 2280, 1.06], [.912, 1130, 818, 1900, 3.2], [.945, 1130, 818, 1900, 27]],
    door: [1090, 700, 1170, 948, .886, .913] },
  { image: 'veranda', height: 1707, axis: [1640, 820], floor: 330, walls: [0, 0, 620],
    keys: [[.882, 1500, 860, 2000, 1], [.955, 1300, 850, 2520, 1], [1, 1400, 840, 2300, 1.16]] },
];

const VERTEX = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

// P is the point on screen, k how far away its surface is, u how far the camera has closed in on it.
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D t;
uniform vec2 R,ax,vc,size;uniform vec3 rc;uniform vec4 walls,door,rip;uniform float fit,q,z,al,soft,time;
out vec4 o;
void main(){
  vec2 P=(vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)-R*.5)/fit;
  float a=al;
  if(door.z>door.x){vec4 d=clamp(vec4(P.x-door.x,door.z-P.x,P.y-door.y,door.w-P.y)/soft,0.,1.);float m=d.x*d.y*d.z*d.w;a*=m*m*(3.-2.*m);}
  if(a<=0.)discard;
  vec2 d=vc+(P-rc.xy)/rc.z*q-ax;float k=1e-6;
  if(walls.x>0.)k=max(k,-d.x/walls.x);
  if(walls.y>0.)k=max(k,d.x/walls.y);
  if(walls.z>0.)k=max(k,-d.y/walls.z);
  if(walls.w>0.)k=max(k,d.y/walls.w);
  float A=1./z,B=1./(1.+(1.-A)*k),u=min(A,B);
  vec2 s=ax+d*u;
  if(rip.z>0.){
    float w=1.-smoothstep(.72,1.,length((s-rip.xy)/rip.zw));
    s+=w*vec2(2.6*sin(s.y*.075+time*1.5)+1.6*sin(s.y*.19-time*2.1+s.x*.02),1.5*sin(s.x*.045+time*1.2));
  }
  o=vec4(texture(t,s/size).rgb,1.)*a;
}`;

/** Smooth, overshoot-free curve through the camera keys (monotone cubic). */
function curve(x: number[], y: number[]) {
  const n = x.length;
  const h: number[] = [];
  const s: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) { h[i] = x[i + 1] - x[i]; s[i] = (y[i + 1] - y[i]) / h[i]; }
  const end = (a: number, b: number, c: number, d: number) => {
    const v = ((2 * a + b) * c - a * d) / (a + b);
    if (v * c <= 0) return 0;
    return c * d <= 0 && Math.abs(v) > 3 * Math.abs(c) ? 3 * c : v;
  };
  m[0] = end(h[0], h[1], s[0], s[1]);
  m[n - 1] = end(h[n - 2], h[n - 3], s[n - 2], s[n - 3]);
  for (let i = 1; i < n - 1; i++) {
    const a = 2 * h[i] + h[i - 1];
    const b = h[i] + 2 * h[i - 1];
    m[i] = s[i - 1] * s[i] <= 0 ? 0 : (a + b) / (a / s[i - 1] + b / s[i]);
  }
  return (at: number) => {
    const p = Math.min(x[n - 1], Math.max(x[0], at));
    let i = 0;
    while (i < n - 2 && p > x[i + 1]) i++;
    const t = (p - x[i]) / h[i];
    const u = t * t;
    const v = u * t;
    return y[i] * (2 * v - 3 * u + 1) + h[i] * m[i] * (v - 2 * u + t) + y[i + 1] * (3 * u - 2 * v) + h[i] * m[i + 1] * (v - u);
  };
}

const ease = (from: number, to: number, at: number) => {
  const x = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

const NONE: Four = [0, 0, 0, 0];

/** `canWait` says whether a photo starting at this tour position can be held back until a move ends. */
export function createTourCamera(canvas: HTMLCanvasElement, small: boolean, redraw: () => void, canWait: (start: number) => boolean) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });
  if (!gl) return null;

  const program = gl.createProgram();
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
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const uniform = {
    R: at('R'), ax: at('ax'), vc: at('vc'), size: at('size'), rc: at('rc'), walls: at('walls'), door: at('door'),
    rip: at('rip'), fit: at('fit'), q: at('q'), z: at('z'), al: at('al'), soft: at('soft'), time: at('time'),
  };
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  const upload = (picture: ImageBitmap) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return texture;
  };

  const shots = SHOTS.map(shot => {
    const x = shot.keys.map(key => key[0]);
    const phoneX = small ? shot.phone : undefined;
    const zoom = curve(x, shot.keys.map(key => Math.log(key[4])));
    return {
      ...shot,
      start: x[0],
      end: x[x.length - 1],
      x: curve(x, shot.keys.map((key, i) => (phoneX && (i === 1 || i === 2) ? phoneX : key[1]))),
      y: curve(x, shot.keys.map(key => key[2])),
      width: curve(x, shot.keys.map(key => key[3])),
      zoom: (p: number) => Math.exp(zoom(p)),
      texture: null as WebGLTexture | null,
    };
  });

  const leaving = new AbortController();

  /** Loads the photographs in tour order; each one shows as soon as it arrives. */
  const load = async () => {
    for (const shot of shots) {
      try {
        const answer = await fetch(`/images/hotel/tour/${shot.image}${small ? '-m' : ''}.webp`, { signal: leaving.signal });
        if (!answer.ok) throw new Error(String(answer.status));
        const picture = await createImageBitmap(await answer.blob());
        // Handing a large photo to the graphics card can drop frames, so do it while the picture is still.
        while (!leaving.signal.aborted && canWait(shot.start)) await new Promise(done => setTimeout(done, 100));
        if (!leaving.signal.aborted && !gl.isContextLost()) shot.texture = upload(picture);
        picture.close();
      } catch (error) {
        if (!leaving.signal.aborted) console.error('Tour picture failed to load', shot.image, error);
      }
      if (leaving.signal.aborted) return;
      redraw();
    }
  };

  const draw = (p: number, now: number) => {
    const W = canvas.width;
    const H = canvas.height;
    const fit = Math.max(W / 1280, H / 720);
    const hx = W / fit / 2;
    const hy = H / fit / 2;
    const active = shots.filter(shot => shot.texture && p >= shot.start && p <= shot.end);
    if (!active.length) return;
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    let before: { shot: typeof shots[number]; x: number; y: number; width: number; zoom: number } | null = null;
    for (const shot of active) {
      const view = { shot, x: shot.x(p), y: shot.y(p), width: shot.width(p), zoom: shot.zoom(p) };
      let alpha = 1;
      let soft = 1;
      let rect: readonly [number, number, number] = [0, 0, 1];
      let door = NONE;
      if (before && shot.mix) {
        alpha = ease(...shot.mix, p);
      } else if (before?.shot.door) {
        // Follow the opening in the photo before, as the camera moves towards it.
        const from = before;
        const [left, top, right, bottom, start, end] = before.shot.door;
        const [ax, ay] = before.shot.axis;
        const scale = 1280 / from.width;
        const X = (v: number) => (ax + (v - ax) * from.zoom - from.x) * scale;
        const Y = (v: number) => (ay + (v - ay) * from.zoom - from.y) * scale;
        door = [X(left), Y(top), X(right), Y(bottom)];
        alpha = ease(start, end, p);
        const x0 = Math.max(door[0], -hx);
        const x1 = Math.min(door[2], hx);
        const y0 = Math.max(door[1], -hy);
        const y1 = Math.min(door[3], hy);
        if (alpha <= 0 || x1 <= x0 || y1 <= y0) continue;
        rect = [(x0 + x1) / 2, (y0 + y1) / 2, Math.max((x1 - x0) / (2 * hx), (y1 - y0) / (2 * hy))];
        soft = Math.max(1.5, Math.min(20, .04 * (door[2] - door[0])));
      }
      gl.bindTexture(gl.TEXTURE_2D, shot.texture);
      const walls = shot.walls ?? [0, 0, 0];
      gl.uniform2f(uniform.R, W, H);
      gl.uniform2f(uniform.ax, ...shot.axis);
      gl.uniform2f(uniform.vc, view.x, view.y);
      gl.uniform2f(uniform.size, 2560, shot.height);
      gl.uniform3f(uniform.rc, ...rect);
      gl.uniform4f(uniform.walls, ...walls, shot.floor ?? 0);
      gl.uniform4f(uniform.door, ...door);
      gl.uniform4f(uniform.rip, ...(shot.ripple ?? NONE));
      gl.uniform1f(uniform.fit, fit);
      gl.uniform1f(uniform.q, view.width / 1280);
      gl.uniform1f(uniform.z, view.zoom);
      gl.uniform1f(uniform.al, alpha);
      gl.uniform1f(uniform.soft, soft);
      gl.uniform1f(uniform.time, now / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      before = view;
    }
  };

  return {
    load,
    draw,
    /** Stops the downloads and frees the graphics memory at once; the photographs are large. */
    destroy: () => {
      leaving.abort();
      for (const shot of shots) gl.deleteTexture(shot.texture);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

/** The photograph nearest a tour position, for browsers that cannot draw the tour. */
export const nearestPicture = (p: number) =>
  HOTEL_STOPS.reduce((best, stop) => (Math.abs(stop.rest - p) < Math.abs(best.rest - p) ? stop : best)).image;
