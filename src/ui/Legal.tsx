export const CONTACT_URL = 'https://github.com/jvonaesch/dungeon-manager-bard/issues';
/** The same texts as web pages (GitHub Pages, `docs/`). */
export const TERMS_URL = 'https://jvonaesch.github.io/dungeon-manager-bard/terms/';
export const PRIVACY_URL = 'https://jvonaesch.github.io/dungeon-manager-bard/privacy/';

/**
 * Bard's end user terms and privacy notice, shown (and accepted) before the first Spotify login. They carry the minimum
 * terms Spotify's Developer Terms (section V.11 and V.12) require. Draft wording: have it checked before Bard is
 * distributed beyond the people it is used with now.
 */
export function Legal() {
  return (
    <div className="bard-legal">
      <p>
        Also published as web pages:{' '}
        <a href={TERMS_URL} target="_blank" rel="noreferrer">
          terms of use
        </a>{' '}
        and{' '}
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer">
          privacy notice
        </a>
        .
      </p>
      <h4>Terms of use</h4>
      <ul>
        <li>
          <strong>No liability.</strong> Bard is provided &ldquo;as is&rdquo;, without any warranty. Its developer takes
          no responsibility for any damage or loss caused by this software or by its use, including loss of data,
          problems with your Spotify account or devices, and any indirect or consequential damage, as far as the law
          allows. You use it at your own risk.
        </li>
        <li>
          Bard makes no warranties or representations on behalf of Spotify. Spotify disclaims all implied warranties for
          its platform, service and content, including merchantability, fitness for a particular purpose and
          non-infringement.
        </li>
        <li>You may not modify or create derivative works based on the Spotify platform, service or content.</li>
        <li>
          You may not decompile, reverse-engineer, disassemble or otherwise reduce the Spotify platform, service or
          content to source code or another human-perceivable form, as far as the law allows.
        </li>
        <li>Bard is provided by its developer, who is responsible for it. Spotify has no liability for Bard.</li>
        <li>Spotify is a third-party beneficiary of these terms and may enforce them directly.</li>
        <li>
          Your use of Spotify itself is governed by the{' '}
          <a href="https://www.spotify.com/legal/end-user-agreement/" target="_blank" rel="noreferrer">
            Spotify Terms of Use
          </a>
          .
        </li>
      </ul>
      <h4>Privacy notice</h4>
      <ul>
        <li>How Bard collects and uses data is described here.</li>
        <li>
          <strong>What is collected:</strong> Bard has no server and sends nothing to its developer. On this device it
          keeps your Spotify login (tokens and the permissions you granted), the playback device you chose, pins, which
          playlists are in which folder, and settings. From Spotify it reads your saved songs and albums, playlists,
          cover art, devices and the player state.
        </li>
        <li>
          <strong>How it is used and shared:</strong> only on this device, to show your music and to control playback.
          It is not shared with anyone except Spotify, not sold, and not used for advertising or to train AI models.
        </li>
        <li>
          <strong>Contact:</strong> questions about your data can be sent through{' '}
          <a href={CONTACT_URL} target="_blank" rel="noreferrer">
            Bard&apos;s issue page
          </a>
          .
        </li>
        <li>
          <strong>Cookies:</strong> Bard sets no cookies and allows no third party to set any through it; it stores its
          data in this device&apos;s local storage. Spotify&apos;s login page and (in a browser) its playback script
          follow Spotify&apos;s own cookie policy.
        </li>
        <li>
          <strong>Managing cookies and data:</strong> clear the site data of the app or browser, or use Log out in the
          settings, which deletes everything that came from your Spotify account right away. You can also remove
          Bard&apos;s access at{' '}
          <a href="https://www.spotify.com/account/apps/" target="_blank" rel="noreferrer">
            spotify.com/account/apps
          </a>
          .
        </li>
      </ul>
    </div>
  );
}
