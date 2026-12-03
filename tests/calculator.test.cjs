const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const { DEFAULT, calculate, compareVariants, roundMoney, toCents } = require('../js/calculator.js');

const job = overrides => ({ ...DEFAULT.job, ...overrides });
const rates = () => structuredClone(DEFAULT.rates);

function assertValid(result) {
  assert.deepEqual(result.errors, []);
}

test('loads in a browser without a module loader', () => {
  const source = fs.readFileSync(require.resolve('../js/calculator.js'), 'utf8');
  const browser = {};
  vm.runInNewContext(source, browser);
  const calculator = browser.PURCalculator;
  assert.equal(calculator.calculate(calculator.DEFAULT.job, calculator.DEFAULT.rates).price, 86880);
});

test('retains the original baseline and production estimates', () => {
  const result = calculate(job(), rates());
  assertValid(result);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.cost, 53796.38);
  assert.equal(result.baseUnitPrice, 724);
  assert.equal(result.perM, 724);
  assert.equal(result.effectivePerM, 724);
  assert.equal(result.price, 86880);
  assert.equal(result.vat, 10425.60);
  assert.equal(result.total, 97305.60);
  assert.equal(result.perf, 85.9248);
  assert.equal(result.kg, 392.04);
  assert.equal(result.bags, 25);
  assert.ok(Math.abs(result.normDays - 1.3965700240210044) < 1e-12);
  assert.ok(Math.abs(result.normHours - 11.172560192168035) < 1e-12);
  assert.equal(result.reserve, 2);
  assert.equal(result.days, 2);
  assert.equal(result.hours, 16);
});

test('manual paid days change costed time without changing the normative estimate or reservation', () => {
  const baseline = calculate(job(), rates());
  for (const [paidDays, expectedCost] of [[1, 45146.38], [3, 62446.38]]) {
    const result = calculate(job({ paidDays }), rates());
    assertValid(result);
    assert.equal(result.normDays, baseline.normDays);
    assert.equal(result.normHours, baseline.normHours);
    assert.equal(result.reserve, 2);
    assert.equal(result.days, paidDays);
    assert.equal(result.hours, paidDays * 8);
    assert.equal(result.cost, expectedCost);
    assert.notEqual(result.price, baseline.price);
    assert.deepEqual(result.warnings, paidDays === 1
      ? ['Plán placených dnů je nižší než normový odhad.'] : []);
  }
});

test('working-day length converts hours without changing daily performance or costs', () => {
  const baseline = calculate(job(), rates());
  const settings = rates();
  settings.hours = 6;
  const result = calculate(job(), settings);
  assertValid(result);
  assert.equal(result.perf, baseline.perf);
  assert.equal(result.normDays, baseline.normDays);
  assert.ok(Math.abs(result.normHours - 8.379420144126026) < 1e-12);
  assert.equal(result.reserve, 2);
  assert.equal(result.days, 2);
  assert.equal(result.hours, 12);
  assert.deepEqual(result.costItems, baseline.costItems);
  assert.equal(result.price, baseline.price);
});

test('requires only the coverage coefficients used by automatic quantities', () => {
  const settings = rates();
  const cover = settings.covers[0];
  cover[2] = 0;
  cover[3] = 0;
  const zero = calculate(job(), settings);
  assertValid(zero);
  assert.equal(zero.foil, 0);
  assert.equal(zero.tape, 0);

  for (const [field, index] of [['foil', 2], ['tape', 3]]) {
    for (const blank of [null, '', undefined]) {
      cover[index] = blank;
      const automatic = calculate(job(), settings);
      assert.deepEqual(automatic.errors, ['Neplatné množství zakrytí nebo odpadu.']);
      const manual = calculate(job({ [field]: 0 }), settings);
      assertValid(manual);
      assert.equal(manual[field], 0);
    }
    cover[index] = 0;
  }
  cover.splice(2, 2);
  assertValid(calculate(job({ foil: 12, tape: 2 }), settings));
});

