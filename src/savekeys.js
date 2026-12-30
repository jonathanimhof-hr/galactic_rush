// GALACTICUS V32 (formerly Galactic Rush) — V32's own save keys (as V31 did before it). V31, V30, V29, V28, V27, V26, V25, V24, V23, V22, V21, V20, V19, V18, V17, V16, V15, V14, V13 and V12 stay published next to
// V32 (same site, same browser) and keep their own saves: V32 never writes to them. The career, the account data and the multiplayer settings are stored
// by modules that name V12's keys (src/progress, src/account, src/mp), so the renaming happens here, at the browser's
// storage itself: every key the game uses is stored under a V32 name of its own.
//   galactic-rush.v12[.…]          -> galactic-rush.v32[.…]           records, ghosts, settings; account session and caches
//   galactic-rush.profile.v12[.…]  -> galactic-rush.profile.v32[.…]   the career (and its backup)
//   galactic-rush.mp[.…]           -> galactic-rush.v32.mp[.…]        multiplayer name and session
// (src/input.js and the Battle Royale statistics name V32's keys themselves: galactic-rush.v32, galactic-rush.v32.br.)
// On V32's first start in a browser, what V31 has saved there is copied over once, key by key (V31 stored the same data
// under galactic-rush.v31…, galactic-rush.profile.v31…); a key V31 never saved is copied from V30's save, then V29's, V28's, V27's, V26's, V25's, V24's, V23's, V22's, V21's, V20's, V19's,
// V18's, V17's, V16's, V15's, V14's, V13's, V12's, the way V31 did on its own first start. After that the versions never read or write each
// other's data. The saves of V1-V11 ('galactic-rush.v1', 'galactic-rush.profile') are only ever read, as before.
// This module must be the first one main.js imports. Without a browser storage (Node, tests) it does nothing.
const RENAME = [['galactic-rush.profile.v12', 'galactic-rush.profile.v32'], ['galactic-rush.v12', 'galactic-rush.v32'], ['galactic-rush.mp', 'galactic-rush.v32.mp']];
// where V31, V30, V29, V28, V27, V26, V25, V24, V23, V22, V21, V20, V19, V18, V17, V16, V15, V14, V13 and V12 stored their data, and its V32 name (the newest first)
const FROM_V31 = [['galactic-rush.profile.v31', 'galactic-rush.profile.v32'], ['galactic-rush.v31', 'galactic-rush.v32']];
const FROM_V30 = [['galactic-rush.profile.v30', 'galactic-rush.profile.v32'], ['galactic-rush.v30', 'galactic-rush.v32']];
const FROM_V29 = [['galactic-rush.profile.v29', 'galactic-rush.profile.v32'], ['galactic-rush.v29', 'galactic-rush.v32']];
const FROM_V28 = [['galactic-rush.profile.v28', 'galactic-rush.profile.v32'], ['galactic-rush.v28', 'galactic-rush.v32']];
const FROM_V27 = [['galactic-rush.profile.v27', 'galactic-rush.profile.v32'], ['galactic-rush.v27', 'galactic-rush.v32']];
const FROM_V26 = [['galactic-rush.profile.v26', 'galactic-rush.profile.v32'], ['galactic-rush.v26', 'galactic-rush.v32']];
const FROM_V25 = [['galactic-rush.profile.v25', 'galactic-rush.profile.v32'], ['galactic-rush.v25', 'galactic-rush.v32']];
const FROM_V24 = [['galactic-rush.profile.v24', 'galactic-rush.profile.v32'], ['galactic-rush.v24', 'galactic-rush.v32']];
const FROM_V23 = [['galactic-rush.profile.v23', 'galactic-rush.profile.v32'], ['galactic-rush.v23', 'galactic-rush.v32']];
const FROM_V22 = [['galactic-rush.profile.v22', 'galactic-rush.profile.v32'], ['galactic-rush.v22', 'galactic-rush.v32']];
const FROM_V21 = [['galactic-rush.profile.v21', 'galactic-rush.profile.v32'], ['galactic-rush.v21', 'galactic-rush.v32']];
const FROM_V20 = [['galactic-rush.profile.v20', 'galactic-rush.profile.v32'], ['galactic-rush.v20', 'galactic-rush.v32']];
const FROM_V19 = [['galactic-rush.profile.v19', 'galactic-rush.profile.v32'], ['galactic-rush.v19', 'galactic-rush.v32']];
const FROM_V18 = [['galactic-rush.profile.v18', 'galactic-rush.profile.v32'], ['galactic-rush.v18', 'galactic-rush.v32']];
const FROM_V17 = [['galactic-rush.profile.v17', 'galactic-rush.profile.v32'], ['galactic-rush.v17', 'galactic-rush.v32']];
const FROM_V16 = [['galactic-rush.profile.v16', 'galactic-rush.profile.v32'], ['galactic-rush.v16', 'galactic-rush.v32']];
const FROM_V15 = [['galactic-rush.profile.v15', 'galactic-rush.profile.v32'], ['galactic-rush.v15', 'galactic-rush.v32']];
const FROM_V14 = [['galactic-rush.profile.v14', 'galactic-rush.profile.v32'], ['galactic-rush.v14', 'galactic-rush.v32']];
const FROM_V13 = [['galactic-rush.profile.v13', 'galactic-rush.profile.v32'], ['galactic-rush.v13', 'galactic-rush.v32']];
const FROM_V12 = RENAME;
const NOT_COPIED = /^galactic-rush\.v(1[3-9]|2[0-9]|3[01])\.v(1[2-9]|2[0-9]|30)-copied$/; // V13's to V31's own markers of their copies
export const SAVE_KEY = 'galactic-rush.v32', COPIED_KEY = 'galactic-rush.v32.v31-copied';
const mapKey = (k, table) => { for (const [from, to] of table) if (k === from || k.startsWith(from + '.')) return to + k.slice(from.length); return k; };
// the key V32 really stores a key under
export function v32Key(k) { return typeof k === 'string' ? mapKey(k, RENAME) : k; }

