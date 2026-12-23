#!/usr/bin/env node
// Builds a self-contained copy of the Market Check page for a private preview link: the
// page, its styles, script and fonts, with data/market-check.json written into the page
// so it opens without a single request. Lab tool. Nothing here reaches the live app.
//
// Run: node scripts/market-check-preview.mjs <out-dir>
// Prints the list of files to publish as JSON: [{ "as": "index.html", "path": "/abs/..." }, ...]

import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TITLE = 'Sports Hub Market Check (LAB)';
const SEARCH = 'A sports model scoreboard. A grid shows five leagues by three markets, each box labelled Edge, Watch, Forecast or Pass with its win-loss record; tapping a box opens tiles, a range bar and weekly bars. Below it, upcoming games are listed with projected scores and labelled picks, filterable by league. Navy and blue header, white cards, light and dark.';
const LIVE = 'https://mcdermottj639.github.io/Sports-Hub/';

/** The page with the numbers written in, a LAB mark in place of the back link, and no versioned asset URLs. */
export function previewHtml(html, doc) {
  if (!doc || !Array.isArray(doc.leagues)) throw new Error('market-check-preview: data/market-check.json is not a Market Check document');
  const data = JSON.stringify(doc).replace(/</g, '\\u003c');
  const out = html
    .replace(/^<!doctype html>/i, '<!DOCTYPE html>')
    .replace(/<title>[^<]*<\/title>/, () => `<title>${TITLE}</title>\n<meta name="claude:search" content="${SEARCH}">`)
    .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="data:,">')
    .replace(/(market-check\.(?:css|js))\?v=\d+/g, '$1')
    .replace(/<a class="mc-back"[^>]*>[^<]*<\/a>/, () => `<a class="mc-back" href="${LIVE}" aria-label="Open the live Sports Hub">LAB</a>`)
    .replace(/<script src="market-check\.js"><\/script>/, tag => `<script>window.MARKET_CHECK_DATA=${data};</script>\n${tag}`);
  for (const need of ['<!DOCTYPE html>', 'claude:search', 'window.MARKET_CHECK_DATA=', '>LAB</a>', 'href="market-check.css"']) {
    if (!out.includes(need)) throw new Error(`market-check-preview: the page changed and "${need}" was not written`);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = process.argv[2] && resolve(process.argv[2]);
  if (!out) throw new Error('usage: node scripts/market-check-preview.mjs <out-dir>');
  const read = f => readFileSync(join(ROOT, f), 'utf8');
  const css = read('market-check.css');
  const files = ['index.html', 'market-check.css', 'market-check.js', ...new Set([...css.matchAll(/url\((fonts\/[\w.-]+)\)/g)].map(m => m[1]))];
  mkdirSync(join(out, 'fonts'), { recursive: true });
  writeFileSync(join(out, 'index.html'), previewHtml(read('market-check.html'), JSON.parse(read('data/market-check.json'))));
  for (const f of files.slice(1)) copyFileSync(join(ROOT, f), join(out, f));
  console.log(JSON.stringify(files.map(f => ({ as: f, path: join(out, f) }))));
}
