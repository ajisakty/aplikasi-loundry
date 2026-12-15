/**
 * Server lokal untuk mencoba aplikasi tanpa Google:
 *   npm run dev  -> http://localhost:8080  (port bisa diganti: PORT=3000 npm run dev)
 * Menyajikan web/ dan menjalankan api/*.js di atas mock Sheets (data hilang saat server mati).
 * "PDF" nota disajikan sebagai halaman HTML di /dev-files/<id> (isi sama dengan PDF di Google Drive).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { loadGas } = require('../tests/gas-harness.js');

const WEB = path.join(__dirname, '..', 'web');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

/** Jalankan server; resolve dengan http.Server setelah listen. */
function start(port, opts = {}) {
  const ctx = loadGas();
  const msg = ctx.setup();
  if (!opts.quiet) console.log(msg);

  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    if (req.method === 'POST' && url === '/api') {
      let body = '';
      req.on('data', c => (body += c));
      req.on('end', () => {
        const out = ctx.doPost({ postData: { contents: body } });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(out.getContent());
      });
      return;
    }
    if (url.startsWith('/dev-files/')) {
      const id = decodeURIComponent(url.slice('/dev-files/'.length));
      const f = ctx.__files.find(x => x.id === id);
      if (!f) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(f.blob.html);
    }
    const rel = decodeURIComponent(url).replace(/^\/+/, '') || 'index.html';
    const file = path.join(WEB, rel);
    if (!file.startsWith(WEB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });

  return new Promise(resolve => server.listen(port, 'localhost', () => resolve(server)));
}

if (require.main === module) {
  start(Number(process.env.PORT) || 8080).then(s => console.log('Dev server: http://localhost:' + s.address().port));
}

module.exports = { start };