export function installSaveKeys(g = globalThis) {
  const S = g.Storage; if (!S || !S.prototype || S.prototype.galacticRushV32) return false;
  const P = S.prototype, get = P.getItem, set = P.setItem, del = P.removeItem;
  try { // the one-time copy of V31's (else V30's, V29's, V28's, V27's, V26's, V25's, V24's, V23's, V22's, V21's, V20's, V19's, V18's, V17's, V16's, V15's, V14's, V13's, V12's) saves, with the storage's own, unrenamed methods; never over something V32 has already saved
    const ls = g.localStorage;
    if (ls && get.call(ls, COPIED_KEY) == null) { const names = []; for (let i = 0; i < ls.length; i++) names.push(ls.key(i)); const copied = [];
      for (const table of [FROM_V31, FROM_V30, FROM_V29, FROM_V28, FROM_V27, FROM_V26, FROM_V25, FROM_V24, FROM_V23, FROM_V22, FROM_V21, FROM_V20, FROM_V19, FROM_V18, FROM_V17, FROM_V16, FROM_V15, FROM_V14, FROM_V13, FROM_V12]) for (const k of names) {
        if (NOT_COPIED.test(k)) continue; const to = mapKey(k, table);
        if (to !== k && get.call(ls, to) == null) { set.call(ls, to, get.call(ls, k)); copied.push(k); } }
      set.call(ls, COPIED_KEY, JSON.stringify({ at: Date.now(), keys: copied })); }
  } catch (e) { /* storage blocked or full: V32 starts with what it can read; the copy is tried again next time */ }
  P.getItem = function (k) { return get.call(this, v32Key(k)); };
  P.setItem = function (k, v) { return set.call(this, v32Key(k), v); };
  P.removeItem = function (k) { return del.call(this, v32Key(k)); };
  Object.defineProperty(P, 'galacticRushV32', { value: true });
  return true;
}
installSaveKeys();
