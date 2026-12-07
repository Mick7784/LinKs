// Full Story journey through the back-office, at desktop and mobile widths.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');

(async () => {
  const temp = mkdtempSync(join(tmpdir(), 'links-story-'));
  const database = join(temp, 'stats.db');
  const admin = 'http://127.0.0.1:8081';
  const publicOrigin = 'http://127.0.0.1:3003';
  execFileSync(process.env.PYTHON_PATH||'python3',[resolve(__dirname,'fixtures.py'),database,publicOrigin]);
  const server = spawn(process.env.PYTHON_PATH||'python3', [resolve(__dirname, 'analytics.py')], {
    env: { ...process.env, ANALYTICS_DB: database, UPLOAD_DIR: join(temp, 'uploads'), ANALYTICS_ORIGIN: publicOrigin },
    stdio: 'inherit'
  });
  const partner = require('node:http').createServer((request, response) => {response.writeHead(200, {'Content-Type':'text/html'});response.end('<h1>Partner destination</h1>')});
  await new Promise(r => partner.listen(18082, r));
  let browser;
  const api = async (path, data, method = 'POST') => {
    const response = await fetch(admin + path, { method, headers: { 'Content-Type': 'application/json','X-Links-Request':'1' }, body: data === undefined ? undefined : JSON.stringify(data) });
    assert(response.ok, `${path}: ${response.status} ${await (response.ok ? Promise.resolve('') : response.text())}`);
    return response.status === 204 ? null : response.json();
  };
  try {
    for (let i = 0; i < 100; i++) {
      try { if ((await fetch(admin + '/healthz')).ok) break; } catch {}
      await new Promise(r => setTimeout(r, 100));
      if (i === 99) throw Error('Backend did not start');
    }
    const promo = { type: 'promo', internal_name: 'Domadoo – Une promotion avec un nom très long pour vérifier le mobile', title: 'Offre publique', url: 'http://localhost:18082/offer?aff=117' };
    const { id } = await api('/api/content', promo);
    browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {}) });
    const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], userAgent: 'Mozilla/5.0 Links functional test' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(admin);
    await page.locator('[data-tab="campaigns"]').click();
    const copy = page.locator(`[data-id="${id}"] [data-action="copy-story"]`);
    await page.waitForFunction(id=>document.querySelector(`[data-id="${id}"] .share-picker select`)?.value.startsWith('src_'),id);
    const publicationSource=await page.locator(`[data-id="${id}"] .share-picker select`).inputValue();
    await copy.click();
    await page.waitForFunction(() => document.getElementById('notice').textContent.startsWith('Lien partagé copié'));
    const link = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(link, /^https?:\/\/[^/]+\/[A-Za-z0-9_-]{9}$/);
    await copy.click();
    await page.waitForFunction(() => !document.querySelector('[data-action="copy-story"]').disabled);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), link);
    await page.goto(link);
    assert.equal(page.url(), promo.url);
    const legacy = await api('/api/content/'+id+'/story-link', {});
    const token = new URL(legacy.url).pathname.split('/').at(-1);
    execFileSync(process.env.PYTHON_PATH||'python3', ['-c', "import sqlite3,sys;from datetime import datetime,timedelta;from zoneinfo import ZoneInfo;db=sqlite3.connect(sys.argv[1]);day=(datetime.now(ZoneInfo('Europe/Paris'))-timedelta(days=20)).date().isoformat();db.execute('INSERT INTO counts VALUES(?,?,?,?,1)',(day,'instagram-story','story','story:'+sys.argv[2]+':09'));db.commit()", database, token]);
    execFileSync(process.env.PYTHON_PATH||'python3', ['-c', "import sqlite3,sys;from datetime import datetime;from zoneinfo import ZoneInfo;db=sqlite3.connect(sys.argv[1]);day=datetime.now(ZoneInfo('Europe/Paris')).date().isoformat();db.executemany('INSERT INTO counts VALUES(?,?,?,?,?)',[(day,'youtube','view','',2),(day,'youtube','click','Amazon',1)]);db.commit()", database]);
    const report = (days = 14, source = '') => {
      const format = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' });
      const end = format.format(new Date()), start = new Date(end + 'T12:00:00Z');
      start.setUTCDate(start.getUTCDate() - days + 1);
      return api(`/api/stats?start=${start.toISOString().slice(0, 10)}&end=${end}&source=${encodeURIComponent(source)}`, undefined, 'GET');
    };
    const total = rows => rows.reduce((sum, row) => sum + row.total, 0);
    const stats = async expected => {
      const data = await report();
      assert.equal(total(data.stories), expected);
      assert.equal(total(data.rows.filter(row => row.kind === 'view')), 2);
      assert.equal(total(data.rows.filter(row => row.kind === 'click')), 1);
      assert.equal(new Set(data.stories.map(row => row.promotion_id)).size, 1);
      assert(data.stories.some(row => row.label === promo.internal_name));
    };
    await stats(1);
    assert.equal(total((await report(30)).stories), 2);
    assert.equal(total((await report(30, 'youtube')).stories), 0);
    assert.equal(total((await report(30, publicationSource.startsWith('src_') ? 'tracked:' + publicationSource.slice(4) : publicationSource)).stories), 1);
    assert.equal(total((await report(30, 'instagram-story')).stories), 1);
    for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }]) {
      await page.setViewportSize(viewport);
      await page.goto(admin);
      await page.locator('.sw-overview').waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow');
    }
    promo.url = 'http://localhost:18082/new-offer?aff=117';
    promo.internal_name = 'Promotion renommée';
    await api('/api/content/' + id, promo, 'PUT');
    await page.goto(link);
    assert.equal(page.url(), promo.url);
    await stats(2);
    await api('/api/content/' + id + '/archive', {});
    await page.goto(link);
    assert.equal(page.url(), promo.url);
    await stats(3);
    await api('/api/content/' + id, undefined, 'DELETE');
    assert.equal((await fetch(link, { method:'HEAD', redirect: 'manual' })).status, 302);
    await stats(3);
    const second = await api('/api/content', { ...promo, internal_name: 'Deuxième campagne', url: 'http://localhost:18082/second' });
    const secondLink = await api('/api/content/' + second.id + '/story-link', {});
    await page.goto(secondLink.url);
    const final = await report();
    assert.equal(total(final.stories), 4);
    assert.equal(new Set(final.stories.map(row => row.promotion_id)).size, 2);
    assert.deepEqual([...new Set(final.stories.map(row => row.label))].sort(), ['Deuxième campagne', 'Promotion renommée']);
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('Story browser journey, clipboard, period/source filters, desktop/tablet, dynamic URL, archive and deletion: OK');
  } finally {
    if (browser) await browser.close();
    server.kill();
    await new Promise(r => server.exitCode !== null ? r() : server.once('exit', r));
    await new Promise(r => partner.close(r));
    rmSync(temp, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

