'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseHTML } = require('linkedom');
const { createController, KEY_STORAGE_KEY } = require('../js/routing.js');
const { findExactMunicipality } = require('../js/maps.js');
const { DEFAULT, calculate } = require('../js/calculator.js');

const settle = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const candidate = (name, lon = 17.20464, lat = 50.22937, extra = {}) => ({
  name, position: { lon, lat }, type: 'regional.municipality',
  label: 'obec', location: 'Česko', ...extra,
});
const origin = () => candidate('Jeseník');
const destination = () => candidate('Olomouc', 17.25088, 49.59378);
const result = (lengthMeters = 100001, restricted = false) => ({
  lengthMeters, distanceKm: lengthMeters / 1000, durationSeconds: 5401,
  start: origin().position, end: destination().position, restricted,
});
const blankRoute = () => ({
  originQuery: '', destinationQuery: '', originName: '', destinationName: '',
  startLon: null, startLat: null, endLon: null, endLat: null,
  lengthMeters: null, durationSeconds: null, calculatedAt: '', restricted: false,
});
const initialState = () => ({
  job: { address: 'Olomouc', distance: 45, distanceSource: 'manual', route: blankRoute() },
  rates: { originAddress: 'Jeseník' },
});

function harness({ state = initialState(), key = 'fixture-map-key', storage, overrides = {} } = {}) {
  const { window, document } = parseHTML(`<html><body>
    <input id="job_address"><input id="job_distance" type="number"><input id="rates_originAddress">
    <button id="calculateRoute" type="button">Spočítat trasu</button>
    <span id="routeOriginName"></span><p id="routeStatus"></p><div id="routeCandidates"></div>
    <details id="mapySettings"><input id="mapyApiKey"><button id="saveMapyKey" type="button">Uložit</button>
    <button id="removeMapyKey" type="button" hidden>Odebrat</button><p id="mapyKeyStatus"></p></details>
    </body></html>`);
  const stored = new Map(key ? [[KEY_STORAGE_KEY, key]] : []);
  const localStorage = storage || {
    getItem: name => stored.get(name) || null,
    setItem: (name, value) => stored.set(name, value),
    removeItem: name => stored.delete(name),
  };
  const calls = { geocode: [], route: [], changes: [], openSettings: 0 };
  const api = {
    findExactMunicipality,
    geocode(query, options) {
      calls.geocode.push({ query, options });
      return overrides.geocode ? overrides.geocode(query, options)
        : Promise.resolve(options.municipalitiesOnly ? [origin()] : [destination()]);
    },
    route(start, end, options) {
      calls.route.push({ start, end, options });
      return overrides.route ? overrides.route(start, end, options) : Promise.resolve(result());
    },
  };
  let currentState = state;
  let controller;
  controller = createController({
    document, api, storage: localStorage, getState: () => currentState,
    onChange: () => { calls.changes.push(JSON.stringify(currentState)); controller.render(); },
    onOpenSettings: () => { calls.openSettings += 1; },
  });
  const get = id => document.getElementById(id);
  controller.attach();
  return {
    document, window, controller, calls, stored, get,
    get state() { return currentState; },
    replaceState(value) { currentState = value; },
    input(scope, field, value) {
      currentState[scope][field] = value;
      if (get(`${scope}_${field}`)) get(`${scope}_${field}`).value = value === null ? '' : String(value);
      controller.handleInput(scope, field);
      controller.render();
    },
    select(id, value) {
      for (const option of get(id).querySelectorAll('option')) option.selected = option.value === value;
      get(id).dispatchEvent(new window.Event('change', { bubbles: true }));
    },
    saveKey(value) { get('mapyApiKey').value = value; get('saveMapyKey').click(); },
  };
}

