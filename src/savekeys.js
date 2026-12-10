// GALACTIC RUSH V13 — V13's own save keys. V12 stays published next to V13 (same site, same browser) and keeps its own
// saves: V13 never writes to them. The career, the account data and the multiplayer settings are stored by modules that
// V13 leaves unchanged (src/progress, src/account, src/mp) and that name V12's keys, so the renaming happens here, at
// the browser's storage itself: every key V12 uses is stored under a V13 name of its own.
//   galactic-rush.v12[.…]          -> galactic-rush.v13[.…]           records, ghosts, settings; account session and caches
//   galactic-rush.profile.v12[.…]  -> galactic-rush.profile.v13[.…]   the career (and its backup)
//   galactic-rush.mp[.…]           -> galactic-rush.v13.mp[.…]        multiplayer name and session
// On V13's first start in a browser, what V12 has saved there is copied over once, key by key (the same pattern as
// V12's first start in src/input.js and src/progress/store.js); after that the two versions never read or write each
// other's data. The saves of V1-V11 ('galactic-rush.v1', 'galactic-rush.profile') are only ever read, as before.
// This module must be the first one main.js imports. Without a browser storage (Node, tests) it does nothing.
const RENAME = [['galactic-rush.profile.v12', 'galactic-rush.profile.v13'], ['galactic-rush.v12', 'galactic-rush.v13'], ['galactic-rush.mp', 'galactic-rush.v13.mp']];
export const SAVE_KEY = 'galactic-rush.v13', COPIED_KEY = 'galactic-rush.v13.copied-v12';
// the key V13 really stores a key under
export function v13Key(k) { if (typeof k !== 'string') return k; for (const [from, to] of RENAME) if (k === from || k.startsWith(from + '.')) return to + k.slice(from.length); return k; }

export function installSaveKeys(g = globalThis) {
  const S = g.Storage; if (!S || !S.prototype || S.prototype.galacticRushV13) return false;
  const P = S.prototype, get = P.getItem, set = P.setItem, del = P.removeItem;
  try { // the one-time copy of V12's saves (with the storage's own, unrenamed methods); never over something V13 has already saved
    const ls = g.localStorage;
    if (ls && get.call(ls, COPIED_KEY) == null) { const names = []; for (let i = 0; i < ls.length; i++) names.push(ls.key(i)); const copied = [];
      for (const k of names) { const to = v13Key(k); if (to !== k && get.call(ls, to) == null) { set.call(ls, to, get.call(ls, k)); copied.push(k); } }
      set.call(ls, COPIED_KEY, JSON.stringify({ at: Date.now(), keys: copied })); }
  } catch (e) { /* storage blocked or full: V13 starts with what it can read; the copy is tried again next time */ }
  P.getItem = function (k) { return get.call(this, v13Key(k)); };
  P.setItem = function (k, v) { return set.call(this, v13Key(k), v); };
  P.removeItem = function (k) { return del.call(this, v13Key(k)); };
  Object.defineProperty(P, 'galacticRushV13', { value: true });
  return true;
}
installSaveKeys();
