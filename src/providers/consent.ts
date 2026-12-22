/**
 * The user's acceptance of Bard's terms of use and privacy notice (`ui/Legal.tsx`), asked before the first Spotify login
 * (Spotify's Developer Terms, section V). It is remembered on this device; a new `CONSENT_VERSION` asks again.
 */
export const CONSENT_VERSION = 1;
const KEY = 'bard.consent';

export function hasConsented(store: Pick<Storage, 'getItem'> = localStorage): boolean {
  try {
    return (JSON.parse(store.getItem(KEY) ?? '{}') as { version?: number }).version === CONSENT_VERSION;
  } catch {
    return false;
  }
}

export function setConsent(given: boolean, store: Pick<Storage, 'setItem' | 'removeItem'> = localStorage): void {
  if (given) store.setItem(KEY, JSON.stringify({ version: CONSENT_VERSION, at: new Date().toISOString() }));
  else store.removeItem(KEY);
}