test('routing preserves the metre boundary, saves verified endpoints and shows the actual route', async () => {
  const app = harness();
  const pending = app.controller.requestRoute();
  assert.equal(app.state.job.distance, null);
  assert.equal(app.state.job.distanceSource, 'mapy');
  assert.equal(app.calls.changes.length, 1);
  assert.equal(app.get('calculateRoute').disabled, true);
  await pending;
  assert.equal(app.calls.geocode.length, 2);
  assert.equal(app.calls.geocode[0].query, 'Jeseník');
  assert.equal(app.calls.geocode[0].options.municipalitiesOnly, true);
  assert.equal(app.calls.geocode[1].query, 'Olomouc');
  assert.equal(app.calls.route.length, 1);
  assert.equal(app.state.job.distance, 100.001);
  assert.equal(app.state.job.route.lengthMeters, 100001);
  assert.equal(app.state.job.route.durationSeconds, 5401);
  assert.equal(app.state.job.route.startLon, origin().position.lon);
  assert.equal(app.state.job.route.endLat, destination().position.lat);
  assert.ok(Number.isFinite(Date.parse(app.state.job.route.calculatedAt)));
  assert.equal(app.get('job_distance').value, '100.001');
  assert.equal(app.get('routeStatus').dataset.source, 'mapy');
  assert.equal(app.get('routeStatus').dataset.state, 'ready');
  assert.match(app.get('routeStatus').textContent, /Jeseník, Česko → Olomouc, Česko; 100,001 km/);
  assert.match(app.get('routeStatus').textContent, /1 h 31 min/);
  assert.equal(app.get('calculateRoute').disabled, false);
  assert.equal(app.calls.changes.length, 2);
  assert.ok(app.calls.changes.every(value => !value.includes('fixture-map-key')));
});

test('without a key the controller opens settings without making calls or clearing manual km', async () => {
  const app = harness({ key: '' });
  assert.match(app.get('routeStatus').textContent, /Vzdálenost zadaná ručně\. Pro Mapy.com vložte klíč v Nastavení\./);
  await app.controller.requestRoute();
  assert.equal(app.calls.openSettings, 1);
  assert.equal(app.get('mapySettings').open, true);
  assert.equal(app.calls.geocode.length, 0);
  assert.equal(app.calls.route.length, 0);
  assert.equal(app.calls.changes.length, 0);
  assert.equal(app.state.job.distance, 45);
});

test('keys remain in the separate storage slot and never refill DOM or serializable job state', async () => {
  const app = harness({ key: '' });
  const before = JSON.stringify(app.state);
  assert.equal(app.get('removeMapyKey').hidden, true);
  app.saveKey('  synthetic-new-key  ');
  assert.equal(app.stored.size, 1);
  assert.equal(app.stored.get('pur-kalkulacka-mapy-key-v1'), 'synthetic-new-key');
  assert.equal(app.get('mapyApiKey').value, '');
  assert.equal(app.get('mapyApiKey').type, 'password');
  assert.equal(app.get('removeMapyKey').hidden, false);
  assert.equal(app.get('removeMapyKey').disabled, false);
  assert.equal(JSON.stringify(app.state), before);
  assert.doesNotMatch(app.document.documentElement.outerHTML, /synthetic-new-key/);
  app.controller.render();
  app.controller.attach();
  assert.equal(app.get('mapyApiKey').value, '');
  await app.controller.requestRoute();
  assert.equal(app.calls.route[0].options.apiKey, 'synthetic-new-key');
  assert.doesNotMatch(JSON.stringify(app.state), /synthetic-new-key|fixture-map-key/);
  app.get('removeMapyKey').click();
  assert.equal(app.stored.has(KEY_STORAGE_KEY), false);
  assert.equal(app.get('mapyApiKey').value, '');
  assert.equal(app.get('removeMapyKey').hidden, true);
  assert.equal(app.get('removeMapyKey').disabled, true);
  const requests = app.calls.geocode.length;
  await app.controller.requestRoute();
  assert.equal(app.calls.geocode.length, requests);
  assert.equal(app.calls.openSettings, 1);
});

