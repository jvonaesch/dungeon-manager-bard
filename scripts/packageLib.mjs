// The Bard package (the content of the `.dmext` file), shared by `package.mjs` and `run-local.mjs`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const API_VERSION = 1; // host API of Dungeon Manager (src/extensions/external/package.ts)

/** Reads `dist/extension.js` and the styles of the repository at `root` into the package object. */
export function readBundle(root) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const version = (process.env.EXTENSION_VERSION || pkg.version).replace(/^v/, '');
  return {
    version,
    bundle: {
      format: 'dungeon-manager-extension',
      apiVersion: API_VERSION,
      id: 'bard',
      name: 'Bard',
      version,
      description: pkg.description,
      homepage: 'https://github.com/jvonaesch/dungeon-manager-bard',
      script: readFileSync(join(root, 'dist/extension.js'), 'utf8'),
      styles: readFileSync(join(root, 'src/styles.css'), 'utf8'),
    },
  };
}
