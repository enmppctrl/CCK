import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';

// Run with Node 22+, then open the printed URL in a browser.
const root = resolve(import.meta.dirname, '..');
const harness = `<!doctype html><meta charset="utf-8"><body><script>
const pages = ['index.html', 'obmernyy-plan.html', 'obmernyy-plan-2.html',
  'priemka.html', 'panel.html', 'video-klientu.html', 'video-marketing.html',
  'vlagomer.html', 'nachisleniya.html', 'otpusk.html'];
const results = [];
async function run() {
  for (const width of [1440, 1280, 1024, 390]) {
    for (const page of pages) {
      const frame = document.createElement('iframe');
      frame.style.cssText = 'display:block;border:0;height:900px;width:' + width + 'px';
      const loaded = new Promise((resolve, reject) => {
        frame.onload = resolve;
        frame.onerror = reject;
      });
      frame.src = '/' + page;
      document.body.append(frame);
      await loaded;
      const win = frame.contentWindow, doc = win.document;
      await doc.fonts.ready;
      const measure = selector => {
        const el = doc.querySelector(selector);
        if (!el) return null;
        const r = el.getBoundingClientRect(), s = win.getComputedStyle(el);
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width),
          h: Math.round(r.height), font: s.fontSize, line: s.lineHeight, family: s.fontFamily };
      };
      const componentStyle = selector => {
        const el = doc.querySelector(selector);
        if (!el) return null;
        const s = win.getComputedStyle(el);
        return [s.fontSize, s.color, s.backgroundColor, s.padding, s.borderRadius, s.borderLeftWidth];
      };
      results.push({ width, page, withContents: Boolean(doc.querySelector('.sidebar')), client: doc.documentElement.clientWidth,
        scroll: doc.documentElement.scrollWidth, header: measure('.topbar-inner'),
        logo: measure('.brand-logo'), layout: measure('.layout, .index-main'),
        article: measure('.article'), h1: measure('h1'), h2: measure('.article h2'),
        firstSection: measure('.article-section'), card: measure('.index-card'),
        components: { quote: componentStyle('.rule-quote'), checklist: componentStyle('.review-list > label, .review-item'),
          errorTitle: componentStyle('.error-list dt') } });
      frame.remove();
    }
  }
  await fetch('/results', { method: 'POST', body: JSON.stringify(results) });
}
run().catch(error => fetch('/results', { method: 'POST', body: JSON.stringify({error: String(error)}) }));
</script></body>`;
let finish;
const completed = new Promise(resolve => { finish = resolve; });
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/results' && req.method === 'POST') {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => { res.end('OK'); finish(JSON.parse(data)); });
  } else if (pathname === '/audit') {
    res.setHeader('Content-Type', types['.html']); res.end(harness);
  } else {
    const file = resolve(root, '.' + decodeURIComponent(pathname));
    if (!file.startsWith(root + sep) || !existsSync(file)) { res.writeHead(404).end(); return; }
    try { res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream'); res.end(readFileSync(file)); }
    catch { res.writeHead(404).end(); }
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/audit`;
console.log('Audit URL:', url);
let timer;
try {
  const results = await Promise.race([completed, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Browser audit timed out')), 180000);
  })]);
  if (!Array.isArray(results)) throw new Error(results.error);
  for (const result of results) console.log(JSON.stringify(result));
  for (const width of [1440, 1280, 1024, 390]) {
    const group = results.filter(result => result.width === width);
    const signature = result => JSON.stringify([result.header.x, result.header.w, result.header.h,
      result.logo.x, result.logo.w]);
    if (new Set(group.map(signature)).size !== 1) throw new Error(`Header or typography differs at ${width}px`);
    if (group.some(result => result.scroll > width)) throw new Error(`Horizontal overflow at ${width}px`);
    const articles = group.filter(result => result.article);
    if (new Set(articles.map(result => JSON.stringify([result.h1.font, result.h1.family]))).size !== 1)
      throw new Error(`Article typography differs at ${width}px`);
    for (const withContents of [true, false]) {
      const sameLayout = articles.filter(result => result.withContents === withContents);
      if (sameLayout.some(result => result.article.x !== sameLayout[0].article.x || result.article.w !== sameLayout[0].article.w))
        throw new Error(`Article widths differ at ${width}px (contents: ${withContents})`);
    }
    if (JSON.stringify(articles[0].components) !== JSON.stringify(articles[1].components))
      throw new Error(`Instruction components differ at ${width}px`);
  }
  console.log('OK: shared header, typography and article widths at all tested sizes.');
} finally {
  clearTimeout(timer);
  server.close();
  server.closeAllConnections();
}