test('blocked storage supports a session-only key and displays no raw storage error', async () => {
  let writes = 0;
  const app = harness({ key: '', storage: {
    getItem() { throw new Error('private-error-body'); },
    setItem() { writes += 1; throw new Error('private-error-body'); },
    removeItem() { throw new Error('private-error-body'); },
  } });
  assert.match(app.get('mapyKeyStatus').textContent, /jen do obnovení/);
  app.saveKey('synthetic-session-key');
  assert.equal(writes, 0);
  assert.match(app.get('mapyKeyStatus').textContent, /jen do obnovení/);
  await app.controller.requestRoute();
  assert.equal(app.calls.route[0].options.apiKey, 'synthetic-session-key');
  assert.equal(app.state.job.distance, 100.001);
  assert.doesNotMatch(app.document.documentElement.outerHTML, /private-error-body|synthetic-session-key/);
  app.get('removeMapyKey').click();
  await app.controller.requestRoute();
  assert.equal(app.calls.openSettings, 1);
  assert.doesNotMatch(JSON.stringify(app.state), /synthetic-session-key/);
});

test('ambiguous destinations require explicit selection and candidate text cannot create HTML', async () => {
  const first = candidate('Dlouhá 1', 17.1, 49.5, { type: 'regional.address', label: 'adresa', location: 'Obec A' });
  const second = candidate('<img src=x onerror=alert(1)>', 17.2, 49.6, {
    type: 'regional.address', label: '<script>bad</script>', location: 'Obec B & okolí',
  });
  const app = harness({ overrides: { geocode: async (_query, options) => options.municipalitiesOnly ? [origin()] : [first, second] } });
  await app.controller.requestRoute();
  assert.equal(app.calls.route.length, 0);
  assert.equal(app.get('routeCandidates').hidden, false);
  assert.equal(app.get('mapyOriginCandidate').value, '0');
  assert.equal(app.get('mapyDestinationCandidate').value, '');
  assert.equal(app.document.querySelector('#routeCandidates img'), null);
  assert.equal(app.document.querySelector('#routeCandidates script'), null);
  app.get('confirmRouteCandidates').click();
  assert.match(app.get('routeStatus').textContent, /Vyberte výchozí město i místo zakázky/);
  assert.equal(app.calls.route.length, 0);
  app.select('mapyDestinationCandidate', '1');
  app.get('confirmRouteCandidates').click();
  await settle();
  assert.equal(app.calls.route.length, 1);
  assert.deepEqual(app.calls.route[0].end, second.position);
  assert.equal(app.state.job.route.destinationName, `${second.name}, ${second.location}`);
  assert.equal(app.document.querySelector('#routeStatus img'), null);
  assert.equal(app.get('routeCandidates').hidden, true);
});

test('a different municipality is never silently selected even if it is the only origin result', async () => {
  const different = candidate('Jeseník nad Odrou', 17.9, 49.6);
  const app = harness({ overrides: { geocode: async (_query, options) => options.municipalitiesOnly ? [different] : [destination()] } });
  await app.controller.requestRoute();
  assert.equal(app.calls.route.length, 0);
  assert.equal(app.get('mapyOriginCandidate').value, '');
  assert.equal(app.get('mapyDestinationCandidate').value, '0');
  app.select('mapyOriginCandidate', '0');
  app.get('confirmRouteCandidates').click();
  await settle();
  assert.equal(app.calls.route.length, 1);
  assert.match(app.get('routeStatus').textContent, /Jeseník nad Odrou/);
});

test('latest address wins over a late response to the previous route', async () => {
  const old = deferred();
  let routes = 0;
  const app = harness({ overrides: { route: () => ++routes === 1 ? old.promise : Promise.resolve(result(98765)) } });
  const pending = app.controller.requestRoute();
  await settle();
  assert.equal(app.calls.route.length, 1);
  app.input('job', 'address', 'Brno');
  assert.equal(app.calls.route[0].options.signal.aborted, true);
  assert.equal(app.state.job.distance, null);
  await app.controller.requestRoute();
  assert.equal(app.state.job.distance, 98.765);
  old.resolve(result(555555));
  await pending;
  assert.equal(app.state.job.distance, 98.765);
  assert.equal(app.state.job.route.destinationQuery, 'Brno');
  assert.doesNotMatch(app.get('routeStatus').textContent, /555/);
  assert.equal(app.calls.changes.length, 3);
});

