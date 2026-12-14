// GALACTIC RUSH V14 — V14's own save keys. V13 and V12 stay published next to V14 (same site, same browser) and keep
// their own saves: V14 never writes to them. The career, the account data and the multiplayer settings are stored by
// modules that V14 leaves unchanged (src/progress, src/account, src/mp) and that name V12's keys, so the renaming happens
// here, at the browser's storage itself: every key the game uses is stored under a V14 name of its own.
//   galactic-rush.v12[.…]          -> galactic-rush.v14[.…]           records, ghosts, settings; account session and caches
//   galactic-rush.profile.v12[.…]  -> galactic-rush.profile.v14[.…]   the career (and its backup)
//   galactic-rush.mp[.…]           -> galactic-rush.v14.mp[.…]        multiplayer name and session
// (src/input.js and the Battle Royale statistics name V14's keys themselves: galactic-rush.v14, galactic-rush.v14.br.)
// On V14's first start in a browser, what V13 has saved there is copied over once, key by key (V13 stored the same data
// under galactic-rush.v13…, galactic-rush.profile.v13…); a key V13 never saved is copied from V12's save instead, the way
// V13 did on its own first start. After that the versions never read or write each other's data. The saves of V1-V11
// ('galactic-rush.v1', 'galactic-rush.profile') are only ever read, as before.
// This module must be the first one main.js imports. Without a browser storage (Node, tests) it does nothing.
const RENAME = [['galactic-rush.profile.v12', 'galactic-rush.profile.v14'], ['galactic-rush.v12', 'galactic-rush.v14'], ['galactic-rush.mp', 'galactic-rush.v14.mp']];
// where V13 and V12 stored their data, and its V14 name (V13 first: it is the newer save)
const FROM_V13 = [['galactic-rush.profile.v13', 'galactic-rush.profile.v14'], ['galactic-rush.v13', 'galactic-rush.v14']];
const FROM_V12 = RENAME;
const NOT_COPIED = /^galactic-rush\.v13\.v12-copied$/; // V13's own marker of its copy
export const SAVE_KEY = 'galactic-rush.v14', COPIED_KEY = 'galactic-rush.v14.v13-copied';
const mapKey = (k, table) => { for (const [from, to] of table) if (k === from || k.startsWith(from + '.')) return to + k.slice(from.length); return k; };
// the key V14 really stores a key under
export function v14Key(k) { return typeof k === 'string' ? mapKey(k, RENAME) : k; }

export function installSaveKeys(g = globalThis) {
  const S = g.Storage; if (!S || !S.prototype || S.prototype.galacticRushV14) return false;
  const P = S.prototype, get = P.getItem, set = P.setItem, del = P.removeItem;
  try { // the one-time copy of V13's (else V12's) saves, with the storage's own, unrenamed methods; never over something V14 has already saved
    const ls = g.localStorage;
    if (ls && get.call(ls, COPIED_KEY) == null) { const names = []; for (let i = 0; i < ls.length; i++) names.push(ls.key(i)); const copied = [];
      for (const table of [FROM_V13, FROM_V12]) for (const k of names) {
        if (NOT_COPIED.test(k)) continue; const to = mapKey(k, table);
        if (to !== k && get.call(ls, to) == null) { set.call(ls, to, get.call(ls, k)); copied.push(k); } }
      set.call(ls, COPIED_KEY, JSON.stringify({ at: Date.now(), keys: copied })); }
  } catch (e) { /* storage blocked or full: V14 starts with what it can read; the copy is tried again next time */ }
  P.getItem = function (k) { return get.call(this, v14Key(k)); };
  P.setItem = function (k, v) { return set.call(this, v14Key(k), v); };
  P.removeItem = function (k) { return del.call(this, v14Key(k)); };
  Object.defineProperty(P, 'galacticRushV14', { value: true });
  return true;
}
installSaveKeys();
