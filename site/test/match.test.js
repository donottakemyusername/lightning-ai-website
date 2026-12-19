// node --test
const test = require('node:test'), assert = require('node:assert/strict');
process.env.OPENAI_API_KEY = 'test'; console.error = () => {};
const match = require('../api/match');
const reply = v => ({ ok: true, status: 200, json: async () => v });
const ai = (matches, sources = []) => reply({ output: [{ type: 'web_search_call', action: { type: 'search', sources: sources.map(url => ({ url })) } }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ matches }) }] }] });
let ip = 0;
const call = async (body, method = 'POST', who = 'ip' + ip++) => { const r = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(v) { this.body = v; return this; } }; await match({ method, body, headers: { 'x-real-ip': who } }, r); return r; };
const web = (n, over = {}) => ({ title: 'Grant ' + n, funder: 'F', url: 'https://f.org/' + n, reason: 'Fits.', amount: 10000, deadline: null, ...over });

test('counts everything, shows ten, and drops links that were not in the search', async () => {
  const list = Array.from({ length: 13 }, (_, i) => web(i));
  global.fetch = async () => ai([...list, web('fake'), web('old', { deadline: '2020-01-01' })], [...list.map(g => g.url + '?utm_source=openai'), 'https://f.org/old']);
  const r = await call({ place: ['Canada'] });
  assert.equal(r.code, 200); assert.equal(r.body.count, 13); assert.equal(r.body.totalValue, 130000); assert.equal(r.body.samples.length, 10);
});
test('US: only supplied ids count, and amounts come from Grants.gov', async () => {
  global.fetch = async (u, o) => {
    if (u.endsWith('search2')) return reply({ data: { oppHits: [{ id: 1 }, { id: 2 }] } });
    if (u.endsWith('fetchOpportunity')) return reply({ data: { opportunityTitle: 'Youth &amp; Arts', synopsis: { awardCeiling: '50000000', agencyDetails: { agencyName: 'NEA' }, responseDateStr: '2999-01-01-00' } } });
    return JSON.parse(o.body).tools ? ai([]) : ai([{ id: '1', reason: 'Yes.' }, { id: '99', reason: 'Made up.' }]);
  };
  const r = await call({ place: ['United States'] });
  assert.equal(r.body.count, 1); assert.equal(r.body.samples[0].title, 'Youth & Arts'); assert.equal(r.body.totalValue, 250000);
});
test('a failed source is not reported as "nothing fits"', async () => {
  global.fetch = async () => { throw new Error('down'); };
  assert.equal((await call({})).code, 502);
  global.fetch = async () => ai([]);
  assert.deepEqual((await call({ place: ['Canada'] })).body, { count: 0, totalValue: 0, samples: [] });
});
test('bad requests and floods are refused', async () => {
  assert.equal((await call({}, 'GET')).code, 405);
  for (const b of ['{', null, { size: ['huge'] }, { focus: ['x'.repeat(41)] }, { place: 'Canada' }]) assert.equal((await call(b)).code, 400);
  global.fetch = async () => ai([]);
  let last; for (let i = 0; i < 9; i++) last = await call({ place: ['Canada'] }, 'POST', 'same'); assert.equal(last.code, 429);
});
test('size filter and value', () => {
  const g = (amount, floor = null) => ({ amount, floor });
  assert.equal(match.fitsSize(g(500000), ['Under $25K']), false); assert.equal(match.fitsSize(g(500000, 5000), ['Under $25K']), true); assert.equal(match.fitsSize(g(null), ['Under $25K']), true);
  assert.equal(match.worth(g(500000, 5000), ['Under $25K']), 25000);
});
