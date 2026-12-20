// Writes the finished text of every page into the HTML, for crawlers that don't run JavaScript.
// Visitors never see this copy: `.js .pre` hides it and the page draws itself as usual.
// Run after every change to the copy:  node prerender.js public/index.html public
// Needs Chrome; set CHROME if it is not in the default place.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process'), { pathToFileURL } = require('url');
const [, , source, out] = process.argv; if (!source || !out) { console.error('Usage: node prerender.js <source.html> <output folder>'); process.exit(1); }
const CHROME = process.env.CHROME || { win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe', darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' }[process.platform] || 'google-chrome';
const SITE = 'https://www.lightninggrants.com/', EMPTY = '<div id="root"></div>';
const html = fs.readFileSync(source, 'utf8').replace(/<div id="root"><div class="pre">[\s\S]*?<\/div><!--\/pre--><\/div>/, () => EMPTY);
if (html.split(EMPTY).length !== 2) throw new Error('No single empty #root in ' + source);

// runs inside the page once everything has settled: keeps text and real links, drops pictures and controls
function clean() {
  const root = document.getElementById('root').cloneNode(true);
  root.querySelectorAll('[aria-hidden="true"],canvas,svg,button:not(li button),input').forEach(e => e.remove());
  root.querySelectorAll('form').forEach(f => f.replaceWith(...f.childNodes));
  root.querySelectorAll('li button').forEach(b => { const s = document.createElement('strong'); s.append(...b.childNodes); b.replaceWith(s, ' '); });
  root.querySelectorAll('img').forEach(i => i.alt ? i.replaceWith(i.alt) : i.remove());
  root.querySelectorAll('*').forEach(e => [...e.attributes].forEach(a => { if (!['href', 'id', 'lang', 'aria-label'].includes(a.name)) e.removeAttribute(a.name); }));
  document.body.innerHTML = '<!--S-->' + root.innerHTML.replace(/\s*\n\s*/g, '\n') + '<!--E-->';
}
function draw(hash) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prerender-')), file = path.join(dir, 'page.html');
  fs.writeFileSync(file, html.replace('</body></html>', () => `<script>setTimeout(${clean}, 6000)</script></body></html>`));
  const dom = execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + path.join(dir, 'profile'), '--force-prefers-reduced-motion', '--window-size=1360,9000', '--virtual-time-budget=9000', '--dump-dom', pathToFileURL(file) + hash], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  const m = dom.match(/<!--S-->([\s\S]*?)<!--E-->/); if (!m || !/<h1/.test(m[1]) || /{{|undefined/.test(m[1])) throw new Error('Could not draw ' + (hash || 'home'));
  return m[1];
}
const page = body => html.replace(EMPTY, () => `<div id="root"><div class="pre">${body}</div><!--/pre--></div>`);
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('Expected once: ' + a); return s.replace(a, () => b); };
const sample = html.includes('Preview only: answers /api/match'), TITLE = '<title>Lightning AI &amp; Consulting</title>', DESC = html.match(/<meta name="description" content="[^"]*">/)[0], CANON = `<link rel="canonical" href="${SITE}">`;
const PAGES = [
  { dir: '', hash: '' },
  { dir: 'about/', hash: '#about', title: 'About us and common questions', desc: 'Who runs Lightning AI &amp; Consulting, our advisors, and answers about pricing, confidentiality, how we use AI and who we work with.' },
  // while the finder shows made-up grants it stays out of search results
  { dir: 'finder/', hash: '#finder', title: 'Find grants that fit you', desc: 'Answer a few questions about your non-profit or research team and see grants in Canada and the United States that fit.', hide: sample },
];
for (const p of PAGES) {
  let s = page(draw(p.hash));
  if (p.dir) s = swap(swap(swap(s, TITLE, `<title>${p.title} | Lightning AI &amp; Consulting</title>`), DESC, `<meta name="description" content="${p.desc}">`), CANON, `<link rel="canonical" href="${SITE}${p.dir}">` + (p.hide ? '\n<meta name="robots" content="noindex">' : ''));
  fs.mkdirSync(path.join(out, p.dir), { recursive: true }); fs.writeFileSync(path.join(out, p.dir, 'index.html'), s);
}
fs.writeFileSync(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
fs.writeFileSync(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PAGES.filter(p => !p.hide).map(p => `  <url><loc>${SITE}${p.dir}</loc></url>\n`).join('')}</urlset>\n`);
console.log(`Wrote ${PAGES.length} pages to ${out}`);
