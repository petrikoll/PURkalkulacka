'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { appHarness } = require('./helpers/app-harness.cjs');
const { parseHTML } = require('linkedom');
const { KEYS } = require('../js/storage.js');
const compact = text => parseHTML('<html><body>' + text + '</body></html>').document.body.textContent.replace(/\s/g, '');

function price(app) { return app.read('calculate(j, r).price'); }
function canShare(app) {
  app.input('job_customer', 'Testovací zákazník');
  app.input('job_address', 'Jeseník');
}

const settle = () => new Promise(resolve => setImmediate(resolve));

test('loads the static entry, renders four variants and updates the actual job from input events', () => {
  const app = appHarness();
  assert.equal(app.document.querySelectorAll('.variantCard').length, 4);
  assert.equal(app.document.querySelectorAll('.variantCard.selected').length, 1);
  assert.equal(price(app), 86880);
  assert.ok(compact(app.document.getElementById('priceSummary').textContent).includes('86880Kč'));
  app.input('job_area', '100');
  assert.equal(app.read('j.area'), 100);
  assert.equal(JSON.parse(app.stored.get('pur-kalkulacka-draft-v1')).job.area, 100);
  const firstVariant = app.document.querySelector('button[data-variant]');
  firstVariant.click();
  assert.equal(app.read('calculate(j,r).t'), 210);
  assert.equal(app.document.querySelector('.variantCard.selected h3').textContent, '210 mm');
});

test('Ctrl+P builds fresh values, invalid input never prints an old offer', () => {
  const app = appHarness();
  app.window.print();
  assert.ok(compact(app.printed.at(-1)).includes('86880'));
  app.input('job_area', '100');
  const newPrice = price(app);
  app.window.print();
  assert.ok(compact(app.printed.at(-1)).includes(String(newPrice)));
  assert.ok(!compact(app.printed.at(-1)).includes('86880'));
  app.input('job_area', '');
  assert.equal(app.document.getElementById('printBtn').disabled, true);
  app.window.print();
  assert.match(app.printed.at(-1), /Nabídku nelze vytisknout/);
  assert.ok(!compact(app.printed.at(-1)).includes(String(newPrice)));
});

test('main realization summary separates normative time, reservation and editable costed days', () => {
  const app = appHarness();
  const summary = app.document.getElementById('realizationSummary');
  const values = () => [...summary.querySelectorAll('.metric strong')].map(element => compact(element.textContent));
  assert.equal(summary.closest('main')?.id, 'workspace');
  assert.equal(app.document.getElementById('settingsOverlay').hidden, true);
  assert.equal(app.document.querySelectorAll('#job_paidDays').length, 1);
  assert.equal(app.document.getElementById('job_paidDays').closest('section'), summary);
  assert.deepEqual(values(), ['11,2h', '2dny', '2dny', '2']);
  assert.ok(compact(summary.textContent).includes('1,4dnepři8h/den'));
  assert.ok(compact(summary.textContent).includes('Hodinypodleplacenýchdnů:16h'));

  app.input('job_paidDays', '3');
  assert.deepEqual(values(), ['11,2h', '2dny', '3dny', '2']);
  assert.ok(compact(summary.textContent).includes('Hodinypodleplacenýchdnů:24h'));
  assert.equal(JSON.parse(app.stored.get(KEYS.draft)).job.paidDays, 3);
  assert.notEqual(price(app), 86880);
  app.input('job_paidDays', '');
  assert.deepEqual(values(), ['11,2h', '2dny', '2dny', '2']);
  assert.equal(app.read('j.paidDays'), null);
  assert.equal(price(app), 86880);

  app.input('rates_hours', '6');
  assert.deepEqual(values(), ['8,4h', '2dny', '2dny', '2']);
  assert.ok(compact(summary.textContent).includes('Hodinypodleplacenýchdnů:12h'));
  assert.equal(price(app), 86880);
  app.input('rates_hours', '8');
  app.document.querySelector('button[data-variant]').click();
  assert.deepEqual(values(), ['9,5h', '2dny', '2dny', '2']);
  assert.equal(price(app), 79080);
});

test('unavailable performance clears work-time estimates and manual performance restores them', () => {
  const app = appHarness();
  const summary = app.document.getElementById('realizationSummary');
  const values = () => [...summary.querySelectorAll('.metric strong')].map(element => compact(element.textContent));
  app.input('job_crew', '1');
  assert.deepEqual(values(), ['—', '—', '—', '1']);
  assert.ok(!compact(summary.textContent).includes('11,2h'));
  assert.ok(!compact(summary.textContent).includes('16h'));
  assert.match(summary.textContent, /Zkontrolujte zadání zakázky/);
  app.input('job_performance', 'Ruční výkon');
  app.input('job_manualPerf', '100');
  assert.deepEqual(values(), ['9,6h', '2dny', '2dny', '1']);
  app.read('openPreview()');
  assert.doesNotMatch(app.document.getElementById('previewContent').textContent,
    /Normový odhad práce|Rezervace posádky|Dny zahrnuté do ceny|Hodiny podle placených dnů/);
});

