// jimrooney.com Edit Mode: a save is only called saved when the sheet reads back with it.
const http = require('http'), fs = require('fs'), path = require('path');
// Run: node tests/save-check.test.js  (uses the Playwright install in ../CPL-Requirements/tests)
const { chromium, webkit } = require(require('path').join(__dirname, '..', '..', 'CPL-Requirements', 'tests', 'node_modules', 'playwright'));
const ROOT = path.join(__dirname, '..');
let failures = 0; const check = (ok, m) => { if (!ok) failures++; console.log((ok ? '  ok   ' : '  FAIL ') + m); };
const gviz = v => '/*O_o*/\ngoogle.visualization.Query.setResponse(' + JSON.stringify({ status: 'ok',
  table: { cols: [{ id: 'A', type: 'string' }], rows: [{ c: [{ v }] }] } }) + ');';
const CORS = { 'Access-Control-Allow-Origin': '*' };
const DOC = { version: 1, items: [{ type: 'section', title: 'Planning' }, { type: 'link', label: 'Weather', href: 'https://windy.com' }] };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) {
    const browser = await type.launch(); const ctx = await browser.newContext();
    let sheet = DOC, accept = false, posted = null;
    await ctx.route(/api\.iconify\.design/, r => r.abort());
    await ctx.route(/docs\.google\.com\/spreadsheets/, r => r.fulfill({ status: 200, contentType: 'text/javascript', headers: CORS,
      body: /sheet=LinksJson/.test(r.request().url()) ? gviz(JSON.stringify(sheet)) : gviz('HTML') }));
    await ctx.route(/script\.google\.com\/macros/, async r => { posted = JSON.parse(r.request().postData() || '{}');
      if (accept) sheet = JSON.parse(posted.json); await r.fulfill({ status: 200, headers: CORS, body: '{"ok":true}' }); });
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/');
    await page.evaluate(() => localStorage.setItem('iconEditorToken', 'old-key'));
    await page.reload();
    await page.waitForSelector('#LinkContainer a.BlueBox');
    await page.evaluate(() => { root.confirmDelayMs = 20; });
    page.on('dialog', d => d.accept('Airport'));
    const status = () => page.locator('#editorStatus').textContent();
    await page.click('#editModeToggle'); await page.click('#addSectionBtn'); await page.click('#editModeToggle');
    await page.waitForFunction(() => /Not saved|saved\./.test(document.getElementById('editorStatus').textContent), null, { timeout: 8000 }).catch(() => null);
    check(posted && posted.sheet === 'LinksJson', `${name}: save posted to LinksJson`);
    check(/Not saved/.test(await status()), `${name}: wrong key is reported as not saved ("${await status()}")`);
    check(await page.locator('body.edit-mode').count() === 1 && (await page.locator('#LinkContainer').textContent()).includes('Airport'), `${name}: unsaved edits kept`);
    accept = true;
    await page.click('#editModeToggle');
    await page.waitForFunction(() => /Dashboard saved/.test(document.getElementById('editorStatus').textContent), null, { timeout: 8000 }).catch(() => null);
    check(/Dashboard saved/.test(await status()) && sheet.items.some(i => i.title === 'Airport'), `${name}: good key saves ("${await status()}")`);
    check(errors.length === 0, `${name}: no page errors ${errors.join(' | ')}`);
    await browser.close();
  }
  server.close();
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
