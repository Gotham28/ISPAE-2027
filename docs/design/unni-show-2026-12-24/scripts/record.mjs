/** A plain screen recording of the tour on the built site. node record.mjs <dist> <width> <height> <folder for frames> <out.mp4> */
import { execFileSync } from 'node:child_process';
import { film, open, pause, serve } from './browser.mjs';
const [dist, w, h, folder, out] = process.argv.slice(2);
const site = await serve(dist); const p = await open({ width: +w, height: +h, init: "sessionStorage.setItem('ispae-intro-seen','1')" });
const loading = p.visit(site.url, { skip: false }); await p.until("document.documentElement.classList.contains('film-lock')", 40000); await loading; await pause(5500);
const stop = await film(p, folder);
await p.say('May I show you', 30000); await pause(3200); await p.click('Yes, please'); const start = Date.now(); await p.say('I can make your visit', 240000); await p.say('Thank you for spending', 180000); await p.until("!document.querySelector('.unni-show-skip,.unni-bubble')"); console.log('from yes to the countdown:', Math.round((Date.now() - start) / 1000), 's'); await pause(3200);
console.log(await stop(), 'pictures'); await p.close(); site.close();
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', 'list.txt', '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '21', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { cwd: folder }); process.exit();
