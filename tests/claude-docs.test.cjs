'use strict';
// Guards the December 23, 2026 split of CLAUDE.md: the page every chat loads stays short, the rules stay on it, and
// the moved text is still there word for word. Reads notes only, never app code.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const DIR = 'docs/claude';
const BUDGET = 25000;
const page = read('CLAUDE.md');
const notes = fs.readdirSync(path.join(root, DIR)).filter((f) => f.endsWith('.md'));
// Rules about Jack's yes, privacy, real money, live data, other people's access and releases. Word for word.
const RULES = [
  "SHIP TO LIVE BY DEFAULT.",
  "service-role keys, Vault values and fantasy cookies never enter git.",
  "Do not add paid sources or expose secrets.",
  "**No model identifier**",
  "Don't create PRs unless explicitly asked.",
  "**do not add a second application to this repo.**",
  "RLS and grants allow anonymous SELECT and deny anonymous writes.",
  "forecasts stay immutable.",
  "Immutable first-pregame `ai_predictions` rows are never rewritten.",
  "lives ONLY in the host's env vars — never in the repo;",
  "a GitHub Actions schedule waits on the owner's yes",
  "Forecasts only, no stake or advice wording",
  "never refit on a sample the change itself produced.",
  "Update only the authorized branch with `force: false`",
  "Bump `APP_VERSION` in `app.js`",
  "Check the Pages build before saying the change is live.",
  "then redeploy the shim with the new commit hash, JWT verification on.",
  "do not promote based merely on reaching 150 games.",
];

test('CLAUDE.md stays short', () => {
  assert.ok(page.length <= BUDGET, `CLAUDE.md is ${page.length} characters, the limit is ${BUDGET}. Put release notes and reference text in ${DIR}/.`);
});

test('release notes are not on CLAUDE.md', () => {
  assert.deepEqual(page.split('\n').filter((l) => /^#{2,4} v\d{2,}\b/.test(l)), [], `A release entry belongs in ${DIR}/release-log.md`);
});

test('the rules are still on CLAUDE.md, word for word', () => {
  const flat = page.replace(/^\s*(?:>\s?)+/gm, '').replace(/\s+/g, ' ');
  for (const r of RULES) assert.ok(flat.includes(r), 'missing rule: ' + r);
});

test('CLAUDE.md sends you to every notes file, and every file it names exists', () => {
  const named = new Set((page.match(new RegExp(DIR + '/[a-z-]+\\.md', 'g')) || []).map((x) => x.slice(DIR.length + 1)));
  for (const f of named) assert.ok(notes.includes(f), `CLAUDE.md names ${DIR}/${f}, which does not exist`);
  for (const f of notes) assert.ok(page.includes(f), `CLAUDE.md does not mention ${f}`);
  for (const f of notes) assert.match(read(`${DIR}/${f}`), /ARCHIVE \/ REFERENCE — not default context/, f);
});

test('the moved text is unchanged: every block in MIGRATION.json still has its hash', () => {
  const m = JSON.parse(read(`${DIR}/MIGRATION.json`));
  let next = 1;
  for (const b of m.blocks) {
    assert.equal(b.origLines[0], next, 'blocks cover the original in order, with no gap and no overlap');
    assert.equal(b.origLines[1] - b.origLines[0] + 1, b.lines);
    next = b.origLines[1] + 1;
    if (b.edited) continue;                                    // changed on purpose in that release
    const lines = read(b.file).split('\n'), at = lines.indexOf(`<!-- original lines ${b.origLines.join('-')} -->`) + 1;
    assert.ok(at > 0, `${b.file}: the marker for original lines ${b.origLines.join('-')} is gone`);
    const hash = crypto.createHash('sha256').update(lines.slice(at, at + b.lines).join('\n')).digest('hex');
    assert.equal(hash, b.sha256, `${b.file}: original lines ${b.origLines.join('-')} changed. If that was on purpose, add "edited": "<release>" to this block in ${DIR}/MIGRATION.json`);
  }
  assert.equal(next, m.sourceLines + 1, 'blocks cover every original line');
});