test('visible preview and PDF use the same frozen model while native print after closing uses new data', async () => {
  const app = appHarness();
  canShare(app);
  let captured;
  app.window.makeOfferPdf = async model => { captured = model; return new Blob(['%PDF'], { type: 'application/pdf' }); };
  app.read('openPreview()');
  await settle();
  assert.ok(captured);
  assert.equal(captured, app.read('previewModel'));
  assert.equal(Object.isFrozen(captured), true);
  const displayed = app.document.getElementById('previewContent').innerHTML;
  app.read('j.area = 100; render()');
  app.document.getElementById('doPrint').click();
  assert.equal(app.printed.at(-1), displayed);
  app.read('closePreview()');
  app.window.print();
  assert.notEqual(app.printed.at(-1), displayed);
});

test('new offer retains company settings and forgets the previous customer', () => {
  const app = appHarness();
  app.input('rates_supplier', 'Zachovaný dodavatel');
  app.input('rates_crewCost', '7312');
  app.input('rates_offerTerms', 'Vlastní podmínky.');
  app.input('job_customer', 'Původní zákazník');
  app.input('job_number', 'CN-123');
  app.document.getElementById('newOfferBtn').click();
  assert.equal(app.read('r.supplier'), 'Zachovaný dodavatel');
  assert.equal(app.read('r.crewCost'), 7312);
  assert.equal(app.read('r.offerTerms'), 'Vlastní podmínky.');
  assert.ok(!app.read('j.customer'));
  assert.equal(app.read('j.number'), '');
  assert.equal(app.read('j.date'), app.read('today()'));
});

test('sharing cancellation does not download and unsupported sharing downloads the prepared PDF', async () => {
  const app = appHarness();
  canShare(app);
  app.read('openPreview()');
  await settle();
  app.context.navigator.canShare = () => true;
  app.context.navigator.share = async () => { const error = new Error('cancel'); error.name = 'AbortError'; throw error; };
  await app.read('sharePreview()');
  assert.equal(app.downloads.length, 0);
  app.context.navigator.canShare = () => false;
  await app.read('sharePreview()');
  assert.equal(app.downloads.length, 1);
  assert.equal(app.downloads[0].type, 'application/pdf');
  assert.match(app.downloads[0].name, /^cenova-nabidka-PUR.*\.pdf$/);
});

test('storage errors remain visible outside settings and empty foil coefficient blocks pricing', () => {
  const app = appHarness();
  app.localStorage.setItem = () => { throw new Error('quota'); };
  app.input('job_customer', 'Neuložený zákazník');
  assert.equal(app.document.getElementById('storageWarning').hidden, false);
  const coefficient = app.document.querySelector('[data-table="covers"][data-row="0"][data-col="2"]');
  coefficient.value = '';
  coefficient.dispatchEvent(new app.dom.Event('input', { bubbles: true }));
  assert.equal(app.document.getElementById('printBtn').disabled, true);
  app.input('job_foil', '0');
  assert.equal(app.document.getElementById('printBtn').disabled, false);
});

test('accepting an app update saves the current draft before activation; quota failure keeps the page', async () => {
  const { calls, workerEvents, options } = updatePlatform();
  const app = appHarness({}, options);
  for (const handler of app.handlers.load) await handler();
  assert.equal(app.document.getElementById('updateNotice').hidden, false);
  const save = app.localStorage.setItem;
  app.localStorage.setItem = () => { throw new Error('quota'); };
  app.input('job_number', 'Rozepsaná nabídka');
  app.document.getElementById('updateApp').click();
  assert.equal(calls.activations, 0);
  app.localStorage.setItem = save;
  app.document.getElementById('updateApp').click();
  assert.equal(calls.activations, 1);
  assert.equal(JSON.parse(app.stored.get('pur-kalkulacka-draft-v1')).job.number, 'Rozepsaná nabídka');
  workerEvents.controllerchange();
  assert.equal(calls.reloads, 1);
});

test('missing VAT allows a preview with a clear notice but never printing a monetary offer', () => {
  const app = appHarness();
  app.input('job_vat', 'Vyberte režim');
  app.read('openPreview()');
  assert.equal(app.document.getElementById('previewOverlay').hidden, false);
  assert.match(app.document.getElementById('previewMissing').textContent, /DPH/);
  assert.equal(app.document.getElementById('doPrint').disabled, true);
  assert.equal(app.document.getElementById('shareOfferBtn').disabled, true);
  app.window.print();
  assert.match(app.printed.at(-1), /Nabídku nelze vytisknout/);
});

