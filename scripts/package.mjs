// Packs dist/extension.js and the styles into dist/bard-<version>.dmext (JSON), the file Dungeon Manager imports.
import { statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readBundle } from './packageLib.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version, bundle } = readBundle(root);
const out = join(root, `dist/bard-${version}.dmext`);
writeFileSync(out, JSON.stringify(bundle));
console.log(`${relative(root, out)}: ${(statSync(out).size / 1024).toFixed(0)} KB`);