test('manual km cancel routing and a late success or failure cannot replace them', async t => {
  for (const outcome of ['success', 'failure']) await t.test(outcome, async () => {
    const old = deferred();
    const app = harness({ overrides: { route: () => old.promise } });
    const pending = app.controller.requestRoute();
    await settle();
    app.input('job', 'distance', 42.125);
    assert.equal(app.calls.route[0].options.signal.aborted, true);
    assert.equal(app.calls.changes.length, 1, 'handleInput must not call onChange');
    if (outcome === 'success') old.resolve(result());
    else old.reject({ code: 'AUTHORIZATION', message: 'secret-key' });
    await pending;
    assert.equal(app.state.job.distance, 42.125);
    assert.equal(app.state.job.distanceSource, 'manual');
    assert.deepEqual(app.state.job.route, blankRoute());
    assert.equal(app.get('job_distance').value, '42.125');
    assert.equal(app.get('routeStatus').dataset.state, 'manual');
    assert.equal(app.get('calculateRoute').disabled, false);
    assert.doesNotMatch(app.get('routeStatus').textContent, /odmítly|secret-key/);
  });
});

test('rebuilding the form for a new job aborts work and prevents old state or UI updates', async () => {
  const old = deferred();
  const app = harness({ overrides: { route: () => old.promise } });
  const pending = app.controller.requestRoute();
  await settle();
  const previous = app.state;
  const next = initialState();
  next.job.address = 'Nová zakázka';
  next.job.distance = 12;
  app.replaceState(next);
  app.controller.attach();
  assert.equal(app.calls.route[0].options.signal.aborted, true);
  old.resolve(result());
  await pending;
  assert.equal(previous.job.distance, null);
  assert.equal(next.job.distance, 12);
  assert.equal(next.job.distanceSource, 'manual');
  assert.equal(app.get('job_distance').value, '12');
  assert.equal(app.calls.changes.length, 1);
  assert.equal(app.get('routeCandidates').hidden, true);
});

test('changing the origin invalidates a Mapy route but preserves deliberate manual distance', async () => {
  const app = harness();
  await app.controller.requestRoute();
  app.input('rates', 'originAddress', 'Praha');
  assert.equal(app.state.job.distance, null);
  assert.deepEqual(app.state.job.route, blankRoute());
  assert.equal(app.get('routeOriginName').textContent, 'Praha');
  assert.doesNotMatch(app.get('routeStatus').textContent, /100,001/);
  app.input('job', 'distance', 25);
  app.input('rates', 'originAddress', 'Brno');
  assert.equal(app.state.job.distance, 25);
  assert.equal(app.state.job.distanceSource, 'manual');
  assert.equal(app.calls.changes.length, 2);
});

test('key replacement cancels an active request and only the new key is used next', async () => {
  const old = deferred();
  let routes = 0;
  const app = harness({ overrides: { route: () => ++routes === 1 ? old.promise : Promise.resolve(result(55000)) } });
  const pending = app.controller.requestRoute();
  await settle();
  app.saveKey('replacement-fixture-key');
  assert.equal(app.calls.route[0].options.signal.aborted, true);
  old.resolve(result(999999));
  await pending;
  assert.equal(app.state.job.distance, null);
  await app.controller.requestRoute();
  assert.equal(app.calls.route[1].options.apiKey, 'replacement-fixture-key');
  assert.equal(app.state.job.distance, 55);
  assert.doesNotMatch(JSON.stringify(app.state), /replacement-fixture-key/);
});