test('a rejected imported logo is explained in preview without blocking a valid offer', async () => {
  const app = appHarness();
  canShare(app);
  app.read('r.logo = "data:image/png;base64,iVBORw0KGgo="; openPreview()');
  await settle();
  assert.equal(app.read('previewModel.logo'), '');
  assert.match(app.document.getElementById('previewMissing').textContent, /logo/i);
  assert.equal(app.document.getElementById('doPrint').disabled, false);
  assert.equal(app.document.getElementById('shareOfferBtn').disabled, false);
});

test('PDF logo recovery warning stays visible during download', async () => {
  const app = appHarness();
  canShare(app);
  app.window.makeOfferPdf = async (_model, onWarning) => {
    onWarning('PDF bylo vytvořeno bez poškozeného loga.');
    return new Blob(['%PDF'], { type: 'application/pdf' });
  };
  app.read('openPreview()');
  await settle();
  assert.match(app.document.getElementById('shareStatus').textContent, /bez poškozeného loga/);
  await app.read('sharePreview()');
  assert.equal(app.downloads.length, 1);
  assert.match(app.document.getElementById('shareStatus').textContent, /bez poškozeného loga/);
});

test('fractional thickness agrees across the selection controls, headline and offer', () => {
  const app = appHarness();
  app.input('job_thick', '250.5');
  const minus = app.document.querySelector('button[data-variant]');
  assert.match(minus.textContent, /210,5 mm/);
  minus.click();
  for (const selector of ['.variantCard.selected h3', '#jobSpec', '#priceSummary h1']) {
    assert.match(app.document.querySelector(selector).textContent, /210,5 mm/);
  }
  app.document.getElementById('printBtn').click();
  assert.match(app.document.getElementById('previewContent').textContent, /210,5\smm/);
});

test('advanced thickness selection rejects unavailable variants and permits recovery when the current one becomes invalid', () => {
  const app = appHarness();
  const doc = app.document;
  const minus = 'O 40 mm méně';
  const select = doc.getElementById('job_thickVariant');
  const minusOption = Array.from(select.options).find(option => option.value === minus);
  app.input('job_thick', '120');
  assert.ok(minusOption.disabled);
  assert.ok(doc.querySelector('button[data-variant]').disabled);
  app.input('job_thickVariant', minus);
  assert.equal(app.read('j.thickVariant'), 'Zadaná');
  assert.equal(select.value, 'Zadaná');
  assert.equal(doc.getElementById('printBtn').disabled, false);

  app.input('job_thick', '250');
  assert.equal(minusOption.disabled, false);
  app.input('job_thickVariant', minus);
  assert.equal(app.read('j.thickVariant'), minus);
  app.input('job_thick', '120');
  assert.ok(minusOption.disabled);
  assert.equal(select.value, minus);
  assert.equal(app.read('j.thickVariant'), minus);
  assert.ok(doc.getElementById('printBtn').disabled);
  assert.equal(doc.getElementById('alert').hidden, false);
  app.input('job_thickVariant', 'Zadaná');
  assert.equal(app.read('j.thickVariant'), 'Zadaná');
  assert.equal(doc.getElementById('printBtn').disabled, false);
});

function updatePlatform() {
  const workerEvents = {};
  const calls = { activations: 0, reloads: 0 };
  const registration = {
    waiting: { postMessage(message) { assert.equal(message.type, 'SKIP_WAITING'); calls.activations += 1; } },
    addEventListener() {},
  };
  const serviceWorker = {
    controller: {},
    addEventListener(type, handler) { workerEvents[type] = handler; },
    async register() { return registration; },
  };
  return { calls, workerEvents, options: { secure: true, navigator: { serviceWorker }, reload: () => { calls.reloads += 1; } } };
}

