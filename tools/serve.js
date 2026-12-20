#!/usr/bin/env node
/*
 * A small local web server for previewing the site, so the Lexicon tab can
 * load language/lexicon.json (a page opened straight from disk cannot).
 * Files are sent with no caching, so edits show up on the next load.
 *
 *   npm run serve              http://localhost:8080
 *   npm run serve -- 3000      another port
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.argv[2]) || 8080;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8', '.kalyt': 'text/plain; charset=utf-8',
};

http.createServer((req, res) => {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { rel = '/'; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(ROOT, path.normalize(rel));
  // Only files inside the project, and never hidden ones (.git, .claude, …).
  if (!file.startsWith(ROOT + path.sep) || file.slice(ROOT.length).split(path.sep).some((p) => p.startsWith('.'))) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`kalytxt at http://localhost:${PORT}/  (Ctrl+C to stop)`);
});
