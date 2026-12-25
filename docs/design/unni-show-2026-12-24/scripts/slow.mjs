/** Frame times through the tour with the processor slowed down. node slow.mjs <dist> <width> <height> <times slower> */
import { open, pause, serve } from './browser.mjs';
const [dist, w, h, rate] = process.argv.slice(2);
const site = await serve(dist); const p = await open({ width: +w, height: +h, init: "sessionStorage.setItem('ispae-intro-seen','1')" });
await p.visit(site.url); await p.say('May I take you'); await pause(2500);
await p.send('Emulation.setCPUThrottlingRate', { rate: +rate });
await p.eval("window.F=[];let q=0;(function f(n){if(q)F.push([n-q,Math.round(scrollY)]);q=n;requestAnimationFrame(f)})(performance.now())");
await p.click('Yes, please'); await p.say('And here we are', 85000);
console.log(`${w}x${h}, ${rate}x slower:`, await p.eval("(()=>{const a=F.map(f=>f[0]).sort((x,y)=>x-y);return 'median '+a[a.length>>1].toFixed(1)+' ms, 95th '+a[a.length*.95|0].toFixed(1)+' ms, 99th '+a[a.length*.99|0].toFixed(1)+' ms, over 100 ms: '+F.filter(f=>f[0]>100).map(f=>Math.round(f[0])+' at '+f[1]).join(', ')})()"));
await p.close(); site.close(); process.exit();
