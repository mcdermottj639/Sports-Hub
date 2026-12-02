'use strict';

// Apple HIG: iOS minimum text is 11pt/px; the live app must never declare smaller text.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const live = fs.readdirSync(root).filter((f) => /\.(css|js|html)$/.test(f) && f !== 'sw.js');

function px(value, unit) {
  const v = parseFloat(value);
  return unit === 'px' ? v : unit === 'pt' ? v * 4 / 3 : v * 16;
}

test('no live font-size or font shorthand is below 11px', () => {
  const offenders = [];
  for (const f of live) {
    const s = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of s.matchAll(/font-size\s*:\s*([0-9]*\.?[0-9]+)(px|rem|pt)/gi)) {
      if (px(m[1], m[2].toLowerCase()) < 11) offenders.push(`${f}: ${m[0]}`);
    }
    for (const m of s.matchAll(/(?<![-\w])font\s*:\s*(?:[a-z0-9]+\s+)*([0-9]*\.?[0-9]+)(px|rem|pt)\b/gi)) {
      if (px(m[1], m[2].toLowerCase()) < 11) offenders.push(`${f}: ${m[0]}`);
    }
    // relative em sizes must be floored with max(11px, ...) so they can never render below 11px
    for (const m of s.matchAll(/font-size\s*:\s*\.?[0-9.]+em/gi)) offenders.push(`${f}: ${m[0]} (use max(11px,...))`);
    for (const m of s.matchAll(/font-size="([0-9.]+)"/g)) {
      if (parseFloat(m[1]) < 11) offenders.push(`${f}: ${m[0]}`);
    }
  }
  assert.deepEqual(offenders.slice(0, 20), []);
});