test('applies the same additive surcharge to all five strategies', () => {
  const settings = rates();
  for (const strategy of [2, 5]) {
    const base = calculate(job({ strategy }), settings);
    const charged = calculate(job({ strategy, surcharge: 'Ano' }), settings);
    assertValid(charged);
    assert.equal(charged.baseUnitPrice, base.baseUnitPrice);
    assert.equal(charged.basePrice, base.basePrice);
    assert.equal(charged.perM, base.baseUnitPrice);
    assert.equal(charged.effectivePerM, charged.price / DEFAULT.job.area);
    assert.equal(charged.price - base.price, 3500);
    assert.deepEqual(charged.prices, base.prices.map(price => price + 3500));
    assert.deepEqual(charged.strategyPrices, base.strategyPrices.map(entry => ({
      ...entry, surcharge: 3500, price: entry.price + 3500,
    })));
  }
});

test('rounds money at each defined step and calculates actual margin from the final sale', () => {
  assert.equal(toCents(500.005), 50001);
  assert.equal(toCents(1e-7), 0);
  assert.equal(toCents(-1.005), -101);
  assert.equal(roundMoney(1.0049999999999997), 1);
  assert.ok(Number.isNaN(roundMoney(NaN)));

  const roundedUnit = calculate(job({ area: 100, strategy: 5, manualPrice: 500.005 }), rates());
  assertValid(roundedUnit);
  assert.equal(roundedUnit.perM, 500.01);
  assert.equal(roundedUnit.basePrice, 50001);

  const settings = rates();
  settings.surchargeCost = 0.005;
  const fractional = calculate(job({ area: 28.49, strategy: 5, manualPrice: 1, vat: '21 %',
    surcharge: 'Ano', commission: 21 }), settings);
  assertValid(fractional);
  assert.equal(fractional.basePrice, 28.49);
  assert.equal(fractional.surcharge, 0.01);
  assert.equal(fractional.price, 28.50);
  assert.equal(fractional.vat, 5.99);
  assert.equal(fractional.commission, 5.99);
  assert.equal(fractional.total, 34.49);
  const cost = fractional.costItems.reduce((sum, [, amount]) => sum + amount, 0);
  assert.equal(fractional.margin, (fractional.price - cost - fractional.commission) / fractional.price);

  const areaTie = calculate(job({ area: 0.29, strategy: 5, manualPrice: 0.50 }), settings);
  assertValid(areaTie);
  assert.equal(areaTie.basePrice, 0.15);
});

test('compares four variants using the original thickness and prices without VAT', () => {
  const settings = rates();
  settings.variants[1][0] = 'Podle zadání';
  const input = Object.freeze(job({ thickVariant: settings.variants[3][0], surcharge: 'Ano' }));
  const variants = compareVariants(input, settings);
  assert.deepEqual(variants.map(variant => variant.key), settings.variants.map(([label]) => label));
  assert.deepEqual(variants.map(variant => variant.label), settings.variants.map(([label]) => label));
  assert.deepEqual(variants.map(variant => variant.offset), [-40, 0, 40, 80]);
  assert.deepEqual(variants.map(variant => variant.thickness), [210, 250, 290, 330]);
  assert.deepEqual(variants.map(variant => variant.selected), [false, false, false, true]);
  assert.deepEqual(variants.map(variant => variant.available), [true, true, true, true]);
  assert.deepEqual(variants.map(variant => variant.difference), [-23280, -15480, -7800, 0]);
  assert.equal(input.thick, 250);
  for (const variant of variants) {
    assert.deepEqual(variant.calculation, calculate({ ...input, thickVariant: variant.key }, settings));
  }
});

test('leaves differences unavailable if the selected thickness is invalid', () => {
  const settings = rates();
  const input = job({ thick: 30, thickVariant: settings.variants[0][0], performance: 'Ruční výkon', manualPerf: 80 });
  const variants = compareVariants(input, settings);
  assert.deepEqual(variants.map(variant => variant.thickness), [-10, 30, 70, 110]);
  assert.deepEqual(variants.map(variant => variant.available), [false, true, true, true]);
  assert.ok(variants.every(variant => Number.isNaN(variant.difference)));
  assert.deepEqual(variants[0].calculation.errors, ['Plocha a tloušťka musí být kladné.']);
  assert.ok(calculate(job({ thick: 0 }), settings).errors.length);
});

