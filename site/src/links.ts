/** Every address and missing fact that may change after the site is built. Nothing else in the site holds one. */

/** The installer. It goes live with the first release. */
export const DOWNLOAD_URL = 'https://github.com/DxubleBTW/signos/releases/latest/download/SignOS-Setup-1.0.0.exe'

/** The SignOS server (../server). It checks access codes and opens calls. public/_headers has to allow the same address. */
export const SERVER_URL = 'https://signos.signos-app.workers.dev'

/** The demo video. The footer links to it once an address is here. */
export const DEMO_VIDEO_URL = ''

/**
 * Where the site lives, for example "https://signos.example". No slash at the end.
 * Shared links need it: most apps only load the share picture from a full address.
 */
export const SITE_URL = ''
