// Capture harness helpers: CDP screencast -> one ffmpeg process (constant 30 fps), visible cursor, eased input.
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell';
export const FPS = 30;
export const VIDEO_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const OUT_DIR = path.join(VIDEO_DIR, 'build', 'capture');

const CURSOR_INIT = `(() => {
  if (window.__bkCursor) return; window.__bkCursor = true;
  const mk = () => {
    if (!document.body) { requestAnimationFrame(mk); return; }
    const st = document.createElement('style');
    st.textContent = '#__cur{position:fixed;left:0;top:0;width:24px;height:24px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);will-change:transform}' +
      '#__cur svg{display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}' +
      '.__rip{position:fixed;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;border:3px solid rgba(214,163,44,.95);background:rgba(214,163,44,.25);z-index:2147483646;pointer-events:none;animation:__rip .55s ease-out forwards}' +
      '@keyframes __rip{from{transform:scale(.3);opacity:1}to{transform:scale(1.6);opacity:0}}';
    document.head.appendChild(st);
    const c = document.createElement('div'); c.id = '__cur';
    c.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M3 2 L3 19 L7.6 14.8 L10.6 21.4 L13.4 20.2 L10.5 13.8 L16.8 13.8 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(c);
    const place = (x, y) => { c.style.transform = 'translate(' + (x - 3) + 'px,' + (y - 2) + 'px)'; try { sessionStorage.setItem('__curpos', x + ',' + y); } catch (e) {} };
    try { const p = sessionStorage.getItem('__curpos'); if (p) { const [x, y] = p.split(',').map(Number); place(x, y); } } catch (e) {}
    window.__place = place;
    document.addEventListener('mousemove', (e) => place(e.clientX, e.clientY), true);
    document.addEventListener('mousedown', (e) => { const r = document.createElement('div'); r.className = '__rip'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 600); }, true);
  };
  mk();
})();`;

export async function launch() {
  const browser = await chromium.launch({ executablePath: EXE });
  return browser;
}

export async function newPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
  await ctx.addInitScript(CURSOR_INIT);
  const page = await ctx.newPage();
  page.__mx = 640; page.__my = 400;
  return { ctx, page };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function diskFreeGB() {
  const out = execFileSync('df', ['-k', '/']).toString().trim().split('\n').pop().split(/\s+/);
  return Number(out[3]) / 1024 / 1024;
}

// Virtual-time recorder: every video frame is an explicit, serial capture of the current viewport at 1920x1080
// (clip scale 1.5 at the current scroll offset), so smooth motion never depends on capture speed.
export class Recorder {
  static live = new Set();
  constructor(page, id) { this.page = page; this.id = id; this.events = []; this.n = 0; }
  async start() {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    this.file = path.join(OUT_DIR, this.id + '.mp4');
    this.tmp = path.join(OUT_DIR, '.' + this.id + '.' + process.pid + '.partial.mp4');
    Recorder.live.add(this);
    this.ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-vf', 'scale=1920:1080:in_range=pc:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-r', String(FPS), '-an', '-movflags', '+faststart', '-f', 'mp4', this.tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
    this.ffDone = new Promise((res, rej) => this.ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg exit ' + c)))));
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.page.__rec = this;
  }
  async grab() {
    const m = await this.cdp.send('Page.getLayoutMetrics');
    const v = m.cssVisualViewport;
    const r = await this.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, clip: { x: v.pageX, y: v.pageY, width: 1280, height: 720, scale: 1.5 } });
    return Buffer.from(r.data, 'base64');
  }
  async write(buf) {
    if (!this.ff.stdin.write(buf)) await new Promise((r) => this.ff.stdin.once('drain', r));
    this.n++; this.last = buf;
  }
  /** capture one fresh frame */
  async frame() {
    let buf;
    try { buf = await this.grab(); } catch (e) { buf = this.last; if (!buf) throw e; }
    await this.write(buf);
  }
  /** n frames: fresh captures for the first `live` frames, then repeats of the last */
  async frames(n, live = 18) { for (let i = 0; i < n; i++) { if (i < live || !this.last) await this.frame(); else await this.write(this.last); } }
  abort() { try { this.ff.kill('SIGKILL'); } catch {} try { fs.unlinkSync(this.tmp); } catch {} Recorder.live.delete(this); }
  static abortAll() { for (const r of [...Recorder.live]) r.abort(); }
  t() { return Math.round((this.n / FPS) * 100) / 100; }
  ev(label) { this.events.push({ t: this.t(), label }); }
  async stop() {
    this.page.__rec = null;
    await this.cdp.detach().catch(() => {});
    this.ff.stdin.end();
    await this.ffDone;
    Recorder.live.delete(this);
    fs.renameSync(this.tmp, this.file);
    return { file: this.file, frames: this.n };
  }
}

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

