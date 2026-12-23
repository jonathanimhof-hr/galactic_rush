// GALACTIC RUSH V17 — V17's own save keys (as V16 did before it). V16, V15, V14, V13 and V12 stay published next to
// V17 (same site, same browser) and keep their own saves: V17 never writes to them. The career, the account data and the multiplayer settings are stored
// by modules that name V12's keys (src/progress, src/account, src/mp), so the renaming happens here, at the browser's
// storage itself: every key the game uses is stored under a V17 name of its own.
//   galactic-rush.v12[.…]          -> galactic-rush.v17[.…]           records, ghosts, settings; account session and caches
//   galactic-rush.profile.v12[.…]  -> galactic-rush.profile.v17[.…]   the career (and its backup)
//   galactic-rush.mp[.…]           -> galactic-rush.v17.mp[.…]        multiplayer name and session
// (src/input.js and the Battle Royale statistics name V17's keys themselves: galactic-rush.v17, galactic-rush.v17.br.)
// On V17's first start in a browser, what V16 has saved there is copied over once, key by key (V16 stored the same data
// under galactic-rush.v16…, galactic-rush.profile.v16…); a key V16 never saved is copied from V15's save, then V14's,
// V13's, V12's, the way V16 did on its own first start. After that the versions never read or write each
// other's data. The saves of V1-V11 ('galactic-rush.v1', 'galactic-rush.profile') are only ever read, as before.
// This module must be the first one main.js imports. Without a browser storage (Node, tests) it does nothing.
const RENAME = [['galactic-rush.profile.v12', 'galactic-rush.profile.v17'], ['galactic-rush.v12', 'galactic-rush.v17'], ['galactic-rush.mp', 'galactic-rush.v17.mp']];
// where V16, V15, V14, V13 and V12 stored their data, and its V17 name (the newest first)
const FROM_V16 = [['galactic-rush.profile.v16', 'galactic-rush.profile.v17'], ['galactic-rush.v16', 'galactic-rush.v17']];
const FROM_V15 = [['galactic-rush.profile.v15', 'galactic-rush.profile.v17'], ['galactic-rush.v15', 'galactic-rush.v17']];
const FROM_V14 = [['galactic-rush.profile.v14', 'galactic-rush.profile.v17'], ['galactic-rush.v14', 'galactic-rush.v17']];
const FROM_V13 = [['galactic-rush.profile.v13', 'galactic-rush.profile.v17'], ['galactic-rush.v13', 'galactic-rush.v17']];
const FROM_V12 = RENAME;
const NOT_COPIED = /^galactic-rush\.v1[3456]\.v1[2345]-copied$/; // V13's to V16's own markers of their copies
export const SAVE_KEY = 'galactic-rush.v17', COPIED_KEY = 'galactic-rush.v17.v16-copied';
const mapKey = (k, table) => { for (const [from, to] of table) if (k === from || k.startsWith(from + '.')) return to + k.slice(from.length); return k; };
// the key V17 really stores a key under
export function v17Key(k) { return typeof k === 'string' ? mapKey(k, RENAME) : k; }

export function installSaveKeys(g = globalThis) {
  const S = g.Storage; if (!S || !S.prototype || S.prototype.galacticRushV17) return false;
  const P = S.prototype, get = P.getItem, set = P.setItem, del = P.removeItem;
  try { // the one-time copy of V16's (else V15's, V14's, V13's, V12's) saves, with the storage's own, unrenamed methods; never over something V17 has already saved
    const ls = g.localStorage;
    if (ls && get.call(ls, COPIED_KEY) == null) { const names = []; for (let i = 0; i < ls.length; i++) names.push(ls.key(i)); const copied = [];
      for (const table of [FROM_V16, FROM_V15, FROM_V14, FROM_V13, FROM_V12]) for (const k of names) {
        if (NOT_COPIED.test(k)) continue; const to = mapKey(k, table);
        if (to !== k && get.call(ls, to) == null) { set.call(ls, to, get.call(ls, k)); copied.push(k); } }
      set.call(ls, COPIED_KEY, JSON.stringify({ at: Date.now(), keys: copied })); }
  } catch (e) { /* storage blocked or full: V17 starts with what it can read; the copy is tried again next time */ }
  P.getItem = function (k) { return get.call(this, v17Key(k)); };
  P.setItem = function (k, v) { return set.call(this, v17Key(k), v); };
  P.removeItem = function (k) { return del.call(this, v17Key(k)); };
  Object.defineProperty(P, 'galacticRushV17', { value: true });
  return true;
}
installSaveKeys();
