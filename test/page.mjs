// Plays the board in a real browser:  node test/page.mjs [http://localhost:8123/] [folder for pictures]
// Needs Playwright. The title sheet, every act, both input styles, all four real wars, the demo and four challenges.
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url)('playwright');
const [, , url = 'http://localhost:8123/', out, only] = process.argv, bad = []; let done = 0;
const ok = (x, what) => { x ? done++ : bad.push(what); console.log(x ? 'ok  ' : 'FAIL', what); };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const open = async o => { const p = await browser.newPage(o); p.on('pageerror', e => bad.push('error: ' + e.message)); await p.goto(url); await p.waitForFunction(() => window.board?.ready); await p.waitForTimeout(400); if (!o.sheet) { await p.click('#begin'); await p.waitForTimeout(800); } return p; };
const say = p => p.textContent('#say'), snap = (p, n) => out && p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 82 });
const where = (p, c) => p.evaluate(c => { const [x, y] = board.chart.toScreen(board.chart.index.get(c)), r = document.getElementById('ink').getBoundingClientRect(); return [x + r.left, y + r.top]; }, c);
const finish = async (p, act) => { await p.waitForFunction(a => board.act === a, act, { timeout: 20000 }); if (act !== 'later') { await p.waitForFunction(() => board.chart.done || board.chart.tags.size, null, { timeout: 20000 }); await p.evaluate(() => { board.chart.clock = Math.max(board.chart.clock, board.chart.finish || 0); board.chart.wake(); }); } await p.waitForFunction(() => board.chart.tags.size, null, { timeout: 20000 }); await p.waitForTimeout(250); };
const drag = async (p, a, b) => { const [x0, y0] = await where(p, a), [x1, y1] = await where(p, b); await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await p.mouse.move(x1, y1, { steps: 4 }); await p.mouse.up(); };
const tax = async (p, a, b, goods, notches) => { await drag(p, a, b); await p.click(`[data-g=${goods}]`); await p.fill('#rate', String(notches)); await p.click('.go'); };

