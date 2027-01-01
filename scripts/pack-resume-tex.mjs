import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const root = new URL('../public/resume-tex/', import.meta.url);
const files = [];
for (const format of readdirSync(new URL('pdftex/', root)).sort()) {
  for (const name of readdirSync(new URL('pdftex/' + format + '/', root)).sort()) {
    const bytes = readFileSync(new URL('pdftex/' + format + '/' + name, root));
    files.push([format + '/' + name, bytes.toString('base64')]);
  }
}
writeFileSync(new URL('packages.json.gz', root), gzipSync(JSON.stringify(files)));
