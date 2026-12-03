'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const storage = require('../js/storage.js');
const { DEFAULT } = require('../js/calculator.js');

function memory(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}

test('legacy settings and draft migrate without losing zeroes, nulls or ARES metadata', () => {
  const old = structuredClone(DEFAULT);
  old.job.customer = 'Firma ze staré nabídky';
  old.job.distance = 0;
  old.rates.km = 0;
  old.rates.covers[0][2] = null;
  old.rates.foams[0].price = 101.25;
  old.customerAres = { ico: '12345678', fields: { customer: old.job.customer } };
  const store = memory({ [storage.KEYS.legacy]: JSON.stringify(old) });
  const loaded = storage.load(store, DEFAULT);
  assert.equal(loaded.migrated, true);
  assert.equal(loaded.state.job.customer, old.job.customer);
  assert.equal(loaded.state.job.distance, 0);
  assert.equal(loaded.state.rates.km, 0);
  assert.equal(loaded.state.rates.covers[0][2], null);
  assert.equal(loaded.state.rates.foams[0].price, 101.25);
  assert.equal(loaded.state.job.offerFormat, 'summary');
  assert.equal(loaded.state.job.includeAlternatives, false);
  assert.equal(loaded.state.rates.offerTerms, storage.DEFAULT_TERMS);
  assert.deepEqual(loaded.state.customerAres, old.customerAres);
  assert.equal(loaded.save(loaded.state).ok, true);
  assert.equal(storage.load(store, DEFAULT).migrated, false);
  assert.equal(store.getItem(storage.KEYS.legacy), JSON.stringify(old));
  assert.deepEqual(storage.load(store, DEFAULT).state, loaded.state);
});

test('new offer retains all rates and document preferences but clears customer identity', () => {
  const original = storage.defaults(DEFAULT);
  Object.assign(original.job, { customer: 'Zákazník', customerIco: '12345678', address: 'Stavba', number: '2026-7', detail: 'Poznámka', area: 333, offerFormat: 'detailed', includeAlternatives: true });
  original.rates.supplier = 'Moje firma';
  original.rates.crewCost = 7543;
  original.rates.logo = 'data:image/png;base64,abc=';
  original.rates.offerTerms = 'Vlastní podmínky.';
  original.customerAres = { ico: '12345678', fields: {} };
  const result = storage.newOffer(original, DEFAULT, '2026-12-03');
  assert.deepEqual(result.rates, original.rates);
  assert.notEqual(result.rates, original.rates);
  for (const key of ['customer', 'customerAddress', 'customerIco', 'customerDic', 'address', 'number', 'detail', 'contact']) assert.ok(!result.job[key], key);
  assert.equal(result.customerAres, undefined);
  assert.equal(result.job.area, DEFAULT.job.area);
  assert.equal(result.job.date, '2026-12-03');
  assert.equal(result.job.offerFormat, 'detailed');
  assert.equal(result.job.includeAlternatives, true);
  assert.equal(original.job.customer, 'Zákazník');
});

test('backup round-trip preserves settings and excludes unknown keys', () => {
  const state = storage.defaults(DEFAULT);
  state.rates.foams[1].polyD = 0;
  state.job.manualPerf = null;
  const result = storage.importBackup(storage.exportBackup(state, '2026-12-03T10:00:00Z'), DEFAULT);
  assert.deepEqual(result, state);
  assert.throws(() => storage.importBackup('not json', DEFAULT), /JSON/);
  assert.throws(() => storage.importBackup('{"application":"Other","version":1}', DEFAULT), /podporovaná/);
  assert.throws(() => storage.importBackup('{"application":"PURkalkulacka","version":1,"state":{}}', DEFAULT), /nabídku/);
  const payload = JSON.parse(storage.exportBackup(state));
  payload.state.rates.logo = 'data:image/svg+xml;base64,ABC';
  payload.state.rates.unknown = 'ignored';
  const cleaned = storage.importBackup(JSON.stringify(payload), DEFAULT);
  assert.equal(cleaned.rates.logo, '');
  assert.equal(cleaned.rates.unknown, undefined);
});

test('corrupt saved data produces a visible warning without being overwritten on load', () => {
  const store = memory({ [storage.KEYS.legacy]: '{broken' });
  const loaded = storage.load(store, DEFAULT);
  assert.ok(loaded.warning);
  assert.equal(store.getItem(storage.KEYS.legacy), '{broken');
  assert.equal(store.getItem(storage.KEYS.settings), null);
  assert.ok(storage.load(null, DEFAULT).warning);
});

test('numeric identifiers in an old backup become text as displayed in the form', () => {
  const old = structuredClone(DEFAULT);
  old.rates.ico = 23169249;
  old.job.customerIco = 12345678;
  const normalized = storage.normalize(old, DEFAULT);
  assert.equal(normalized.rates.ico, '23169249');
  assert.equal(normalized.job.customerIco, '12345678');
});

test('partial save failure rolls back the complete previous state', () => {
  const store = memory();
  const initial = storage.defaults(DEFAULT);
  const session = storage.load(store, DEFAULT);
  session.save(initial);
  const old = new Map(store.data);
  const setItem = store.setItem;
  let rejectNextDraft = true;
  store.setItem = (key, value) => {
    if (key === storage.KEYS.draft && rejectNextDraft) { rejectNextDraft = false; throw new Error('quota'); }
    return setItem(key, value);
  };
  const next = structuredClone(initial);
  next.rates.supplier = 'New';
  next.job.customer = 'Different';
  assert.equal(session.save(next).ok, false);
  assert.deepEqual(store.data, old);
  assert.equal(session.save(next).ok, true);
  assert.deepEqual(storage.load(store, DEFAULT).state, next);
});

test('an untouched tab writes neither record and a draft-only edit keeps the exact settings bytes', () => {
  const store = memory({
    [storage.KEYS.settings]: '{ "version": 1, "rates": { "supplier": "Dodavatel" } }',
    [storage.KEYS.draft]: '{"version":1,"job":{"customer":"Zákazník"}}',
  });
  const written = [];
  const setItem = store.setItem;
  store.setItem = (key, value) => { written.push(key); setItem(key, value); };
  const session = storage.load(store, DEFAULT, '2026-12-03');
  assert.ok(session.save(session.state).ok);
  assert.deepEqual(written, []);
  session.state.job.customer = 'Jiný zákazník';
  assert.ok(session.save(session.state).ok);
  assert.deepEqual(written, [storage.KEYS.draft]);
  assert.equal(store.getItem(storage.KEYS.settings), '{ "version": 1, "rates": { "supplier": "Dodavatel" } }');
});