test('address blur starts one lookup even after repeated attach and a simultaneous explicit request', async () => {
  const gate = deferred();
  const state = initialState();
  state.job.distance = null;
  const app = harness({ state, overrides: { route: () => gate.promise } });
  app.controller.attach();
  app.controller.attach();
  app.get('job_address').dispatchEvent(new app.window.Event('blur'));
  const pending = app.controller.requestRoute();
  await settle();
  assert.equal(app.calls.geocode.length, 2);
  assert.equal(app.calls.route.length, 1);
  gate.resolve(result());
  await pending;
  assert.equal(app.state.job.distance, 100.001);
  app.get('job_address').dispatchEvent(new app.window.Event('blur'));
  await settle();
  assert.equal(app.calls.geocode.length, 2, 'existing distance must not trigger another lookup');
});

test('persisted route renders without fetching and invalidated persisted route cannot retain old km', async () => {
  const app = harness({ overrides: { route: async () => result(100001, true) } });
  await app.controller.requestRoute();
  const saved = structuredClone(app.state);
  saved.rates.originAddress = '  JESENI\u0301K  ';
  const restored = harness({ state: saved, key: '' });
  restored.controller.render();
  restored.controller.attach();
  assert.equal(restored.calls.geocode.length, 0);
  assert.equal(restored.state.job.distance, 100.001);
  assert.equal(restored.get('routeStatus').dataset.state, 'warning');
  assert.match(restored.get('routeStatus').textContent, /omezeným přístupem/);
  const differentAddress = structuredClone(saved);
  differentAddress.job.address = 'Praha';
  const invalid = harness({ state: differentAddress });
  assert.equal(invalid.state.job.distance, null);
  assert.deepEqual(invalid.state.job.route, blankRoute());
  assert.equal(invalid.calls.geocode.length, 0);
  assert.doesNotMatch(invalid.get('routeStatus').textContent, /100,001|omezeným přístupem/);
  const roundedDistance = structuredClone(saved);
  roundedDistance.job.distance = 100;
  assert.equal(harness({ state: roundedDistance }).state.job.distance, null);
});

test('a failed refresh restores the verified saved route and price with an explicit cached-data warning', async () => {
  let routes = 0;
  const app = harness({ overrides: { route: async () => {
    if (++routes > 1) throw { code: 'NETWORK', message: 'private-error-key' };
    return result(100001, true);
  } } });
  await app.controller.requestRoute();
  const previous = structuredClone(app.state.job);
  const price = () => calculate({ ...structuredClone(DEFAULT.job), ...app.state.job },
    { ...structuredClone(DEFAULT.rates), ...app.state.rates }).price;
  const previousPrice = price();
  assert.ok(Number.isFinite(previousPrice) && previousPrice > 0);
  await app.controller.requestRoute();
  assert.deepEqual(app.state.job, previous);
  assert.equal(price(), previousPrice);
  assert.deepEqual(JSON.parse(app.calls.changes.at(-1)).job, previous);
  assert.equal(app.get('job_distance').value, '100.001');
  assert.equal(app.get('routeStatus').dataset.state, 'warning');
  assert.match(app.get('routeStatus').textContent, /Načtení se nezdařilo; ponechána poslední uložená vzdálenost 100,001 km/);
  assert.match(app.get('routeStatus').textContent, /jsou nedostupné/);
  assert.match(app.get('routeStatus').textContent, /Jeseník, Česko → Olomouc, Česko/);
  assert.match(app.get('routeStatus').textContent, /omezeným přístupem/);
  assert.doesNotMatch(app.get('routeStatus').textContent, /private-error-key/);
  assert.equal(app.calls.changes.length, 4, 'the restored result must be saved after the failed refresh');
});

test('failure for an actually changed address never restores the earlier route', async () => {
  let routes = 0;
  const app = harness({ overrides: { route: async () => {
    if (++routes > 1) throw { code: 'NETWORK' };
    return result();
  } } });
  await app.controller.requestRoute();
  app.input('job', 'address', 'Brno');
  await app.controller.requestRoute();
  assert.equal(app.state.job.distance, null);
  assert.deepEqual(app.state.job.route, blankRoute());
  assert.match(app.get('routeStatus').textContent, /jsou nedostupné/);
  assert.doesNotMatch(app.get('routeStatus').textContent, /ponechána|100,001/);
});