for (const [bad, raw] of [['draft', '{"broken'], ['settings', '{"version":2,"rates":{"crewCost":12345}}']]) {
  test('preserves the healthy sibling and protects unreadable ' + bad + ' through autosaves and updates', async () => {
    const seed = appHarness();
    seed.input('rates_supplier', 'Uložený dodavatel');
    seed.input('job_customer', 'Uložený zákazník');
    seed.stored.set(KEYS[bad], raw);
    seed.stored.set(KEYS.legacy, 'původní uložené údaje');
    const platform = updatePlatform();
    let confirmed = false;
    const app = appHarness({}, { stored: seed.stored, ...platform.options, confirm: () => confirmed });
    const doc = app.document;
    assert.equal(app.read(bad === 'draft' ? 'r.supplier' : 'j.customer'), bad === 'draft' ? 'Uložený dodavatel' : 'Uložený zákazník');
    doc.getElementById('settingsBtn').click();
    doc.getElementById('closeSettings').click();
    assert.equal(app.read('save()'), true, 'untouched fallback can safely reload');
    const healthyInput = bad === 'draft' ? 'rates_supplier' : 'job_customer';
    const healthy = bad === 'draft' ? 'settings' : 'draft';
    app.input(healthyInput, 'Uložená změna');
    assert.ok(app.stored.get(KEYS[healthy]).includes('Uložená změna'));
    const unsavedInput = bad === 'draft' ? 'job_customer' : 'rates_supplier';
    app.input(unsavedInput, 'Úprava jen v této kartě');
    assert.equal(app.stored.get(KEYS[bad]), raw);
    for (const handler of app.handlers.load) await handler();
    doc.getElementById('updateApp').click();
    assert.equal(platform.calls.activations, 0);
    platform.workerEvents.controllerchange();
    doc.getElementById('updateApp').click();
    assert.equal(platform.calls.reloads, 0);
    assert.equal(app.stored.get(KEYS[bad]), raw);
    assert.equal(doc.getElementById('storageWarning').hidden, false);
    assert.match(doc.getElementById('storageMessage').textContent, /zálohu/);
    doc.getElementById('exportBackup').click();
    assert.match(await app.downloads.at(-1).text(), /Úprava jen v této kartě/);
    doc.getElementById('printBtn').click();
    assert.match(doc.getElementById('previewContent').textContent, /Úprava jen v této kartě/);
    doc.getElementById('closePreview').click();
    if (bad === 'draft') {
      const input = doc.getElementById('importBackup');
      input.files = [app.downloads.at(-1)];
      await app.read('restoreBackup({ target: $("importBackup") })');
      assert.equal(app.stored.get(KEYS[bad]), raw);
      confirmed = true;
      await app.read('restoreBackup({ target: $("importBackup") })');
      assert.equal(JSON.parse(app.stored.get(KEYS.draft)).job.customer, 'Úprava jen v této kartě');
    } else {
      doc.getElementById('reset').click();
      assert.equal(app.stored.get(KEYS[bad]), raw);
      confirmed = true;
      doc.getElementById('reset').click();
      assert.equal(JSON.parse(app.stored.get(KEYS.settings)).version, 1);
    }
    assert.equal(doc.getElementById('storageWarning').hidden, true);
    assert.equal(app.stored.get(KEYS.legacy), 'původní uložené údaje');
  });
}

test('two app contexts preserve newer rates and customer when the stale tab closes settings or accepts an update', async () => {
  const newer = appHarness();
  const platform = updatePlatform();
  const stale = appHarness({}, { stored: newer.stored, ...platform.options });
  newer.input('rates_crewCost', '10101');
  newer.input('job_customer', 'Aktuální zákazník');
  const persisted = new Map(newer.stored);
  const doc = stale.document;
  doc.getElementById('settingsBtn').click();
  doc.getElementById('closeSettings').click();
  assert.deepEqual(newer.stored, persisted);
  for (const handler of stale.handlers.load) await handler();
  platform.workerEvents.controllerchange();
  doc.getElementById('updateApp').click();
  assert.equal(platform.calls.reloads, 1);
  assert.deepEqual(newer.stored, persisted);
});

test('a stale edited tab retains exportable local changes, blocks update and offers an explicit reload', async () => {
  const newer = appHarness();
  const platform = updatePlatform();
  let discard = false;
  const stale = appHarness({}, { stored: newer.stored, ...platform.options, confirm: () => discard });
  const doc = stale.document;
  for (const handler of stale.handlers.load) await handler();
  newer.input('job_customer', 'Novější zákazník');
  newer.input('rates_crewCost', '10101');
  const persisted = new Map(newer.stored);
  stale.input('job_customer', 'Místní zákazník');
  stale.input('rates_crewCost', '7812');
  doc.getElementById('updateApp').click();
  assert.equal(platform.calls.activations, 0);
  platform.workerEvents.controllerchange();
  doc.getElementById('updateApp').click();
  assert.equal(platform.calls.reloads, 0);
  assert.deepEqual(newer.stored, persisted);
  assert.match(doc.getElementById('storageMessage').textContent, /jiná karta.*zálohu/);
  doc.getElementById('exportBackup').click();
  const backup = JSON.parse(await stale.downloads.at(-1).text());
  assert.equal(backup.state.job.customer, 'Místní zákazník');
  assert.equal(backup.state.rates.crewCost, 7812);
  const reload = doc.getElementById('reloadStored');
  assert.equal(reload.hidden, false);
  reload.click();
  assert.equal(platform.calls.reloads, 0);
  discard = true;
  reload.click();
  assert.equal(platform.calls.reloads, 1);
  assert.deepEqual(newer.stored, persisted);
});
