/**
 * Where the files of the website are.
 *
 * chat.ananas.earth is only a small page that runs the code from ananas.earth, so addresses that
 * start at the page would lead nowhere. This one starts at the code, which is in the assets folder.
 */
const here = import.meta.url;
export const ROOT = import.meta.env.DEV ? `${location.origin}/` : new URL('../', here).href;

const ON_ANANAS = /(^|\.)ananas\.earth$/.test(location.hostname);
export const SEARCH_URL = ON_ANANAS ? 'https://ananas.earth/' : ROOT;
export const CHAT_URL = ON_ANANAS ? 'https://chat.ananas.earth/' : `${ROOT}chat/`;
export const REPO = 'https://github.com/nabeelbaghoor/ananas';
