// GALACTIC RUSH V13 — runs the Battle Royale collision audit (tests/v13-collision-audit.mjs) as part of `npm test`,
// with one flight per building (the README's numbers come from three: --runs=3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('the Neon Spire arena collides where it is drawn, and nothing is flown or shot through', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('./v13-collision-audit.mjs', import.meta.url)), '--runs=1'], { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.match(out, /collision audit passed/, out);
});
