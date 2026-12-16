// npm install --prefix /tmp/qwaketf-browser playwright@1.56.1
// NODE_PATH=/tmp/qwaketf-browser/node_modules node tools/browser-check.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/QwakeTF\//, '');
  const file = path.resolve(root, name);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wav': 'audio/wav' };
  try { res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file)); }
  catch { res.writeHead(404); res.end(); }
});
(async () => {
  let browser;
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    browser = await chromium.launch({ executablePath: process.env.QWAKE_CHROMIUM || undefined, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const cases = [
      ['file', pathToFileURL(path.join(root, 'index.html')).href],
      ['http', `http://127.0.0.1:${server.address().port}/QwakeTF/index.html`],
    ];
    fs.mkdirSync(path.join(root, 'test-results'), { recursive: true });
    for (const [name, url] of cases) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await page.addInitScript(() => { let seed = 0x51ade; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); });
      const errors = []; const requests = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
      page.on('console', m => { if (/model failed|sprite failed|texture missing|sound failed/.test(m.text())) errors.push(m.text()); });
      page.on('request', r => requests.push(r.url()));
      await page.goto(url, { waitUntil: 'load' });
      await page.getByRole('button', { name: 'Single Player', exact: true }).waitFor({ timeout: 120000 });
      if (name === 'file') {
        assert(page.url().endsWith('/dist/QwakeTF-standalone.html'));
        assert(!requests.some(u => /^https?:/.test(u)), 'Disk play must work offline');
      } else assert.equal(page.url(), url);
      // Exercise new-match teardown and map switching without a page refresh.
      for (const mapId of ['2fort', '2fort', 'well', '2fort']) {
        await page.getByRole('button', { name: 'Single Player', exact: true }).click();
        await page.locator('#sp-map').selectOption(mapId);
        await page.locator('#sp-team').selectOption('0');
        await page.locator('#sp-allies').selectOption('0');
        await page.locator('#sp-enemies').selectOption('0');
        await page.getByRole('button', { name: 'Start match', exact: true }).click();
        await page.waitForFunction(id => window.qtf.game && window.qtf.mapId === id && window.qtf.state === 'playing', mapId, { timeout: 120000 });
        await page.waitForTimeout(300);
        const result = await page.evaluate(() => {
          const app = window.qtf, g = app.game;
          app.paused = true;
          const doorCount = g.world.movers.length;
          // Observe the gameplay symptom: a red scout must actually leave spawn.
          app.runCommand('addbot red scout');
          let leftSpawn = false;
          for (let i = 0; i < 60 * 12; i++) {
            g.step(1 / 60); g.events.length = 0;
            const p = g.players.find(p => p.bot);
            if (!p.dead && (app.mapId === '2fort' ? p.origin[0] < 790 : p.origin[1] > -704)) leftSpawn = true;
          }
          return { doorCount, expected: g.doors.length, leftSpawn };
        });
        assert.equal(result.doorCount, result.expected, `${name}/${mapId}: stale door colliders`);
        assert(result.leftSpawn, `${name}/${mapId}: red bot trapped in base`);
        await page.evaluate(() => { const a = window.qtf; a.paused = false; });
        await page.keyboard.down('w'); await page.waitForTimeout(300); await page.keyboard.up('w');
        await page.screenshot({ path: path.join(root, 'test-results', `${name}-${mapId}-match.png`) });
        if (mapId === 'well') {
          // The solid wall below each sniper opening must render from inside the base.
          for (const sign of [-1, 1]) {
            await page.evaluate(sign => { const a = window.qtf; a.paused = true; a.game.human.origin = [sign * 800, -240, 25]; a.game.human.prevOrigin = a.game.human.origin.slice(); a.viewAngles = [-5, sign < 0 ? -40 : 220, 0]; }, sign);
            await page.waitForTimeout(100);
            await page.screenshot({ path: path.join(root, 'test-results', `${name}-well-${sign < 0 ? 'blue' : 'red'}-wall.png`) });
          }
          await page.evaluate(() => { const a = window.qtf; a.paused = true; a.game.human.origin = [-560, -80, 25]; a.game.human.prevOrigin = a.game.human.origin.slice(); a.viewAngles = [-5, 175, 0]; });
          await page.waitForTimeout(100);
          await page.screenshot({ path: path.join(root, 'test-results', `${name}-well-courtyard.png`) });
          await page.evaluate(() => { const a = window.qtf; a.game.human.origin = [-1248, 128, 345]; a.game.human.prevOrigin = a.game.human.origin.slice(); a.viewAngles = [5, 210, 0]; });
          await page.waitForTimeout(100);
          await page.screenshot({ path: path.join(root, 'test-results', `${name}-well-tower.png`) });
        }
        // Close the previous doors at match end to expose orphaned colliders on restart.
        await page.evaluate(() => { const a = window.qtf; a.game.endRound(0); for (const d of a.game.doors) { d.t = 0; d.origin[2] = 0; } a.quitToMenu(); });
      }
      // Exercise both delivered front ends. Full movement runs live in check-flag-run.mjs.
      await page.click('[data-act=run]');
      await page.locator('#sp-team').selectOption('1');
      await page.click('[data-act=start]');
      await page.waitForFunction(() => window.qtf.run?.start != null);
      const trial = await page.evaluate(() => {
        const a = window.qtf, g = a.game, h = g.human, gl = a.r.gl;
        a.paused = true;
        a.runCommand('addbot blue scout');
        a.runCommand('timescale 0.5');
        const guide = a.guide.sample(g, h).label;
        const f = g.flags[0];
        h.origin = [f.origin[0] + 165, f.origin[1], f.origin[2] + 24];
        h.prevOrigin = h.origin.slice();
        a.viewAngles = [0, 180, 0];
        const pixels = () => {
          a.render(1, 0);
          const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
          gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
          return px;
        };
        a.settings.bloom = false;
        const base = pixels();
        a.settings.bloom = true;
        const lit = pixels();
        a.settings.bloom = false;
        a.render(1, 0);
        h.origin = [f.origin[0], f.origin[1], f.origin[2] + 24];
        g.step(1 / 60);
        const c = g.map.caps[1];
        h.origin = c.mins.map((v, i) => (v + c.maxs[i]) / 2);
        g.step(1 / 60);
        a.processEvents();
        a.paused = false;
        return { guide, changed: lit.some((v, i) => v > base[i]), error: gl.getError(),
          released: !a.r.sceneCopy, speed: g.timeScale, players: g.players.length,
          split: a.run.split, finish: a.run.finish, team: h.team, over: g.roundOver };
      });
      assert.equal(trial.guide, 'TAKE BLUE FLAG');
      assert(trial.changed && trial.released && trial.error === 0, 'bloom adds highlights without GL errors and releases texture');
      assert.equal(trial.speed, 1);
      assert.equal(trial.players, 1);
      assert(trial.over && trial.split > 0 && trial.finish === trial.split + 1);
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => window.qtf.run?.start != null && !window.qtf.game.roundOver);
      const retry = await page.evaluate(() => [window.qtf.game.human.team, window.qtf.run.best, window.qtf.run.split]);
      assert.deepEqual(retry, [trial.team, trial.finish, null], 'retry keeps team and record');
      if (name === 'file') assert(!requests.some(u => /^https?:/.test(u)), 'offline through retry');
      console.log(`PASS: ${name} Flag Run, bloom, capture, split and best on retry`);
      assert.deepEqual(errors, [], `${name} startup/gameplay errors`);
      console.log(`PASS: ${name} startup, assets, both maps, movement and repeated matches (${requests.length} requests)`);
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
