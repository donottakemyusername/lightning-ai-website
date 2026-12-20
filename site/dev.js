// Local preview of the page and the API: node --env-file=.env dev.js
const http = require('http'), fs = require('fs'), path = require('path'), match = require('./api/match');
const port = process.env.PORT || 3000;
http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (['/', '/about/', '/finder/'].includes(url)) { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return fs.createReadStream(path.join(__dirname, 'public', url, 'index.html')).pipe(res); }
  if (url !== '/api/match') { res.statusCode = 404; return res.end(); }
  const parts = []; req.on('data', d => parts.push(d)).on('end', () => {
    req.body = Buffer.concat(parts).toString(); res.status = c => { res.statusCode = c; return res; };
    res.json = v => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); };
    match(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Server error' }); });
  });
}).listen(port, () => console.log(`http://localhost:${port}`));
