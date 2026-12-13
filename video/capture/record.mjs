// Records the nine demo clips. Usage: node capture/record.mjs [--only c_give[,c_bag]]
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, Recorder, moveTo, smoothScrollTo, ensureVisible, click, type, hold, waitShow, ffprobe, writeManifest, diskFreeGB, VIDEO_DIR, sleep } from './lib.mjs';

const SIM = process.env.SIM_URL || 'http://localhost:5275';
const LIVE = 'http://localhost:45454';
const PANTRY = '/campaign/christopher-street-pantry';
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const want = (id) => !only || only.includes(id);

async function connectDemo(page) {
  await page.goto(SIM + '/start', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Connect your Bilt account' }).click();
  await page.getByRole('button', { name: /Continue as Demo member/ }).click();
  await page.getByRole('button', { name: 'Send for review' }).waitFor();
}

async function checkPantry(page) {
  const txt = await page.locator('main').innerText();
  const ok = txt.includes('34,300') && /49\s*supporters/i.test(txt) && txt.includes('$147');
  if (!ok) throw new Error('pantry seed state not 34,300 / 49 / $147');
}

async function finish(rec, id, description, server) {
  const res = await rec.stop();
  const p = ffprobe(res.file);
  const entry = { id, path: path.relative(VIDEO_DIR, res.file), duration: p.duration, description, server, events: rec.events };
  writeManifest(entry);
  console.log(`DONE ${id} ${p.duration}s ${p.width}x${p.height} ${p.fps} ${p.codec} ${p.pix_fmt}`);
}

function diskGuard() {
  const g = diskFreeGB();
  if (g < 0.8) throw new Error(`disk low: ${g.toFixed(2)} GB free`);
}

const clips = {
  async c_discover(b) {
    const { page } = await newPage(b);
    await page.goto(SIM + '/', { waitUntil: 'networkidle' });
    await page.mouse.move(980, 420); page.__mx = 980; page.__my = 420;
    const r = new Recorder(page, 'c_discover'); await r.start();
    await hold(r, 1, 'still');
    await hold(r, 2.5, 'Discover hero with Demo data badge');
    r.ev('scroll down to campaigns');
    await smoothScrollTo(page, 560, 2600);
    await hold(r, 1.5, 'first row of campaigns');
    r.ev('scroll down to second row');
    await smoothScrollTo(page, 1000, 2400);
    await hold(r, 2, 'second row incl. funded card');
    r.ev('scroll back up');
    await smoothScrollTo(page, 0, 2600);
    await hold(r, 1, 'still');
    await finish(r, 'c_discover', 'Discover page: hero, "Demo data" and "Bilt: demo stub" header badges, six campaign cards, slow scroll down and back up.', 'sim');
  },

  async c_start_review(b) {
    const { page } = await newPage(b);
    await page.goto(SIM + '/', { waitUntil: 'networkidle' });
    await page.mouse.move(900, 300); page.__mx = 900; page.__my = 300;
    if (want('c_start')) {
      const r = new Recorder(page, 'c_start'); await r.start();
      await hold(r, 1, 'still');
      await click(page, r, page.locator('header').getByRole('link', { name: 'Start a campaign' }), 'clicked Start a campaign');
      await waitShow(page, page.getByRole('button', { name: 'Connect your Bilt account' }));
      await hold(r, 1.2, 'connect prompt');
      await click(page, r, page.getByRole('button', { name: 'Connect your Bilt account' }), 'clicked Connect your Bilt account');
      await waitShow(page, page.getByRole('button', { name: /Continue as Demo member/ }));
      await hold(r, 1.5, 'labeled demo stub sign-in page');
      await click(page, r, page.getByRole('button', { name: /Continue as Demo member/ }), 'clicked Continue as Demo member');
      await waitShow(page, page.locator('[name=title]'));
      await hold(r, 1.2, 'connected, form shown');
      await type(page, r, page.locator('[name=title]'), 'Stock the Christopher Street Pantry for the Holidays', 'typed Title');
      await page.locator('[name=category]').selectOption({ label: 'Food banks and pantries' });
      await type(page, r, page.locator('[name=neighborhood]'), 'West Village', 'typed Neighborhood West Village', { clear: true });
      await type(page, r, page.locator('[name=goalPoints]'), '75000', 'typed Goal in points 75000 (over cap)');
      await waitShow(page, page.getByText('Campaigns are capped at 50,000 points'));
      const sb = page.getByRole('button', { name: 'Send for review' });
      const box = await ensureVisible(page, sb);
      await moveTo(page, box.x + box.width / 2, box.y + box.height / 2);
      r.ev('clicked Send for review (button disabled, over cap)');
      await page.mouse.down(); await r.frames(2); await page.mouse.up();
      const err = await page.getByText('Campaigns are capped at 50,000 points').boundingBox();
      await moveTo(page, err.x + err.width + 30, err.y + err.height / 2);
      await hold(r, 2.2, 'block message: Campaigns are capped at 50,000 points');
      await type(page, r, page.locator('[name=goalPoints]'), '50000', 'changed Goal in points to 50000', { clear: true });
      await type(page, r, page.locator('[name=paysFor]'), 'Holiday grocery bags for neighbors on our block.', 'typed What the money pays for');
      await type(page, r, page.locator('[name=payee]'), 'Christopher Street Pantry', 'typed Payee');
      await click(page, r, page.getByRole('button', { name: 'Send for review' }), 'clicked Send for review');
      await waitShow(page, page.getByText('Pending review'));
      const pr = await page.getByText('Pending review').first().boundingBox();
      await smoothScrollTo(page, 0, 700);
      await hold(r, 3, 'Pending review with banner: Every campaign is reviewed before it goes live');
      await hold(r, 1, 'still');
      await finish(r, 'c_start', 'Start a campaign: connect prompt, labeled demo stub sign-in ("Continue as Demo member"), goal over 50,000 blocked inline, valid goal, Send for review, Pending review.', 'sim');
    }
    if (want('c_review')) {
      if (!want('c_start')) throw new Error('c_review needs c_start in the same run (use --only c_start,c_review)');
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      const r = new Recorder(page, 'c_review'); await r.start();
      await hold(r, 1, 'still');
      await click(page, r, page.locator('header').getByRole('link', { name: /Reviewer view/ }), 'clicked Reviewer view');
      const item = page.locator('main').getByText('Stock the Christopher Street Pantry for the Holidays').first();
      await waitShow(page, item);
      await hold(r, 1, 'review queue');
      await click(page, r, item, 'opened the new campaign');
      const approve = page.getByRole('button', { name: /^Approve/ });
      await waitShow(page, approve);
      const ab = await ensureVisible(page, approve);
      await moveTo(page, ab.x + ab.width / 2, ab.y + ab.height / 2);
      await hold(r, 1.5, 'Approve locked');
      const boxes = page.locator('main input[type=checkbox]');
      const n = await boxes.count();
      for (let i = 0; i < n; i++) {
        await click(page, r, boxes.nth(i), `ticked check ${i + 1} of ${n}`, { after: 0.35 });
      }
      await hold(r, 0.6);
      await click(page, r, page.getByRole('button', { name: /^Approve/ }), 'clicked Approve', { after: 0.4 });
      await waitShow(page, page.getByText(/Approved/).first());
      const conf = page.getByText(/Approved and published to Discover/).first();
      const cfb = await ensureVisible(page, conf, 700);
      await moveTo(page, cfb.x + cfb.width + 40, cfb.y + cfb.height / 2);
      await hold(r, 3, 'approved confirmation: Approved and published to Discover');
      await hold(r, 1, 'still');
      await finish(r, 'c_review', 'Reviewer view: open the new pantry campaign, Approve locked, tick the six checks, Approve, ends on "Approved and published to Discover" (no Discover shot, to avoid two identical cards).', 'sim');
    }
  },

  async c_pantry(b) {
    const { page } = await newPage(b);
    await connectDemo(page);
    await page.goto(SIM + PANTRY, { waitUntil: 'networkidle' });
    await checkPantry(page);
    await page.mouse.move(1000, 600); page.__mx = 1000; page.__my = 600;
    const r = new Recorder(page, 'c_pantry'); await r.start();
    await hold(r, 1, 'still');
    await hold(r, 2.5, 'pantry title and numbers');
    r.ev('small scroll');
    await smoothScrollTo(page, 260, 1800);
    await hold(r, 3, 'progress, supporters, sponsor match');
    await smoothScrollTo(page, 0, 1500);
    await hold(r, 1, 'still');
    await finish(r, 'c_pantry', 'Pantry campaign page (demo member connected): 34,300 of 50,000 points, 49 supporters, sponsor match $147 of $150.', 'sim');
  },

  async c_give(b) {
    const { page } = await newPage(b);
    await connectDemo(page);
    await page.goto(SIM + PANTRY, { waitUntil: 'networkidle' });
    await checkPantry(page);
    const give = page.locator('main button', { hasText: 'Give 100 points' });
    await give.waitFor();
    await give.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.mouse.move(900, 200); page.__mx = 900; page.__my = 200;
    const r = new Recorder(page, 'c_give'); await r.start();
    await hold(r, 1, 'still');
    await hold(r, 1.5, 'before giving');
    await click(page, r, give, 'clicked Give 100 points (1st)', { after: 0.6 });
    { const h = page.locator('.bk-confirm-head').first(); await waitShow(page, h); const hb = await ensureVisible(page, h); await moveTo(page, hb.x + hb.width + 30, hb.y + hb.height / 2); }
    await hold(r, 4, 'confirmation: 50th supporter, $3 unlocked, $150 of $150');
    await click(page, r, page.getByRole('button', { name: 'Give again' }), 'clicked Give again', { after: 0.5 });
    await click(page, r, page.locator('main button', { hasText: 'Give 100 points' }), 'clicked Give 100 points (2nd)', { after: 0.6 });
    const head = page.locator('.bk-confirm-head').first();
    await waitShow(page, head);
    const hb = await ensureVisible(page, head);
    await moveTo(page, hb.x + hb.width + 30, hb.y + hb.height / 2);
    await hold(r, 3, 'second confirmation: no match');
    await hold(r, 1, 'still');
    await finish(r, 'c_give', 'Give 100 points twice on the pantry campaign: first gift is the 50th supporter and unlocks $3 ($150 of $150); second gift gets no match.', 'sim');
  },

  async c_bag(b) {
    const { page } = await newPage(b);
    await connectDemo(page);
    await page.goto(SIM + PANTRY, { waitUntil: 'networkidle' });
    await checkPantry(page);
    const bag = page.getByRole('button', { name: /Buy the bag/ }).or(page.getByRole('link', { name: /Buy the bag/ })).first();
    await bag.waitFor();
    await bag.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.mouse.move(900, 200); page.__mx = 900; page.__my = 200;
    const r = new Recorder(page, 'c_bag'); await r.start();
    await hold(r, 1, 'still');
    await hold(r, 1.2, 'grocery bag offer');
    await click(page, r, bag, 'clicked Buy the bag, $12');
    const complete = page.getByRole('button', { name: /Complete test purchase/ });
    await waitShow(page, complete);
    await hold(r, 1.8, 'demo checkout page');
    const checkoutUrl = page.url();
    const seen = [];
    page.on('framenavigated', (f) => { if (f === page.mainFrame()) seen.push(f.url()); });
    await click(page, r, complete, 'clicked Complete test purchase');
    await page.waitForURL((u) => u.toString() !== checkoutUrl, { timeout: 8000 }).catch(() => {});
    await r.frames(20);
    const plus = page.locator('.bk-verify-ok').first();
    await waitShow(page, plus);
    const pb = await ensureVisible(page, plus);
    await moveTo(page, pb.x + pb.width + 24, pb.y + pb.height / 2);
    await hold(r, 3, '+$2 credited');
    const returnUrl = seen.find((u) => u.includes(PANTRY) && u.includes('?')) || page.url();
    console.log('bag return url has query:', returnUrl.includes('?'));
    fs.writeFileSync(path.join(process.env.LEGA_SCRATCH || '/tmp', 'bag-return-url.txt'), returnUrl);
    r.ev('opened the return link again');
    await page.goto(returnUrl);
    await r.frames(20);
    const twice = page.getByText(/already counted/).first();
    await waitShow(page, twice);
    const tb = await ensureVisible(page, twice);
    await moveTo(page, tb.x + tb.width + 24, tb.y + tb.height / 2);
    await hold(r, 2.2, 'nothing added twice');
    await hold(r, 1, 'still');
    await finish(r, 'c_bag', 'Buy the $12 grocery bag via the labeled demo checkout ("Complete test purchase"); campaign shows +$2 once; reopening the return link adds nothing twice.', 'sim');
  },

  async c_calc(b) {
    const { page } = await newPage(b);
    await page.goto(SIM + '/sponsor', { waitUntil: 'networkidle' });
    // Off camera: the real read-only Whop check with the owner username unlocks the calculator on the simulator server.
    await page.getByLabel(/Whop username/).fill('wallydev');
    await page.getByRole('button', { name: 'Check my membership' }).click();
    const slider = page.getByRole('slider').first();
    await slider.waitFor({ timeout: 15000 });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.mouse.move(700, 250); page.__mx = 700; page.__my = 250;
    const r = new Recorder(page, 'c_calc'); await r.start();
    await hold(r, 1, 'still');
    const tile = page.locator('.bk-sponsor-tile').first();
    const tb = await ensureVisible(page, tile, 1200);
    await moveTo(page, tb.x + tb.width / 2, tb.y + tb.height + 20);
    await hold(r, 4, 'tiles: $250 cost, $30 profit, 12% return, break-even 32');
    const match = page.getByRole('slider', { name: /Match per new supporter/ }).or(page.locator('input[type=range]').first()).first();
    const sb = await ensureVisible(page, match);
    const val = Number(await match.inputValue()); const min = Number(await match.getAttribute('min')); const max = Number(await match.getAttribute('max'));
    const xAt = (v) => sb.x + 8 + (sb.width - 16) * (v - min) / (max - min);
    const y = sb.y + sb.height / 2;
    await moveTo(page, xAt(val), y);
    await hold(r, 1, 'cursor on Match per new supporter slider');
    r.ev('dragging Match per new supporter up');
    await page.mouse.down();
    let v = val; let red = false;
    while (v < max && !red) {
      v += 0.25;
      await page.mouse.move(xAt(v), y); page.__mx = xAt(v); page.__my = y;
      await r.frames(5);
      red = (await page.locator('.bk-sponsor-tile-bad').count()) > 0;
    }
    for (let i = 0; i < 4 && v < max; i++) { v += 0.25; await page.mouse.move(xAt(v), y); page.__mx = xAt(v); await r.frames(5); }
    await page.mouse.up();
    r.ev(red ? 'result turned red' : 'reached max (no red)');
    const bad = page.locator('.bk-sponsor-tile-bad').first();
    if (red) { const bb = await bad.boundingBox(); if (bb && (bb.y < 80 || bb.y > 690)) await ensureVisible(page, bad); }
    await hold(r, 3.5, 'red result');
    await hold(r, 1, 'still');
    await finish(r, 'c_calc', 'Sponsor view calculator (unlocked off camera by the real read-only Whop check for "wallydev" on the simulator server): tiles at default illustrative assumptions, then Match per new supporter raised until the result turns red.', 'sim');
  },

  async c_whop(b) {
    const { page } = await newPage(b);
    await page.goto(LIVE + '/sponsor', { waitUntil: 'networkidle' });
    const input = page.getByLabel(/Whop username/);
    if (!(await input.isVisible().catch(() => false))) throw new Error('45454 /sponsor shows no Whop username box (sign-in?) - stopping');
    await page.mouse.move(800, 250); page.__mx = 800; page.__my = 250;
    const r = new Recorder(page, 'c_whop'); await r.start();
    await hold(r, 1, 'still');
    await hold(r, 1.2, 'Backed Partners upsell');
    await type(page, r, input, 'whop', 'typed whop');
    await click(page, r, page.getByRole('button', { name: 'Check my membership' }), 'pressed Check (whop)');
    await r.frames(30);
    const ub = await ensureVisible(page, page.getByRole('heading', { name: /Unlock the sponsor impact calculator/ }));
    await moveTo(page, ub.x + ub.width + 40, ub.y + 20);
    await hold(r, 3, 'not a member: Backed Partners upsell');
    await type(page, r, input, 'wallydev', 'typed wallydev', { clear: true });
    await click(page, r, page.getByRole('button', { name: 'Check my membership' }), 'pressed Check (wallydev)');
    await waitShow(page, page.getByText(/Checked with Whop/), 15000);
    await r.frames(10);
    const cw = await ensureVisible(page, page.getByText(/Checked with Whop/).first());
    await moveTo(page, cw.x + cw.width + 30, cw.y + cw.height / 2);
    await hold(r, 3, 'unlocked calculator, Checked with Whop');
    await hold(r, 1, 'still');
    await finish(r, 'c_whop', 'LIVE read-only Whop access check on localhost:45454 /sponsor: "whop" (real non-member) gets the Backed Partners upsell; "wallydev" (owner) unlocks the calculator, "Checked with Whop".', '45454');
  },

  async c_funded(b) {
    const { page } = await newPage(b);
    await page.goto(SIM + '/', { waitUntil: 'networkidle' });
    const card = page.locator('a[href="/campaign/carmine-shelter-meals"]').first();
    await card.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.mouse.move(700, 300); page.__mx = 700; page.__my = 300;
    const r = new Recorder(page, 'c_funded'); await r.start();
    await hold(r, 1, 'still');
    await hold(r, 0.8, 'funded card on Discover');
    await click(page, r, page.getByRole('link', { name: /See where it went/ }).or(card).first(), 'opened funded campaign (See where it went)');
    const fu = page.getByText(/Funds used/).first();
    await waitShow(page, fu);
    await r.frames(10);
    const fb = await ensureVisible(page, fu, 1200);
    await moveTo(page, fb.x + Math.min(fb.width, 500) + 30, fb.y + fb.height / 2);
    await hold(r, 4, 'Funds used proof (seeded demo data)');
    await hold(r, 1, 'still');
    await finish(r, 'c_funded', 'Funded campaign "Warm Meals for the Carmine Street Shelter" opened from Discover, showing the seeded "Funds used" proof (demo data).', 'sim');
  },
};

const plan = [
  ['c_discover', clips.c_discover],
  ['c_start', clips.c_start_review],
  ['c_pantry', clips.c_pantry],
  ['c_give', clips.c_give],
  ['c_bag', clips.c_bag],
  ['c_calc', clips.c_calc],
  ['c_whop', clips.c_whop],
  ['c_funded', clips.c_funded],
];
const failed = [];
for (const [id, fn] of plan) {
  const ids = id === 'c_start' ? ['c_start', 'c_review'] : [id];
  if (!ids.some(want)) continue;
  diskGuard();
  for (let attempt = 1; attempt <= 2; attempt++) {
    const b = await launch();
    try { await fn(b); break; }
    catch (e) { Recorder.abortAll(); console.log(`FAIL ${id} attempt ${attempt}: ${e.message.split('\n')[0]}`); if (attempt === 2) failed.push(id); }
    finally { await b.close(); }
  }
}
console.log('failed:', failed.join(',') || 'none', 'disk GB', diskFreeGB().toFixed(2));
process.exit(failed.length ? 1 : 0);
