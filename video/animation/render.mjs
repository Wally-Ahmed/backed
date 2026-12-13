// Frame-step renderer for the Backed motion scenes.
// Usage (from video/): node animation/render.mjs [--only <id>] [--d <seconds>] [--out <dir>]
// Seeks each scene frame by frame in a headless browser and pipes JPEG frames
// straight into one ffmpeg process. No frame files touch the disk.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, rmSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const HERE = dirname(fileURLToPath(import.meta.url));
const VIDEO = resolve(HERE, '..');
const FPS = 30;
const SCENES = ['m_title', 'm_before', 'm_glass', 'm_match', 'm_rentday', 'm_close'];
const DESCRIPTIONS = {
  m_before: 'Before state: 1M+ Bilt Points in about five weeks to three national nonprofits; nothing for your own block; Backed arrives on the block.',
  m_glass: 'Behind the glass: software lane and people lane; member starts a campaign, Backed reviews it (six checks), local sponsor paired, neighbors back it.',
  m_title: 'Title card.',
  m_match: 'The match unlocking as neighbors join: the last supporters arrive, each adds $3 to the sponsor match; the 50th lands the final $3, $150 of $150, a quiet moment of completion. Demo data.',
  m_rentday: 'Vision: a calendar turns to the 1st (Rent Day) month after month; the block\'s campaigns appear. Labeled Vision, not built.',
  m_close: 'Closing card on forest: what is real, simulated and proposed; then the end card: Backed wordmark, give where you live, details in the docs and repo, backed-bilt.netlify.app, public demo, demo mode, eeg/hack @ Bilt HQ, AI disclosure.',
};

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const only = opt('--only');
const forceD = opt('--d') ? parseFloat(opt('--d')) : undefined;
const outDir = resolve(VIDEO, opt('--out') || 'build/motion');
const staleOnly = args.includes('--stale');
const durFile0 = resolve(VIDEO, 'build/durations.json');
const dur0 = existsSync(durFile0) ? JSON.parse(readFileSync(durFile0, 'utf8')) : {};
// scenes in use = the motion ids durations.json lists (leg D writes it from beats.json); all scenes if it lists none
const inUse = SCENES.filter((id) => id in dur0);
let list = only ? [only] : (inUse.length ? inUse : SCENES.filter((id) => id !== 'm_glass'));
if (only && !SCENES.includes(only)) { console.error('unknown scene', only); process.exit(2); }

const durFile = resolve(VIDEO, 'build/durations.json');
const durations = existsSync(durFile) ? JSON.parse(readFileSync(durFile, 'utf8')) : {};
const beatsFile = resolve(VIDEO, 'script/beats.json');
const onscreenFor = {};
if (existsSync(beatsFile) && !args.includes('--no-beats')) {
  try {
    const b = JSON.parse(readFileSync(beatsFile, 'utf8'));
    for (const beat of b.beats || []) {
      const srcs = Array.isArray(beat.visuals) && beat.visuals.length ? beat.visuals.map((v) => v.source) : [beat.source];
      for (const src of srcs) if (SCENES.includes(src)) {
        // per-visual onscreen (onscreen[<scene id>]) wins over the beat's onscreen
        const o = beat.onscreen || {};
        onscreenFor[src] = o[src] && typeof o[src] === 'object' ? o[src] : o;
      }
    }
  } catch (e) { console.warn('beats.json unreadable, using scene defaults:', e.message); }
}

const shaOf = (id) => (onscreenFor[id] ? createHash('sha256').update(JSON.stringify(onscreenFor[id])).digest('hex') : null);
mkdirSync(outDir, { recursive: true });
// --stale: only scenes whose clip is missing, whose length differs from durations.json,
// or whose scene/lib files are newer than the clip
if (staleOnly) {
  const { statSync } = await import('node:fs');
  const man = existsSync(resolve(outDir, 'manifest.json')) ? JSON.parse(readFileSync(resolve(outDir, 'manifest.json'), 'utf8')) : { clips: [] };
  const libM = Math.max(...['lib/timeline.js', 'lib/stage.css'].map((f) => statSync(resolve(HERE, f)).mtimeMs));
  list = list.filter((id) => {
    const mp4 = resolve(outDir, id + '.mp4');
    if (!existsSync(mp4)) return true;
    const clip = man.clips.find((c) => c.id === id);
    const want = durations[id] ? Math.round(durations[id] * FPS) / FPS : null;
    if (!clip || (want && Math.abs(clip.duration - want) > 0.5 / FPS)) return true;
    if ((clip.onscreen_sha256 || null) !== shaOf(id)) return true;
    const srcM = Math.max(libM, statSync(resolve(HERE, 'scenes', id + '.html')).mtimeMs);
    return srcM > statSync(mp4).mtimeMs;
  });
  console.log('stale:', list.join(' ') || '(none)');
}
const exe = process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell';