const rec = (page) => page.__rec;
const tick = async (page, n = 1) => { const r = rec(page); if (r) await r.frames(n, n); else await sleep(n * 33); };

export async function moveTo(page, x, y, ms) {
  const sx = page.__mx, sy = page.__my;
  const dist = Math.hypot(x - sx, y - sy);
  const dur = ms ?? Math.min(900, Math.max(400, dist * 1.3));
  const steps = Math.max(10, Math.round((dur / 1000) * FPS));
  for (let i = 1; i <= steps; i++) {
    const k = ease(i / steps);
    await page.mouse.move(sx + (x - sx) * k, sy + (y - sy) * k);
    await tick(page);
  }
  page.__mx = x; page.__my = y;
}

export async function smoothScrollTo(page, y, ms = 900) {
  const { s, max } = await page.evaluate(() => ({ s: window.scrollY, max: document.documentElement.scrollHeight - innerHeight }));
  const target = Math.max(0, Math.min(y, max));
  const steps = Math.max(1, Math.round((ms / 1000) * FPS));
  for (let i = 1; i <= steps; i++) {
    const yy = Math.round(s + (target - s) * ease(i / steps));
    await page.evaluate((yy) => window.scrollTo({ top: yy, behavior: 'instant' }), yy);
    await tick(page);
  }
}

/** Bring a locator into view smoothly (centered) if it is not fully visible. */
export async function ensureVisible(page, loc, ms = 800) {
  await loc.waitFor({ state: 'visible' });
  const box = await loc.boundingBox();
  if (box.y < 80 || box.y + box.height > 690) {
    const sy = await page.evaluate(() => window.scrollY);
    await smoothScrollTo(page, sy + box.y + box.height / 2 - 380, ms);
    await tick(page, 3);
  }
  return loc.boundingBox();
}

export async function click(page, r, loc, label, { after = 0.5 } = {}) {
  const box = await ensureVisible(page, loc);
  await moveTo(page, box.x + box.width / 2, box.y + box.height / 2);
  await tick(page, 5);
  r && r.ev(label);
  await page.mouse.down(); await tick(page, 2); await page.mouse.up();
  await tick(page, Math.round(after * FPS));
}

export async function type(page, r, loc, text, label, { clear = false } = {}) {
  await click(page, null, loc, 'focus', { after: 0.25 });
  if (clear) { await page.keyboard.press('Meta+A'); await tick(page, 4); await page.keyboard.press('Backspace'); await tick(page, 6); }
  r && r.ev(label);
  for (const ch of text) { await page.keyboard.type(ch); await tick(page, 2 + (Math.random() < 0.4 ? 1 : 0)); }
  await tick(page, 6);
}

export async function hold(r, sec, label) {
  if (label) r.ev('hold: ' + label);
  await r.frames(Math.round(sec * FPS));
}

/** keep capturing until the locator is visible (max ~6 s of real time) */
export async function waitShow(page, loc, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await loc.first().isVisible().catch(() => false)) return true;
    await tick(page);
  }
  throw new Error('not visible: ' + loc);
}

export function ffprobe(file) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate,codec_name,pix_fmt:format=duration', '-of', 'json', file]).toString());
  const s = j.streams[0];
  return { width: s.width, height: s.height, fps: s.r_frame_rate, codec: s.codec_name, pix_fmt: s.pix_fmt, duration: Number(Number(j.format.duration).toFixed(2)) };
}

export function writeManifest(entry) {
  const mf = path.join(OUT_DIR, 'manifest.json');
  let m = { clips: [] };
  try { m = JSON.parse(fs.readFileSync(mf, 'utf8')); } catch {}
  const order = ['c_discover', 'c_start', 'c_review', 'c_pantry', 'c_give', 'c_bag', 'c_calc', 'c_whop', 'c_funded'];
  m.clips = m.clips.filter((c) => c.id !== entry.id).concat([entry]).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const tmp = mf + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(m, null, 2)); fs.renameSync(tmp, mf);
}
