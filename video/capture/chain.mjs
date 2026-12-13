// Re-records c_pantry, c_give, c_bag, c_funded in ONE continuous demo session so the numbers carry over.
// Usage (from video/): node capture/chain.mjs
import path from 'node:path';
import { launch, newPage, Recorder, moveTo, smoothScrollTo, ensureVisible, click, hold, waitShow, ffprobe, writeManifest, diskFreeGB, VIDEO_DIR } from './lib.mjs';

const SIM = process.env.SIM_URL || 'http://localhost:5275';
const PANTRY = '/campaign/christopher-street-pantry';
const seen = (label, txt) => console.log(`SEEN ${label}: ${txt.replace(/\s+/g, ' ').trim().slice(0, 240)}`);

async function finish(rec, id, description) {
  const res = await rec.stop();
  const p = ffprobe(res.file);
  writeManifest({ id, path: path.relative(VIDEO_DIR, res.file), duration: p.duration, description, server: 'sim', events: rec.events });
  console.log(`DONE ${id} ${p.duration}s ${p.width}x${p.height} ${p.fps} ${p.codec} ${p.pix_fmt}`);
}
function guard() { const g = diskFreeGB(); if (g < 0.8) throw new Error(`disk low: ${g.toFixed(2)} GB`); }

const sponsorLine = (page) => page.getByText(/of \$150 used/).first();
const sponsorText = async (page) => {
  const sec = page.locator('section', { has: page.locator('#bk-sponsor-title') }).first();
  const t = (await sec.count()) ? await sec.innerText() : await page.locator('main').innerText();
  return t.replace(/(\$3\s*)+/g, '[$3 grid] ').replace(/\s+/g, ' ').replace(/^.*?\[\$3 grid\]/, '');
};
const statsText = async (page) => page.locator('main').innerText().then((t) => (t.match(/[\d,]+\s*\/\s*50,000 points[\s\S]{0,60}/) || ['?'])[0]);