const parts = {
  async start() {
    for (const [n, o] of [['desk', { viewport: { width: 1440, height: 900 } }], ['small', { viewport: { width: 1024, height: 700 } }], ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }], ['tiny', { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }], ['still', { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }]]) {
      const p = await open({ ...o, sheet: true }); await p.waitForTimeout(3300); await snap(p, 'start-' + n); ok(await p.evaluate(() => { const b = document.getElementById('begin').getBoundingClientRect(); return b.bottom < innerHeight - 60; }), n + ': the start button is on the first screen');
      if (n === 'desk') { await p.click('#show-me'); await p.waitForFunction(() => board.act === 'pays', null, { timeout: 20000 }); ok(true, 'Watch one starts the demo from the title sheet'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok(await say(p) === 'Start a trade war.', 'Escape clears the board'); await p.click('#help'); await p.waitForTimeout(800); ok(await p.isVisible('#begin'), 'the title sheet comes back'); } await p.close();
    }
  },
  async desk() {
    const p = await open({ viewport: { width: 1440, height: 900 } }); ok(await say(p) === 'Start a trade war.', 'opens with one sentence');
    await drag(p, 'USA', 'CHN'); ok(await p.isVisible('#pick'), 'dragging opens the picker'); await snap(p, 'pick'); await p.click('.go');
    await p.waitForFunction(() => /Tap an island/.test(document.getElementById('say').textContent)); await p.mouse.click(...await where(p, 'CHN')); await finish(p, 'pays');
    ok(/^Not China\. America pays 9\d¢/.test(await say(p)), 'a wrong guess is answered: ' + await say(p)); await snap(p, 'pays');
    await p.click('#follow'); await p.waitForTimeout(500); await p.evaluate(() => { board.chart.clock += 2.6; }); await p.waitForTimeout(500); await snap(p, 'follow'); await p.evaluate(() => { board.chart.clock = board.chart.finish; }); await p.waitForTimeout(400); ok(/paid that one/.test(await say(p)), 'one dollar can be followed: ' + (await p.textContent('.chain')));
    await p.click('#hit'); await finish(p, 'pays'); ok(await p.evaluate(() => board.chart.walls.size) === 2, 'they hit back: two walls'); await snap(p, 'back');
    await p.click('[data-act=later]'); await finish(p, 'later'); ok(/^After both hit: .*China/.test(await say(p)), await say(p));
    await p.click('#wipe'); ok(await say(p) === 'Start a trade war.', 'the board clears'); await p.evaluate(() => document.getElementById('more').scrollIntoView()); await p.waitForTimeout(900); await snap(p, 'below'); ok(await p.locator('#past svg').count() > 8, 'the 2018 test is drawn'); await p.close();
  },
  async wars() {
    const p = await open({ viewport: { width: 1280, height: 720 } });
    for (const w of ['trump1', 'india', 'now', 'all']) { await p.click(`[data-war=${w}]`); await finish(p, 'pays'); const s = await say(p); await snap(p, 'war-' + w); await p.click('[data-act=work]'); await finish(p, 'work'); const t = await say(p); await p.click('[data-act=later]'); await finish(p, 'later'); await snap(p, 'war-' + w + '-later'); ok(s && t, `${w}: ${s} | ${t} | ${await say(p)}`); } await p.close();
  },
  async phone() {
    const p = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await snap(p, 'phone');
    await p.touchscreen.tap(...await where(p, 'IND')); ok(await say(p) === 'India taxes…', 'tap one'); await p.touchscreen.tap(...await where(p, 'CHN')); ok(await p.isVisible('#pick'), 'tap two opens the picker'); await p.waitForTimeout(300); await p.waitForTimeout(500); await snap(p, 'phone-pick'); await p.tap('[data-g=phone]'); await p.tap('.go'); await p.waitForTimeout(300); await p.touchscreen.tap(...await where(p, 'IND')); await finish(p, 'pays'); ok(/^Yes\. India/.test(await say(p)), await say(p)); await snap(p, 'phone-pays');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    await p.setViewportSize({ width: 844, height: 600 }); await p.waitForTimeout(700); await snap(p, 'phone-turned'); ok(await p.evaluate(() => { const c = board.chart; return c.kind === 'wide' && c.things.every(t => { const b = c.isl[t.legs.at(-1).to].box; return t.at[0] >= b[0] - 2 && t.at[0] <= b[2] + 2 && t.at[1] >= b[1] - 2 && t.at[1] <= b[3] + 2; }); }), 'turning the phone keeps every dot on its island'); await p.close();
  },
  async dares() {
    const p = await open({ viewport: { width: 1280, height: 800 } }), won = () => p.evaluate(() => JSON.parse(localStorage.getItem('trade-war-board') || '[]')); await p.evaluate(() => { board.run([{ by: 'USA', on: 'CHN', goods: 'car', rate: .05 }]); }); await p.waitForTimeout(200); await p.mouse.click(...await where(p, 'USA')); await finish(p, 'pays'); await p.click('#wipe');
    await p.click('[data-k="1"]'); await tax(p, 'USA', 'CHN', 'all', 10); await finish(p, 'pays'); await p.click('[data-act=work]'); await finish(p, 'work'); ok((await won()).includes(1), 'challenge 2: Australia'); await p.waitForTimeout(2700); ok(/Australian ore/.test(await say(p)), await say(p)); await p.click('#wipe');
    await p.click('[data-k="3"]'); await tax(p, 'IRL', 'CHN', 'all', 5); await finish(p, 'pays'); ok((await won()).includes(3), 'challenge 4: Ireland passes the bill'); await p.click('#wipe');
    await p.click('[data-k="4"]'); await tax(p, 'USA', 'CHN', 'all', 1); await finish(p, 'pays'); await p.click('#hit'); await finish(p, 'pays'); await p.click('[data-act=later]'); await finish(p, 'later'); await p.waitForTimeout(1500); ok((await won()).includes(4), 'challenge 5: a tiny win'); await p.click('#wipe');
    await p.click('[data-k="2"]'); await tax(p, 'USA', 'CHN', 'all', 5); await finish(p, 'pays'); await p.click('[data-act=later]'); await finish(p, 'later'); await p.waitForTimeout(1600); ok((await won()).includes(2), 'challenge 3: Vietnam'); await p.close();
  },
  async demo() {
    const p = await open({ viewport: { width: 1280, height: 720 } }); await p.click('#watch'); const hurry = p.evaluate(() => { window.hurry = setInterval(() => { if (board.chart.done) board.chart.clock = Math.max(board.chart.clock, board.chart.finish); }, 300); }); await hurry;
    const heard = new Set(); for (let k = 0; k < 160; k++) { heard.add(await say(p)); if ([...heard].some(s => /Your turn/.test(s))) break; await p.waitForTimeout(250); } console.log('   ', [...heard].join(' | ')); ok([...heard].some(s => /Your turn/.test(s)), 'the demo plays to the end'); ok([...heard].some(s => /hits back/.test(s)), 'and China hits back'); await p.close();
  },
};
await Promise.all(Object.entries(parts).filter(([k]) => !only || only.split(',').includes(k)).map(([k, f]) => f().catch(e => bad.push(`${k}: ${e.message.split('\n')[0]}`))));
await browser.close(); console.log(`${done} passed, ${bad.length} failed`, bad); process.exit(bad.length ? 1 : 0);