function encode(outTmp) {
  const ff = spawn('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
    '-r', String(FPS), '-an', '-movflags', '+faststart', outTmp,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  return ff;
}
const write = (stream, buf) => new Promise((res) => {
  if (stream.write(buf)) res(); else stream.once('drain', res);
});

const manifestPath = resolve(outDir, 'manifest.json');
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { clips: [] };

const failures = [];
const browser = list.length ? await chromium.launch({ executablePath: exe }) : null;
let ff = null;
try {
  for (const id of list) {
    const t0 = Date.now();
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    try {
      const onscreen = onscreenFor[id] || null;
      await page.addInitScript((o) => { window.__onscreen = o; }, onscreen);
      const reqD = forceD ?? durations[id];
      const url = pathToFileURL(resolve(HERE, 'scenes', id + '.html')).href + (reqD ? `?d=${reqD}` : '');
      const external = [];
      page.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) external.push(r.url()); });
      await page.goto(url);
      await page.waitForFunction(() => window.__ready === true);
      await page.evaluate(() => document.fonts.ready);
      if (pageErrors.length) throw new Error('page error: ' + pageErrors.join('; '));
      const dur = await page.evaluate(() => window.__duration);
      const events = await page.evaluate(() => window.__events);
      const frames = Math.round(dur * FPS);
      const outFinal = resolve(outDir, id + '.mp4');
      const outTmp = resolve(outDir, id + '.tmp.mp4');
      ff = encode(outTmp);
      ff.stdin.on('error', (e) => console.error('ffmpeg stdin:', e.message));
      const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg exit ' + c)))));
      done.catch(() => {}); // awaited below; this only keeps a kill on the failure path from crashing the process
      for (let f = 0; f < frames; f++) {
        await page.evaluate((t) => window.__seek(t), f / FPS);
        if (pageErrors.length) throw new Error('page error: ' + pageErrors.join('; '));
        const buf = await page.screenshot({ type: 'jpeg', quality: 97 });
        await write(ff.stdin, buf);
      }
      ff.stdin.end();
      await done;
      ff = null;
      renameSync(outTmp, outFinal);
      if (external.length) console.warn(id, 'made network requests:', external);
      const clip = { id, path: relative(VIDEO, outFinal), duration: +(frames / FPS).toFixed(3), description: DESCRIPTIONS[id], events, onscreen_sha256: shaOf(id) };
      manifest.clips = manifest.clips.filter((c) => c.id !== id && (!inUse.length || inUse.includes(c.id)));
      manifest.clips.push(clip);
      manifest.clips.sort((a, b) => SCENES.indexOf(a.id) - SCENES.indexOf(b.id));
      const tmpMan = manifestPath + '.tmp';
      writeFileSync(tmpMan, JSON.stringify(manifest, null, 2) + '\n');
      renameSync(tmpMan, manifestPath);
      console.log(`${id}: ${frames} frames, ${clip.duration}s, text=${onscreen ? 'beats.json' : 'defaults'}, ${((Date.now() - t0) / 1000).toFixed(1)}s render`);
    } catch (e) {
      // the previous clip (if any) stays in place; the half-written temp file is removed below
      failures.push(id);
      console.error(`${id}: FAILED, previous clip kept: ${e.message}`);
      if (ff) { try { ff.kill('SIGKILL'); } catch {} ff = null; }
      const tmp = resolve(outDir, id + '.tmp.mp4');
      if (existsSync(tmp)) rmSync(tmp);
    } finally {
      await page.close().catch(() => {});
    }
  }
} finally {
  if (ff) { try { ff.kill('SIGKILL'); } catch {} }
  for (const id of list) { const tmp = resolve(outDir, id + '.tmp.mp4'); if (existsSync(tmp)) rmSync(tmp); }
  if (browser) await browser.close();
}
if (failures.length) { console.error('failed:', failures.join(' ')); process.exit(1); }