const b = await launch();
let rec = null;
try {
  const { page } = await newPage(b);
  // off camera: connect the demo member in this fresh (seed-state) context
  await page.goto(SIM + '/start', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Connect your Bilt account' }).click();
  await page.getByRole('button', { name: /Continue as Demo member/ }).click();
  await page.getByRole('button', { name: 'Send for review' }).waitFor();
  await page.goto(SIM + PANTRY, { waitUntil: 'networkidle' });
  const main0 = await page.locator('main').innerText();
  if (!(main0.includes('34,300') && /49\s*supporters/i.test(main0) && main0.includes('$147'))) throw new Error('not seed state');
  await page.mouse.move(1000, 560); page.__mx = 1000; page.__my = 560;

  // 1. c_pantry
  guard();
  rec = new Recorder(page, 'c_pantry'); await rec.start();
  await hold(rec, 1, 'still');
  seen('pantry top', await statsText(page));
  await hold(rec, 3.2, 'top: 34,300 of 50,000 points, 49 supporters');
  rec.ev('scroll down to sponsor match card');
  const sl = sponsorLine(page);
  const sb = await ensureVisible(page, sl, 1800);
  await moveTo(page, sb.x + sb.width + 30, sb.y + sb.height / 2);
  seen('pantry sponsor', await sl.innerText());
  await hold(rec, 3.5, 'sponsor match card: $147 of $150 used');
  rec.ev('scroll back up to give panel');
  const give = page.locator('main button', { hasText: 'Give 100 points' });
  const gb = await give.boundingBox();
  const sy = await page.evaluate(() => window.scrollY);
  await smoothScrollTo(page, Math.max(0, sy + gb.y - 300), 1500);
  await hold(rec, 1, 'give panel');
  await finish(rec, 'c_pantry', 'Pantry campaign page, demo member connected, seed state: 34,300 of 50,000 points, 49 supporters; scroll to the sponsor match card "$147 of $150 used"; back up to the give panel. Same demo session as c_give, c_bag, c_funded.');
  rec = null;

  // 2. c_give
  guard();
  rec = new Recorder(page, 'c_give'); await rec.start();
  await hold(rec, 1, 'still');
  await click(page, rec, give, 'clicked Give 100 points (1st)', { after: 0.6 });
  const head = page.locator('.bk-confirm-head').first();
  await waitShow(page, head);
  let hb = await ensureVisible(page, head);
  await moveTo(page, hb.x + hb.width + 30, hb.y + hb.height / 2);
  seen('give1 confirmation', await page.locator('.bk-donate').innerText());
  await hold(rec, 3, 'confirmation: 50th neighbor, $3 unlocked, full $150 match unlocked');
  rec.ev('scroll to sponsor line');
  const sb2 = await ensureVisible(page, sponsorLine(page), 1400);
  await moveTo(page, sb2.x + sb2.width + 30, sb2.y + sb2.height / 2);
  seen('give1 sponsor', await sponsorLine(page).innerText());
  seen('give1 stats', await statsText(page));
  await hold(rec, 2.5, 'sponsor line after 1st gift');
  rec.ev('scroll back to give panel');
  await click(page, rec, page.getByRole('button', { name: 'Give again' }), 'clicked Give again', { after: 0.5 });
  await click(page, rec, page.locator('main button', { hasText: 'Give 100 points' }), 'clicked Give 100 points (2nd)', { after: 0.6 });
  await waitShow(page, head);
  hb = await ensureVisible(page, head);
  await moveTo(page, hb.x + hb.width + 30, hb.y + hb.height / 2);
  seen('give2 confirmation', await page.locator('.bk-donate').innerText());
  seen('give2 stats', await statsText(page));
  await hold(rec, 3, 'Thanks for backing this again (no match)');
  await hold(rec, 1, 'still');
  await finish(rec, 'c_give', 'Same session as c_pantry: Give 100 points (50th supporter, $3 unlocked, full $150 match), sponsor line shown, Give again, second gift: "Thanks for backing this again." with no match.');
  rec = null;

  // 3. c_bag
  guard();
  const bag = page.getByRole('button', { name: /Buy the bag/ }).first();
  rec = new Recorder(page, 'c_bag'); await rec.start();
  await hold(rec, 1, 'still');
  await ensureVisible(page, bag, 1400);
  await hold(rec, 1, 'grocery bag offer');
  await click(page, rec, bag, 'clicked Buy the bag, $12');
  const complete = page.getByRole('button', { name: /Complete test purchase/ });
  await waitShow(page, complete);
  await hold(rec, 1.8, 'demo checkout page');
  const urls = [];
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) urls.push(f.url()); });
  await click(page, rec, complete, 'clicked Complete test purchase');
  const ok = page.locator('.bk-verify-ok').first();
  await waitShow(page, ok);
  await rec.frames(10);
  // show the sponsor card and the +$2 line together if they fit, else sponsor line first then +$2
  const sl3 = sponsorLine(page);
  const s3 = await ensureVisible(page, sl3, 1200);
  await moveTo(page, s3.x + s3.width + 30, s3.y + s3.height / 2);
  seen('bag sponsor', await sponsorText(page));
  await hold(rec, 2, 'sponsor card after the bag');
  const ob = await ensureVisible(page, ok, 1000);
  await moveTo(page, ob.x + ob.width + 24, ob.y + ob.height / 2);
  seen('bag verify', await ok.innerText());
  await hold(rec, 3, '+$2 sponsor contribution added');
  const returnUrl = urls.find((u) => u.includes(PANTRY) && u.includes('?'));
  if (!returnUrl) throw new Error('no return url seen');
  rec.ev('opened the return link again');
  await page.goto(returnUrl);
  await rec.frames(15);
  const twice = page.getByText(/already counted/).first();
  await waitShow(page, twice);
  const tb = await ensureVisible(page, twice);
  await moveTo(page, tb.x + tb.width + 24, tb.y + tb.height / 2);
  seen('bag repeat', await twice.innerText());
  seen('bag sponsor after repeat', await sponsorText(page));
  await hold(rec, 2.5, 'already counted, nothing added twice');
  await hold(rec, 1, 'still');
  await finish(rec, 'c_bag', 'Same session as c_give: Buy the $12 bag via the labeled demo checkout, "+$2 sponsor contribution added", sponsor card after the purchase, reopen the return link: "already counted".');
  rec = null;

  // 4. c_funded
  guard();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  rec = new Recorder(page, 'c_funded'); await rec.start();
  await hold(rec, 1, 'still');
  await click(page, rec, page.locator('header').getByRole('link', { name: 'Discover' }), 'clicked Discover');
  const pcard = page.locator('main a[href="/campaign/christopher-street-pantry"]').first();
  await waitShow(page, pcard);
  const pc = await ensureVisible(page, pcard, 1600);
  await moveTo(page, pc.x + pc.width * 0.8, pc.y + pc.height * 0.35);
  seen('discover pantry card', await pcard.innerText());
  await hold(rec, 2, 'pantry card on Discover with updated numbers');
  await click(page, rec, page.locator('main a[href="/campaign/carmine-shelter-meals"]').getByText(/See where it went/).first(), 'opened funded campaign (See where it went)');
  const fu = page.getByText(/Funds used/).first();
  await waitShow(page, fu);
  await rec.frames(10);
  const fb = await ensureVisible(page, fu, 1200);
  await moveTo(page, fb.x + Math.min(fb.width, 500) + 30, fb.y + fb.height / 2);
  seen('funds used', await fu.innerText());
  await hold(rec, 4, 'Funds used proof (seeded demo data)');
  await hold(rec, 1, 'still');
  await finish(rec, 'c_funded', 'Same session as c_bag: Discover with the pantry card updated, then "See where it went" to the funded Carmine Street Shelter campaign with the seeded "Funds used" proof (demo data).');
  rec = null;
} catch (e) {
  console.log('FAIL ' + (rec ? rec.id : 'setup') + ': ' + e.message.split('\n')[0]);
  Recorder.abortAll();
  process.exitCode = 1;
} finally {
  await b.close();
}
console.log('disk GB', diskFreeGB().toFixed(2));
process.exit(process.exitCode || 0);