test('preserves the two-layer calculation and requires manual performance there', () => {
  const settings = rates();
  const input = job({ layers: 2 });
  for (const invalidInput of [input, ...[null, 0, NaN].map(manualPerf => ({
    ...input, performance: 'Ruční výkon', manualPerf,
  }))]) {
    const invalid = calculate(invalidInput, settings);
    assert.deepEqual(invalid.errors, ['Zadejte ruční denní výkon v pokročilých volbách.']);
    for (const field of ['normDays', 'normHours', 'reserve', 'days', 'hours']) {
      assert.equal(Number.isFinite(invalid[field]), false, field);
    }
  }
  const manual = { ...input, performance: 'Ruční výkon', manualPerf: 90 };
  const result = calculate(manual, settings);
  assertValid(result);
  assert.equal(result.perf, 90);
  assert.equal(result.volume, 30);
  assert.equal(result.spray, 33);
  assert.equal(result.cycleMethod, 'Kombinovaný odhad');
  assert.deepEqual(result.layers.map(({ mm, add, passes }) => ({ mm, add, passes })), [
    { mm: 30, add: 0, passes: null }, { mm: 220, add: 25, passes: 7 },
  ]);
  assert.deepEqual(calculate({ ...manual, first: 250 }, settings).errors, ['Neplatná tloušťka první vrstvy.']);
  assert.deepEqual(calculate({ ...manual, second: 'Neexistující pěna' }, settings).errors, ['Neplatné parametry pěny.']);
});

test('handles missing tables, damaged rows and unknown selections without throwing', () => {
  for (const table of ['conditions', 'covers', 'finishes', 'variants', 'foams', 'norms', 'margins', 'methods', 'constructions']) {
    for (const invalid of [null, {}, [null]]) {
      const settings = rates();
      settings[table] = invalid;
      assert.ok(calculate(job(), settings).errors.length, table);
      assert.equal(compareVariants(job(), settings).length, 4);
    }
  }
  assert.ok(calculate(null, null).errors.length);
  assert.ok(calculate(job({ method: 'Neexistující metoda' }), rates()).errors.length);
  assert.ok(calculate(job({ strategy: 6 }), rates()).errors.length);
  const unknownVat = calculate(job({ vat: 'toString' }), rates());
  assert.deepEqual(unknownVat.warnings, ['Vyberte režim DPH.']);
  assert.ok(Number.isNaN(unknownVat.total));
});

test('ceil increases the automatic unit price for any quotient above an integer', () => {
  const settings = rates();
  for (const key of ['iso', 'crewCost', 'machine', 'ppe', 'km', 'foilCost', 'tapeCost', 'bagCost']) {
    settings[key] = 0;
  }
  settings.foams[0].price = 0;
  settings.margins[0][1] = 0;
  const input = job({ area: 100, strategy: 1, fixed: 100 });
  assert.equal(calculate(input, settings).baseUnitPrice, 1);
  const result = calculate({ ...input, fixed: 100.000000005 }, settings);
  assertValid(result);
  assert.equal(result.baseUnitPrice, 2);
  assert.equal(result.basePrice, 200);
});

test('rejects duplicate and blank thickness variant keys without selecting either duplicate', () => {
  const settings = rates();
  const duplicate = settings.variants[0][0];
  settings.variants[1][0] = duplicate;
  settings.variants[2][0] = ' ';
  const input = job({ thickVariant: duplicate });
  const error = 'Neplatná varianta tloušťky.';
  assert.deepEqual(calculate(input, settings).errors, [error]);
  assert.deepEqual(calculate({ ...input, thickVariant: ' ' }, settings).errors, [error]);

  const variants = compareVariants(input, settings);
  assert.deepEqual(variants.map(variant => variant.offset), [-40, 0, 40, 80]);
  assert.deepEqual(variants.map(variant => variant.thickness), [NaN, NaN, NaN, 330]);
  assert.deepEqual(variants.map(variant => variant.selected), [false, false, false, false]);
  assert.deepEqual(variants.map(variant => variant.available), [false, false, false, true]);
  assert.ok(variants.every(variant => Number.isNaN(variant.difference)));
});

test('rounds decimal ties up and leaves genuine sub-half-cent products down', () => {
  const settings = rates();
  for (const [area, manualPrice, expected] of [
    [0.49999999999999994, 0.25, 0.12], [0.5, 0.25, 0.13],
    [6.874999999999999, 1, 6.87], [6.875, 1, 6.88],
  ]) {
    const result = calculate(job({ area, strategy: 5, manualPrice }), settings);
    assertValid(result);
    assert.equal(result.basePrice, expected);
  }
  const result = calculate(job({ area: 1, strategy: 5, manualPrice: 1, commission: 0.49999999999999994 }), settings);
  assertValid(result);
  assert.equal(result.commission, 0);
});
