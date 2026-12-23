#!/usr/bin/env node
// Build an offline version from the same local files used by GitHub Pages.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name));
const mime = { '.woff2': 'font/woff2', '.png': 'image/png' };
const licenses = ['Bungee','Barlow'].map(f => read('src/art/' + f + '-OFL.txt').toString()).join('\n');
const bundled = read('index.html').toString()
  .replace(/"((?:src\/art\/)[^"]+\.(?:woff2|png))"/g, (_,src) =>
    '"data:' + mime[path.extname(src)] + ';base64,' + read(src).toString('base64') + '"')
  .replace(/<script src="([^"]+)"><\/script>/g, (_,src) =>
    '<script>\n' + read(src.split('?')[0]).toString() + '\n</script>')
  .replace('</body>', () => '<!-- Webfont licenses\n' + licenses + '\n-->\n</body>');
const out = path.join(root, 'dist', 'realtor-rivals.html');
fs.mkdirSync(path.dirname(out), { recursive:true });
fs.writeFileSync(out, bundled);
console.log('Bundled ' + path.relative(process.cwd(), out) + ' (' + Math.round(Buffer.byteLength(bundled)/1024) + ' KB)');
