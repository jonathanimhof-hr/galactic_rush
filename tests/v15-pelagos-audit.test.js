// GALACTIC RUSH V15 — runs the Battle Royale collision audit of Pelagos (tests/v15-pelagos-audit.mjs) as part of `npm test`,
// with one flight per building (the README's numbers come from three: --runs=3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('the Pelagos arena collides where it is drawn, and nothing is flown or shot through', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('./v15-pelagos-audit.mjs', import.meta.url)), '--runs=1'], { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.match(out, /collision audit passed/, out);
});
