// Packs dist/extension.js and the styles into dist/bard-<version>.dmext (JSON), the file Dungeon Manager imports.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = (process.env.EXTENSION_VERSION || pkg.version).replace(/^v/, '');
const API_VERSION = 1; // host API of Dungeon Manager (src/extensions/external/package.ts)

const bundle = {
  format: 'dungeon-manager-extension',
  apiVersion: API_VERSION,
  id: 'bard',
  name: 'Bard',
  version,
  description: 'Listen to music in the app: local files, Spotify and Deezer, with a playback bar across the window.',
  homepage: 'https://github.com/jvonaesch/dungeon-manager-bard',
  script: readFileSync(join(root, 'dist/extension.js'), 'utf8'),
  styles: readFileSync(join(root, 'src/styles.css'), 'utf8'),
};

const out = join(root, `dist/bard-${version}.dmext`);
writeFileSync(out, JSON.stringify(bundle));
console.log(`${relative(root, out)}: ${(statSync(out).size / 1024).toFixed(0)} KB`);
