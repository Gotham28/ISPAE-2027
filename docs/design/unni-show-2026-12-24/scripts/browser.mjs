/** Plays the built site in a hidden Chrome. No dependencies: a small file server and the DevTools protocol. */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
export const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.woff2': 'font/woff2' };
export async function serve(dist) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = join(dist, normalize(path));
    try { if (!statSync(file).isFile()) throw 0; } catch { if (extname(path)) return res.writeHead(404).end(); file = join(dist, 'index.html'); }
    const body = readFileSync(file); const type = TYPES[extname(file)] ?? 'application/octet-stream';
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
    if (range) { const a = +range[1], b = range[2] ? +range[2] : body.length - 1; res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${body.length}`, 'content-length': b - a + 1 }); return res.end(body.subarray(a, b + 1)); }
    res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': body.length }); res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}
export async function open({ width, height, reduced = false, init = '' }) {
  const profile = join(tmpdir(), `unni-show-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--disable-extensions', '--mute-audio', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${width},${height}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  let port; for (let i = 0; i < 100 && !port; i++) { try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split(/\s+/)[0]; } catch { await pause(150); } }
  const target = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' }).then((r) => r.json());
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const waiting = new Map(); const on = {}; const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data);
    if (d.id) { const w = waiting.get(d.id); waiting.delete(d.id); if (d.error) w.no(new Error(d.error.message)); else w.ok(d.result); }
    else { on[d.method]?.(d.params); if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' ')); } };
  const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: init });
  const page = { send, on, errors,
    async eval(expression) { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; },
    async until(expression, ms = 20000) { const end = Date.now() + ms; while (Date.now() < end) { if (await page.eval(expression)) return true; await pause(50); } throw new Error(`Never: ${expression}`); },
    /** Presses one of his buttons the moment he says `text`, however busy the computer is. */
    answer: (text, label, ms = 30000) => page.eval(`new Promise((ok,no)=>{const t=setInterval(()=>{const b=document.querySelector('.unni-bubble');if(!b?.innerText.includes(${JSON.stringify(text)}))return;const c=[...document.querySelectorAll('.unni-bubble button')].find(e=>e.textContent===${JSON.stringify(label)});if(!c)return;clearInterval(t);c.click();ok(true)},50);setTimeout(()=>no(new Error('Never asked: '+${JSON.stringify(text)})),${ms})})`),
    async shot(file) { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(file, Buffer.from(r.data, 'base64')); },
    async key(key, code = key, vk = 0) { await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk }); },
    wheel: (deltaY) => send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: width / 2, y: height / 2, deltaX: 0, deltaY }),
    say: (text, ms) => page.until(`document.querySelector('.unni-bubble')?.innerText.includes(${JSON.stringify(text)})`, ms),
    click: (text) => page.eval(`[...document.querySelectorAll('.unni-bubble button, .unni-show-skip')].find(b=>b.textContent===${JSON.stringify(text)}).click()`),
    /** From a fresh visit to the end of the film. `skip`: leave the film after a moment. */
    async visit(url, { skip = true } = {}) {
      await send('Page.navigate', { url }); await page.until("!!document.querySelector('.beach-hero .gold-button')"); await pause(1500);
      if (reduced) return;
      const seen = "(document.documentElement.classList.contains('film-lock')||sessionStorage.getItem('ispae-unni-film-seen')==='1')";
      await page.until(`(()=>{if(!${seen})dispatchEvent(new WheelEvent('wheel',{deltaY:120,bubbles:true,cancelable:true}));return ${seen}})()`, 30000);
      if (skip) { await page.until("!!document.querySelector('.ms-scene.is-showing')||sessionStorage.getItem('ispae-unni-film-seen')==='1'"); await pause(2000); await page.eval("document.querySelector('.ms-skip')?.click()"); }
    },
    async close() { const gone = new Promise((r) => { ws.onclose = r; }); send('Browser.close').catch(() => {}); await Promise.race([gone, pause(4000)]); chrome.kill(); await pause(400); try { rmSync(profile, { recursive: true, force: true }); } catch { /* Windows may still hold it */ } } };
  return page;
}
/** Chrome sends a picture whenever the page changes, with its time. */
export async function film(page, dir, size = {}) {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); const frames = [];
  page.on['Page.screencastFrame'] = ({ data, metadata, sessionId }) => { const f = `${String(frames.length).padStart(5, '0')}.jpg`; writeFileSync(join(dir, f), Buffer.from(data, 'base64')); frames.push([f, metadata.timestamp]); void page.send('Page.screencastFrameAck', { sessionId }); };
  await page.send('Page.startScreencast', { format: 'jpeg', quality: 88, ...size });
  return async () => { await page.send('Page.stopScreencast'); await pause(200);
    writeFileSync(join(dir, 'list.txt'), frames.map(([f, t], i) => `file '${f}'\nduration ${Math.max(0.001, (frames[i + 1]?.[1] ?? t + 0.5) - t).toFixed(4)}`).join('\n') + `\nfile '${frames.at(-1)[0]}'\n`); return frames.length; };
}
