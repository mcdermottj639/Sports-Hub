'use strict';
// This release's app files come from the device. A new release, the page and the data still come from the site.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(require.resolve('../sw.js'), 'utf8');
const HOME = 'https://mcdermottj639.github.io/Sports-Hub/';
const NOW = Number(source.match(/sportshub-v(\d+)/)[1]), OLD = NOW - 1, NEXT = NOW + 1;
const html = v => `<link rel="icon" href="icon-192.png?v=9"><script src="app.js?v=${v}"></script>`; // the icon has a number of its own
const at = minutes => new Date(Date.parse('2026-12-24T17:00:00Z') + minutes * 60000).toUTCString();

// A site that publishes, a device that keeps files, and the worker of any release.
function phone() {
  const site = { files:{}, down:false, asked:[] }, boxes = new Map();
  const full = r => new URL(typeof r === 'string' ? r : r.url, HOME).href, bare = u => u.split('?')[0];
  const box = name => {
    if (!boxes.has(name)) boxes.set(name, new Map());
    const map = boxes.get(name);
    return {
      match:async (r, o) => { const k = full(r), hit = map.has(k) ? k : o?.ignoreSearch && [...map.keys()].find(x => bare(x) === bare(k)); return hit ? map.get(hit).clone() : undefined; },
      put:async (r, res) => { map.set(full(r), res); }, keys:async () => [...map.keys()].map(u => ({ url:u })),
    };
  };
  const caches = {
    open:async name => box(name), keys:async () => [...boxes.keys()], delete:async name => boxes.delete(name),
    match:async (r, o) => { for (const name of boxes.keys()) { const hit = await box(name).match(r, o); if (hit) return hit; } },
  };
  function worker(release = NOW) {
    const on = {}, ctx = vm.createContext({
      caches, URL, console, self:{ location:new URL(HOME), clients:{ claim:async () => {} }, skipWaiting() {}, addEventListener:(type, f) => { on[type] = f; } },
      fetch:async req => {
        site.asked.push(req.url.replace(HOME, ''));
        if (site.down) throw new TypeError('no signal');
        const [text, time] = site.files[bare(req.url).replace(HOME, '')] || [];
        return Object.defineProperty(new Response(text ?? 'missing', { status:text == null ? 404 : 200, headers:{ 'last-modified':time || '' } }), 'type', { value:'basic' });
      },
    });
    vm.runInContext(source.replaceAll(`sportshub-v${NOW}`, `sportshub-v${release}`), ctx);
    const wait = async run => { const all = []; let answer; run({ waitUntil:p => all.push(p), respondWith:p => { answer = p; } }); const res = await answer; await Promise.all(all); return res; };
    const get = async (path, mode = 'cors') => (await wait(e => on.fetch(Object.assign(e, { request:{ method:'GET', mode, url:HOME + path } }))))?.text();
    return { get, activate:() => wait(e => on.activate(e)),
      // What a visit asks for: the page, then this release's files, a font and a data file.
      open:async (v = release) => ({ page:await get('', 'navigate'), app:await get(`app.js?v=${v}`), font:await get('fonts/400.woff'), data:await get('data/x.json') }) };
  }
  const publish = (v, data, time) => { site.files = { '':[html(v), time], 'app.js':[`app ${v}`, time], 'fonts/400.woff':['font', time], 'data/x.json':[data, time] }; };
  const asked = () => site.asked.splice(0);
  return { site, boxes, worker, publish, asked };
}

test('the app files of this release come down once; the page and the data are asked for each time', async () => {
  const p = phone(), w = p.worker();
  p.publish(NOW, 'scores 1', at(0)); await w.open();
  assert.deepEqual(p.asked(), ['', `app.js?v=${NOW}`, 'fonts/400.woff', 'data/x.json']);
  p.publish(NOW, 'scores 2', at(60));
  assert.deepEqual(await w.open(), { page:html(NOW), app:`app ${NOW}`, font:'font', data:'scores 2' });
  assert.deepEqual(p.asked(), ['', 'data/x.json']);
});

