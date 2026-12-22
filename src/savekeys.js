// GALACTIC RUSH V16 — V16's own save keys (as V15 did before it). V15, V14, V13 and V12 stay published next to V16
// (same site, same browser) and keep their own saves: V16 never writes to them. The career, the account data and the multiplayer settings are stored
// by modules that name V12's keys (src/progress, src/account, src/mp), so the renaming happens here, at the browser's
// storage itself: every key the game uses is stored under a V16 name of its own.
//   galactic-rush.v12[.…]          -> galactic-rush.v16[.…]           records, ghosts, settings; account session and caches
//   galactic-rush.profile.v12[.…]  -> galactic-rush.profile.v16[.…]   the career (and its backup)
//   galactic-rush.mp[.…]           -> galactic-rush.v16.mp[.…]        multiplayer name and session
// (src/input.js and the Battle Royale statistics name V16's keys themselves: galactic-rush.v16, galactic-rush.v16.br.)
// On V16's first start in a browser, what V15 has saved there is copied over once, key by key (V15 stored the same data
// under galactic-rush.v15…, galactic-rush.profile.v15…); a key V15 never saved is copied from V14's save, then V13's,
// then V12's, the way V15 did on its own first start. After that the versions never read or write each
// other's data. The saves of V1-V11 ('galactic-rush.v1', 'galactic-rush.profile') are only ever read, as before.
// This module must be the first one main.js imports. Without a browser storage (Node, tests) it does nothing.
const RENAME = [['galactic-rush.profile.v12', 'galactic-rush.profile.v16'], ['galactic-rush.v12', 'galactic-rush.v16'], ['galactic-rush.mp', 'galactic-rush.v16.mp']];
// where V15, V14, V13 and V12 stored their data, and its V16 name (the newest first)
const FROM_V15 = [['galactic-rush.profile.v15', 'galactic-rush.profile.v16'], ['galactic-rush.v15', 'galactic-rush.v16']];
const FROM_V14 = [['galactic-rush.profile.v14', 'galactic-rush.profile.v16'], ['galactic-rush.v14', 'galactic-rush.v16']];
const FROM_V13 = [['galactic-rush.profile.v13', 'galactic-rush.profile.v16'], ['galactic-rush.v13', 'galactic-rush.v16']];
const FROM_V12 = RENAME;
const NOT_COPIED = /^galactic-rush\.v1[345]\.v1[234]-copied$/; // V13's, V14's and V15's own markers of their copies
export const SAVE_KEY = 'galactic-rush.v16', COPIED_KEY = 'galactic-rush.v16.v15-copied';
const mapKey = (k, table) => { for (const [from, to] of table) if (k === from || k.startsWith(from + '.')) return to + k.slice(from.length); return k; };
// the key V16 really stores a key under
export function v16Key(k) { return typeof k === 'string' ? mapKey(k, RENAME) : k; }

export function installSaveKeys(g = globalThis) {
  const S = g.Storage; if (!S || !S.prototype || S.prototype.galacticRushV16) return false;
  const P = S.prototype, get = P.getItem, set = P.setItem, del = P.removeItem;
  try { // the one-time copy of V15's (else V14's, V13's, V12's) saves, with the storage's own, unrenamed methods; never over something V16 has already saved
    const ls = g.localStorage;
    if (ls && get.call(ls, COPIED_KEY) == null) { const names = []; for (let i = 0; i < ls.length; i++) names.push(ls.key(i)); const copied = [];
      for (const table of [FROM_V15, FROM_V14, FROM_V13, FROM_V12]) for (const k of names) {
        if (NOT_COPIED.test(k)) continue; const to = mapKey(k, table);
        if (to !== k && get.call(ls, to) == null) { set.call(ls, to, get.call(ls, k)); copied.push(k); } }
      set.call(ls, COPIED_KEY, JSON.stringify({ at: Date.now(), keys: copied })); }
  } catch (e) { /* storage blocked or full: V16 starts with what it can read; the copy is tried again next time */ }
  P.getItem = function (k) { return get.call(this, v16Key(k)); };
  P.setItem = function (k, v) { return set.call(this, v16Key(k), v); };
  P.removeItem = function (k) { return del.call(this, v16Key(k)); };
  Object.defineProperty(P, 'galacticRushV16', { value: true });
  return true;
}
installSaveKeys();
