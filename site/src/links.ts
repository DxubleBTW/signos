/** Every address and missing fact that may change after the site is built. Nothing else in the site holds one. */

/** The installer. It goes live with the first release. */
export const DOWNLOAD_URL = 'https://github.com/DxubleBTW/signos/releases/latest/download/SignOS-Setup-1.0.0.exe'

/** The SignOS server (../server). It checks access codes and opens calls. public/_headers has to allow the same address. */
export const SERVER_URL = 'https://signos.signos-app.workers.dev'

/**
 * The demo video. The page has no video section while this is empty. The section shows up by itself once an address is here.
 * An address on YouTube or Vimeo becomes a link that opens there, so this page still loads nothing from other hosts.
 * A file on this site (for example "/media/demo.mp4") plays in the page. It then needs captions too.
 */
export const DEMO_VIDEO_URL = ''
export const DEMO_CAPTIONS_URL = ''

/**
 * Where the site lives, for example "https://signos.example". No slash at the end.
 * Shared links need it: most apps only load the share picture from a full address.
 */
export const SITE_URL = ''