test('with no signal the last visit opens again', async () => {
  const p = phone(), w = p.worker();
  p.publish(NOW, 'scores 1', at(0)); const first = await w.open();
  p.site.down = true;
  assert.deepEqual(await w.open(), first);
  assert.equal(await w.get('#/models', 'navigate'), html(NOW));
});

test('a new release is used on its first open and does not come down again on the second', async () => {
  const p = phone(), before = p.worker(OLD), after = p.worker(NOW);
  p.publish(OLD, 'scores 1', at(0)); await before.open();
  p.publish(NOW, 'scores 2', at(60));
  assert.equal((await before.open(NOW)).app, `app ${NOW}`); // the new page, still under the worker before it
  await after.activate();
  assert.deepEqual([...p.boxes.keys()], [`sportshub-v${NOW}`]);
  p.asked();
  assert.equal((await after.open()).app, `app ${NOW}`);
  assert.deepEqual(p.asked(), ['', 'fonts/400.woff', 'data/x.json']);
  assert.ok(![...p.boxes.get(`sportshub-v${NOW}`).keys()].some(u => u.includes(`v=${OLD}`)), 'the release before is gone');
});

test('right after an update the app still opens with no signal', async () => {
  const p = phone(), before = p.worker(OLD), after = p.worker(NOW);
  p.publish(OLD, 'scores 1', at(0)); await before.open();
  p.publish(NOW, 'scores 2', at(60)); await before.open(NOW); await after.activate();
  p.site.down = true;
  const { page, app, data } = await after.open();
  assert.deepEqual([page, app, data], [html(NOW), `app ${NOW}`, 'scores 2']);
});

test('an app left open updates behind the page, and that page still opens with no signal', async () => {
  const p = phone(), before = p.worker(OLD), after = p.worker(NOW);
  p.publish(OLD, 'scores 1', at(0)); await before.open();
  p.publish(OLD, 'scores 2', at(30)); await before.open(); // the page is newer than its saved files by now
  p.publish(NOW, 'scores 3', at(60)); await after.activate();
  p.site.down = true;
  const { page, app, data } = await after.open(OLD);
  assert.deepEqual([page, app, data], [html(OLD), `app ${OLD}`, 'scores 2']);
  p.site.down = false;
  assert.deepEqual(await after.open(), { page:html(NOW), app:`app ${NOW}`, font:'font', data:'scores 3' });
});

test('a file the site still sends from the release before is used, but not kept as the new one', async () => {
  const p = phone(), w = p.worker();
  p.publish(NOW, 'scores', at(60)); p.site.files['app.js'] = [`app ${OLD}`, at(0)];
  assert.equal((await w.open()).app, `app ${OLD}`);
  p.site.down = true;
  assert.equal((await w.open()).app, `app ${OLD}`, 'it is still there with no signal');
  p.site.down = false; p.publish(NOW, 'scores', at(60));
  assert.equal((await w.open()).app, `app ${NOW}`);
  // The same when the worker before it saved the late file.
  const q = phone(), before = q.worker(OLD), after = q.worker(NOW);
  q.publish(NOW, 'scores', at(60)); q.site.files['app.js'] = [`app ${OLD}`, at(0)]; await before.open(NOW); await after.activate();
  q.publish(NOW, 'scores', at(60));
  assert.equal((await after.open()).app, `app ${NOW}`);
});

test('a number from another release is never answered from the device while there is a signal', async () => {
  const p = phone(), w = p.worker();
  p.publish(NOW, 'scores', at(0)); await w.open(); p.asked();
  p.publish(NEXT, 'scores', at(60));
  assert.equal((await w.open(NEXT)).app, `app ${NEXT}`);
  assert.equal((await w.open(NEXT)).app, `app ${NEXT}`);
  assert.equal(p.asked().filter(u => u === `app.js?v=${NEXT}`).length, 2);
});

test('an error page is not kept', async () => {
  const p = phone(), w = p.worker();
  p.publish(NOW, 'scores', at(0)); delete p.site.files['app.js']; await w.open();
  p.publish(NOW, 'scores', at(0));
  assert.equal((await w.open()).app, `app ${NOW}`);
});
