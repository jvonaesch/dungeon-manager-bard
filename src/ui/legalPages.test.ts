import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTACT_URL, PRIVACY_URL, TERMS_URL } from './Legal';

const page = (name: string) => readFileSync(resolve(process.cwd(), 'docs', `${name}.md`), 'utf8');

describe('public terms and privacy pages (docs/, GitHub Pages)', () => {
  it('carry the key statements of the in-app text', () => {
    const terms = page('terms');
    for (const text of [
      'takes no responsibility for any damage or loss',
      'third-party beneficiary',
      'decompile, reverse-engineer',
      'makes no warranties or representations on behalf of Spotify',
      CONTACT_URL,
    ])
      expect(terms).toContain(text);
    const privacy = page('privacy');
    for (const text of ['sends nothing to its developer', 'sets no cookies', 'spotify.com/account/apps', CONTACT_URL])
      expect(privacy).toContain(text);
  });

  it('are served at the addresses the app links to', () => {
    expect(page('terms')).toContain('permalink: /terms/');
    expect(page('privacy')).toContain('permalink: /privacy/');
    expect(TERMS_URL).toMatch(/\/terms\/$/);
    expect(PRIVACY_URL).toMatch(/\/privacy\/$/);
  });
});
