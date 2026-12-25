/**
 * The seamless-movement test, on the real built site. node seamless.mjs <dist> <width> <height> [folder for the film]
 * Either side of every change of picture (clip to clip, page picture to clip, clip to rowing boat) it compares, as they
 * sit on the screen: outline overlap, height, feet line, centre and colour. It also logs the page's position on every
 * frame, which may go down only once, behind his umbrella, and how far his feet move between frames.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { film, open, pause, serve } from './browser.mjs';
const LIMIT = { overlap: 0.97, px: 2.5, colour: 9, step: 0.2 };
const [dist, width, height, folder] = [process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]];
const sit = /sit: \{ w: \d+, h: \d+, x: (-?\d+), y: (-?\d+)/.exec(readFileSync('src/data/unniShow.ts', 'utf8'));
const init = `sessionStorage.setItem('ispae-intro-seen','1');(()=>{
const T=window.__t={joins:[],y:[],feet:[],draws:0,frames:[]};let before=null;
const raster=(source,sw,sh,m,flip)=>{const c=document.createElement('canvas');c.width=innerWidth;c.height=innerHeight+200;const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';if(source)g.drawImage(source,...(flip??[0,0,sw,sh]),m.x,m.y+100,m.w,m.h);return g.getImageData(0,0,c.width,c.height)};
const shape=(d)=>{const{width:w,height:h,data}=d;let t=h,b=0,l=w,r=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]>128){if(y<t)t=y;if(y>b)b=y;if(x<l)l=x;if(x>r)r=x}return{t,b,l,r}};
const join=(name,a,b)=>{let i=0,u=0,c=0;for(let k=0;k<a.data.length;k+=4){const p=a.data[k+3]>128,q=b.data[k+3]>128;if(p||q)u++;if(p&&q){i++;c+=Math.abs(a.data[k]-b.data[k])+Math.abs(a.data[k+1]-b.data[k+1])+Math.abs(a.data[k+2]-b.data[k+2])}}const A=shape(a),B=shape(b);
T.joins.push({name,y:Math.round(scrollY),overlap:+(i/u).toFixed(4),height:Math.abs((A.b-A.t)-(B.b-B.t)),feet:Math.abs(A.b-B.b),centre:Math.abs(A.l+A.r-B.l-B.r)/2,colour:+(c/i/3).toFixed(1)})};
T.compare=join;T.raster=raster;
const place=(cv)=>{const r=cv.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}};
const pictures={};for(const[n,s]of[['still','/images/mascot/unni-excited-still.webp']]){pictures[n]=new Image();pictures[n].src=s}
const names=new Map();const make=URL.createObjectURL;const real=window.fetch;
window.fetch=async(...a)=>{const r=await real(...a);const m=/show\\/(.+)\\.m4v/.exec(String(a[0]));if(m){const ab=r.arrayBuffer.bind(r);r.arrayBuffer=async()=>{const b=await ab();names.set(b.byteLength,m[1]);return b}}return r};
const clip=new Map();URL.createObjectURL=(b)=>{const u=make.call(URL,b);if(b.type==='video/mp4'&&names.has(b.size))clip.set(u,names.get(b.size));return u};
let video=null;const tex=WebGLRenderingContext.prototype.texImage2D;WebGLRenderingContext.prototype.texImage2D=function(...a){video=a[5];return tex.apply(this,a)};
const draw=WebGLRenderingContext.prototype.drawArrays;WebGLRenderingContext.prototype.drawArrays=function(...a){draw.apply(this,a);const cv=this.canvas,v=video,name=clip.get(v.src);T.draws++;T.clip=name;
const turn=!before||before.name!==name||v.currentTime<before.time-1;const near=v.duration-v.currentTime<.12;
if(!turn&&!near){before={name,time:v.currentTime,cv:null};return}
const copy=document.createElement('canvas');copy.width=cv.width;copy.height=cv.height;copy.getContext('2d').drawImage(cv,0,0);
queueMicrotask(()=>{const m=place(cv),now={name,time:v.currentTime,cv:copy,m};
if(turn){const after=raster(copy,copy.width,copy.height,m);let from;if(!before){const i=document.querySelector('.countdown-unni').getBoundingClientRect();from=raster(pictures.still,pictures.still.naturalWidth,pictures.still.naturalHeight,{x:i.x,y:i.y,w:i.width,h:i.height});join('countdown > '+name,from,after)}
else if((name==='row'||name==='stand')&&before.cv){const at=(q)=>({x:100-(q.name!=='row'?T.sit[0]:0),y:100-(q.name!=='row'?T.sit[1]:0),w:q.cv.width,h:q.cv.height});join(before.name+' > '+name,raster(before.cv,before.cv.width,before.cv.height,at(before)),raster(copy,copy.width,copy.height,at(now)))}
else if(before.cv){from=raster(before.cv,before.cv.width,before.cv.height,before.m);const other=name==='sit'?from:after;if(name==='sit'||before.name==='stand'){const g=document.createElement('canvas');g.width=innerWidth;g.height=innerHeight+200;const q=g.getContext('2d'),b=document.querySelector('.ks-vessel').getBoundingClientRect(),e=T.boat,n=document.querySelector('.unni-show-near');const p=document.createElement('canvas');p.width=g.width;p.height=g.height;p.getContext('2d').putImageData(other,0,0);q.drawImage(e,b.x,b.y+100,b.width,b.height);q.drawImage(p,0,0);q.drawImage(n,b.x,b.y+100,b.width,b.height);const all=q.getImageData(0,0,g.width,g.height);if(name==='sit')from=all;else{join(before.name+' > '+name,from,all);from=null}}if(from)join(before.name+' > '+name,from,after)}else T.joins.push({name:before.name+' > '+name,overlap:0,note:'cut before its last picture'})}
before=now;T.last=now})};
T.sit=[${sit[1]},${sit[2]}];T.boat=new Image();T.boat.src='/images/mascot/show/boat-empty.webp';
let prev=0;const tick=(now)=>{T.y.push([Math.round(now),scrollY,+document.documentElement.classList.contains('unni-is-covered')]);if(prev)T.frames.push(now-prev);prev=now;const f=document.querySelector('.unni-show-figure'),cv=f?.firstElementChild;
if(f&&f.style.visibility==='visible'&&T.clip!=='sit'&&T.clip!=='row'&&T.clip!=='stand'){const s=document.querySelector('.unni-show-shadow').style.transform.match(/translate\\((.+?)px, (.+?)px/);if(s)T.feet.push([Math.round(now),+s[1],+s[2],cv.getBoundingClientRect().height,T.clip])}
requestAnimationFrame(tick)};requestAnimationFrame(tick)})();`;
const site = await serve(dist); const page = await open({ width, height, init });
const stopFilm = folder ? await film(page, folder) : null;
await page.visit(site.url);
await page.say('May I show you', 25000); const startY = await page.eval('scrollY'); await pause(2600);
const from = await page.eval('performance.now()');
await page.click('Yes, please');
await page.say('I can make your visit', 240000); await page.say('Thank you for spending', 180000); await page.until("!document.querySelector('.unni-show-skip,.unni-bubble')"); await pause(3000);
if (stopFilm) console.log('film frames', await stopFilm());
const t = await page.eval('({joins:__t.joins,y:__t.y,feet:__t.feet,frames:__t.frames,left:document.documentElement.className,skip:!!document.querySelector(".unni-show-skip"),boat:getComputedStyle(document.querySelector(".ks-boat")).backgroundImage})');
await page.close(); site.close();
const fails = [];
for (const j of t.joins) { const bad = j.note || j.overlap < LIMIT.overlap || j.height > LIMIT.px || j.feet > LIMIT.px || j.centre > LIMIT.px || j.colour > LIMIT.colour; if (bad) fails.push(j.name);
  console.log(bad ? 'FAIL' : 'ok  ', j.name.padEnd(34), j.note ?? `overlap ${j.overlap}  height ${j.height}px  feet ${j.feet}px  centre ${j.centre}px  colour ${j.colour}`); }
let back = 0, hidden = 0; const y = t.y.filter(([ms]) => ms >= from); for (let i = 1; i < y.length; i++) { const d = y[i - 1][1] - y[i][1]; if (y[i][2]) hidden = Math.max(hidden, d); else back = Math.max(back, d); }
console.log(back > 0.5 ? 'FAIL' : 'ok  ', `page position: ${y.length} frames, ${Math.round(startY)} to ${Math.round(y.at(-1)[1])}, furthest step back ${back.toFixed(1)}px in sight, ${Math.round(hidden)}px behind the umbrella`); if (back > 0.5) fails.push('page went back');
let step = 0, where = ''; for (let i = 1; i < t.feet.length; i++) { const [a, b] = [t.feet[i - 1], t.feet[i]]; const s = Math.hypot(b[1] - a[1], b[2] - a[2]) / height / Math.max(1, (b[0] - a[0]) / 17); if (s > step) { step = s; where = `${a[4]} > ${b[4]}`; } }
console.log(step > LIMIT.step ? 'FAIL' : 'ok  ', `his largest move in one frame: ${(step * 100).toFixed(1)}% of the screen (${where})`); if (step > LIMIT.step) fails.push('he jumped');
const f = t.frames.slice(-3000).sort((a, b) => a - b); console.log('     frame times: median', f[f.length >> 1].toFixed(1), 'ms, 95th', f[Math.floor(f.length * 0.95)].toFixed(1), 'ms, longest', f.at(-1).toFixed(0), 'ms (with this test measuring)');
console.log('     after:', t.left, '| skip button', t.skip, '|', t.boat.slice(-32), '| errors', page.errors.length, page.errors.slice(0, 3));
if (folder) writeFileSync(folder + '/log.json', JSON.stringify(t));
console.log(fails.length ? `FAILED: ${fails.join(', ')}` : `PASSED: ${t.joins.length} changes, all on the same pose`); process.exit(fails.length ? 1 : 0);