test('a delayed refresh failure cannot restore old data over a later edit or another job', async t => {
  for (const change of ['address', 'origin', 'manual km', 'new job']) await t.test(change, async () => {
    const failed = deferred();
    let routes = 0;
    const app = harness({ overrides: { route: () => ++routes === 1 ? Promise.resolve(result()) : failed.promise } });
    await app.controller.requestRoute();
    const pending = app.controller.requestRoute();
    await settle();
    if (change === 'address') app.input('job', 'address', 'Brno');
    else if (change === 'origin') app.input('rates', 'originAddress', 'Praha');
    else if (change === 'manual km') app.input('job', 'distance', 27.5);
    else {
      const next = initialState();
      next.job.address = 'Nová nabídka';
      next.job.distance = 12;
      app.replaceState(next);
      app.controller.attach();
    }
    const afterEdit = structuredClone(app.state);
    const saves = app.calls.changes.length;
    assert.equal(app.calls.route[1].options.signal.aborted, true);
    failed.reject({ code: 'NETWORK', message: 'private-error-key' });
    await pending;
    assert.deepEqual(app.state, afterEdit);
    assert.equal(app.calls.changes.length, saves, 'a stale failure must not save its rollback');
    assert.doesNotMatch(app.get('routeStatus').textContent, /ponechána|100,001|private-error-key/);
  });
});

test('empty results and API errors stay Czech, sanitized, and leave the distance missing', async t => {
  const cases = [
    ['no origin', async (_query, options) => options.municipalitiesOnly ? [] : [destination()], /Výchozí město se nepodařilo najít/],
    ['no destination', async (_query, options) => options.municipalitiesOnly ? [origin()] : [], /Adresa zakázky se nenašla/],
    ['authorization', async () => { throw { code: 'AUTHORIZATION', message: 'private-api-key' }; }, /odmítly přístup/],
    ['rate limit', async () => { throw { code: 'RATE_LIMIT', message: 'private-api-key' }; }, /dočasně omezily/],
    ['timeout', async () => { throw { code: 'TIMEOUT', message: 'private-api-key' }; }, /neodpověděly včas/],
    ['abort', async () => { throw { name: 'AbortError', message: 'private-api-key' }; }, /bylo zrušeno/],
    ['unknown', async () => { throw new Error('private-api-key'); }, /jsou nedostupné/],
  ];
  for (const [name, geocode, message] of cases) await t.test(name, async () => {
    const app = harness({ overrides: { geocode } });
    await app.controller.requestRoute();
    assert.equal(app.state.job.distance, null);
    assert.equal(app.calls.route.length, 0);
    assert.match(app.get('routeStatus').textContent, message);
    assert.doesNotMatch(app.get('routeStatus').textContent, /private-api-key/);
    assert.equal(app.get('calculateRoute').disabled, false);
    assert.equal(app.get('routeStatus').getAttribute('aria-busy'), 'false');
  });
});

test('malformed adapter responses cannot enter job distance or persisted route metadata', async t => {
  for (const [name, bad] of [
    ['rounded km', { ...result(), distanceKm: 100 }],
    ['nonfinite length', { ...result(), lengthMeters: Infinity }],
    ['negative duration', { ...result(), durationSeconds: -1 }],
    ['malformed restricted flag', { ...result(), restricted: 'false' }],
  ]) await t.test(name, async () => {
    const app = harness({ overrides: { route: async () => bad } });
    await app.controller.requestRoute();
    assert.equal(app.state.job.distance, null);
    assert.deepEqual(app.state.job.route, blankRoute());
    assert.match(app.get('routeStatus').textContent, /neplatné údaje/);
    assert.equal(app.calls.changes.length, 1);
  });
});
