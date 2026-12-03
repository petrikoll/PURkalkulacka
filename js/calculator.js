(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PURCalculator = factory();
  }
})(globalThis, function () {
  'use strict';

  const DEFAULT = {
    job: {
      area: 120,
      thick: 250,
      foam: 'S500 – měkká',
      method: 'Rastr s ořezem',
      construction: 'Šikmá střecha mezi krokvemi',
      condition: 'Vysoký strop / lešení',
      cover: 'Minimální zakrytí',
      distance: 90,
      distanceSource: 'manual',
      route: {
        originQuery: '', destinationQuery: '', originName: '', destinationName: '',
        startLon: null, startLat: null, endLon: null, endLat: null,
        lengthMeters: null, durationSeconds: null, calculatedAt: '', restricted: false,
      },
      logisticsMode: 'auto',
      strategy: 2,
      vat: '12 %',
      manualPrice: 620,
      number: '',
      customer: null,
      address: null,
      contact: null,
      date: '',
      detail: null,
      trips: 1,
      paidDays: null,
      nights: 0,
      crew: 2,
      mealDays: 0,
      other: 0,
      thickVariant: 'Zadaná',
      layers: 1,
      first: 30,
      second: 'H200 / SF 640100',
      overlap: 25,
      extra: 8,
      finish: 'Standardní úklid',
      performance: 'Norma OTZ',
      manualPerf: null,
      hose: 62,
      surcharge: 'Ne',
      fixed: 0,
      commission: 0,
      foil: null,
      tape: null,
      bags: null,
      customerAddress: '',
      customerIco: '',
      customerDic: ''
    },
    rates: {
      originAddress: 'Jeseník',
      supplier: 'Petr Drochýtek',
      supplierAddress: 'Na Úbočí 551/6, 790 01 Jeseník',
      ico: '23169249',
      phone: '+420 703 426 566',
      email: 'pdrochytek@gmail.com',
      bank: '1668332173/0800',
      dic: null,
      valid: 14,
      iso: 73,
      crewCost: 6500,
      machine: 1800,
      ppe: 350,
      km: 16,
      meal: 450,
      hotel: 1800,
      hotelUnit: 'Posádka',
      overnightThresholdKm: 100,
      foilCost: 3.5,
      tapeCost: 1.4,
      bagCost: 12,
      hours: 8,
      bagL: 120,
      compression: 1,
      surchargeCost: 3500,
      isoDrum: 250,
      cycleL: 0.1034,
      cycleKg: 0.11779448621553884,
      foams: [
        {
          name: 'S500 – měkká',
          code: 'SF 640221',
          kg: 11,
          lam: 0.037,
          max: null,
          ratio: 52.083333333333336,
          isoD: 1.23,
          polyD: null,
          drum: 230,
          price: 97
        },
        {
          name: 'H200 / SF 640100',
          code: 'SF 640100',
          kg: 42,
          lam: 0.023,
          max: 40,
          ratio: 51.46443514644352,
          isoD: 1.23,
          polyD: 1.16,
          drum: 220,
          price: 99.32
        },
        {
          name: 'H ROOF – střešní',
          code: 'SF 640183',
          kg: 50,
          lam: 0.027,
          max: null,
          ratio: 53.191489361702125,
          isoD: 1.23,
          polyD: null,
          drum: 220,
          price: 99.32
        }
      ],
      norms: [
        [100, 155, 200, 235, 105],
        [150, 140, 175, 210, 80],
        [200, 125, 160, 190, 62],
        [250, 102, 132, 145, 50],
        [300, 85, 105, 100, 40],
        [350, 70, 88, 88, 35]
      ],
      conditions: [
        ['Standard', 1],
        ['Vysoký strop / lešení', 0.78],
        ['Členité podkroví', 0.65],
        ['Složitá rekonstrukce', 0.55],
        ['Extrémní členitost', 0.35]
      ],
      covers: [
        ['Minimální zakrytí', 1.08, 0.25, 0.5],
        ['Standardní zakrytí', 1, 0.8, 1.6],
        ['Náročné zakrytí', 0.85, 1.5, 3],
        ['Zákazník již zakryl', 1.12, 0.05, 0.1],
        ['Zákazník nezakryl', 0.85, 1, 2]
      ],
      finishes: [
        ['Standardní úklid', 1],
        ['Složitý úklid / ořez', 0.88]
      ],
      variants: [
        ['O 40 mm méně', -40],
        ['Zadaná', 0],
        ['O 40 mm více', 40],
        ['O 80 mm více', 80]
      ],
      margins: [
        ['A – Konkurenční', 25],
        ['B – Standardní', 38],
        ['C – B2B', 20],
        ['D – Rámcová', 15]
      ],
      methods: ['Rastr s ořezem', 'K hraně bez ořezu', 'Volná plocha'],
      constructions: [
        'Šikmá střecha mezi krokvemi',
        'Šikmá střecha mezi a pod krokvemi',
        'Strop nepochozí půdy / vazníkový krov',
        'Strop pod záklopem z OSB nebo obdobných desek',
        'Dřevostavba – výplň rámových obvodových stěn',
        'Dřevostavba – souvislá izolační vrstva stěny',
        'Podlaha na terénu / pod potěrem',
        'Základy a sokly',
        'Stropy a podhledy z chladné strany',
        'Provětrávané fasády',
        'Vnější izolace střech',
        'Průmyslové a zemědělské haly / plechové konstrukce',
        'Nádrže, potrubí a technologické celky',
        'Akustická izolace příček a dutin',
        'Obytné dodávky a karavany',
        'Kontejnery, mobilheimy a modulární stavby'
      ],
      vats: ['Vyberte režim', '12 %', '21 %', 'Neplátce', 'Přenesení daňové povinnosti']
    }
  };

  const isPositive = value => Number.isFinite(value) && value > 0;
  const isNonnegative = value => Number.isFinite(value) && value >= 0;
  const isNonnegativeInteger = value => Number.isInteger(value) && value >= 0;
  const isBlank = value => value == null || value === '';
  const ceil = value => Math.ceil(value - 1e-10);
  const asArray = value => Array.isArray(value) ? value : [];
  const findRow = (table, key) => typeof key === 'string' && key.length
    ? asArray(table).find(row => Array.isArray(row) && row[0] === key) : undefined;
  const fromCents = cents => cents / 100;
  const normalizeRouteQuery = value => typeof value === 'string'
    ? value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('cs') : '';

  function hasValidSavedRoute(job, rates) {
    const route = job.route;
    if (!route || typeof route !== 'object' || Array.isArray(route)) return false;
    const origin = normalizeRouteQuery(rates.originAddress);
    const destination = normalizeRouteQuery(job.address);
    const coordinate = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit;
    return Boolean(origin && destination &&
      normalizeRouteQuery(route.originQuery) === origin &&
      normalizeRouteQuery(route.destinationQuery) === destination &&
      typeof route.originName === 'string' && route.originName.trim() &&
      typeof route.destinationName === 'string' && route.destinationName.trim() &&
      coordinate(route.startLon, 180) && coordinate(route.startLat, 90) &&
      coordinate(route.endLon, 180) && coordinate(route.endLat, 90) &&
      isNonnegative(route.lengthMeters) && isNonnegative(route.durationSeconds) &&
      // The adapter stores this exact quotient. Do not accept rounded km that
      // could move a route across the inclusive accommodation threshold.
      job.distance === route.lengthMeters / 1000 &&
      typeof route.restricted === 'boolean' &&
      typeof route.calculatedAt === 'string' &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(route.calculatedAt) &&
      Number.isFinite(Date.parse(route.calculatedAt)));
  }

  const isVariantKey = key => typeof key === 'string' && key.trim().length > 0;

  function findVariant(rates, key) {
    if (!isVariantKey(key)) return undefined;
    const matches = asArray(rates?.variants).filter(row => Array.isArray(row) && row[0] === key);
    return matches.length === 1 ? matches[0] : undefined;
  }

  function multiplyAndRound(decimal, integer, divisor = 1) {
    if (!Number.isFinite(decimal) || !Number.isInteger(integer)) return NaN;

    // Round using the decimal operands so floating-point multiplication cannot move a half-cent tie.
    const [coefficient, exponent = '0'] = String(Math.abs(decimal)).split('e');
    const [whole, fraction = ''] = coefficient.split('.');
    const scale = Number(exponent) - fraction.length;
    const digits = BigInt(whole + fraction);
    const numerator = digits * BigInt(integer) * 10n ** BigInt(Math.max(scale, 0));
    const denominator = BigInt(divisor) * 10n ** BigInt(Math.max(-scale, 0));
    const quotient = numerator / denominator;
    const roundUp = numerator % denominator * 2n >= denominator;
    const rounded = Number(roundUp ? quotient + 1n : quotient);
    return decimal < 0 && rounded !== 0 ? -rounded : rounded;
  }

  function toCents(amount) {
    return multiplyAndRound(amount, 100);
  }

  function roundMoney(amount) {
    return fromCents(toCents(amount));
  }

  function priceStrategy(baseUnitPrice, area, surchargeCents) {
    const baseCents = multiplyAndRound(area, toCents(baseUnitPrice));
    return {
      baseUnitPrice,
      basePrice: fromCents(baseCents),
      surcharge: fromCents(surchargeCents),
      price: fromCents(baseCents + surchargeCents),
    };
  }

  function getPerformance(job, rates, thickness, overlap, condition, cover, finish) {
    if (job.performance === 'Ruční výkon') return job.manualPerf;
    if (job.performance !== 'Norma OTZ' || job.layers !== 1 || job.crew !== 2 ||
        thickness < 100 || thickness > 350) return NaN;

    const [softFoam, , roofFoam] = asArray(rates.foams);
    const methods = asArray(rates.methods);
    const methodIndex = methods.indexOf(job.method);
    if (job.foam === roofFoam?.name || (methodIndex === 0 && overlap !== 25)) return NaN;

    const column = job.foam === softFoam?.name ? methodIndex + 1 : 4;
    const lowerIndex = Math.min(5, Math.floor((thickness - 100) / 50));
    const upperIndex = Math.min(lowerIndex + 1, 5);
    const norms = asArray(rates.norms);
    const lower = asArray(norms[lowerIndex]);
    const upper = asArray(norms[upperIndex]);
    if (![lower[column], upper[column], condition[1], cover[1], finish[1]].every(isPositive)) return NaN;

    let norm = lower[column];
    if (lowerIndex !== upperIndex) {
      if (!isPositive(lower[0]) || !isPositive(upper[0]) || upper[0] <= lower[0]) return NaN;
      norm += (thickness - lower[0]) * (upper[column] - lower[column]) / (upper[0] - lower[0]);
    }
    const edgeFactor = overlap === 0 && methodIndex !== 0 ? 1.05 : 1;
    return norm * condition[1] * cover[1] * finish[1] * edgeFactor;
  }

  function calculate(job = {}, rates = {}) {
    job = job ?? {};
    rates = rates ?? {};
    const output = { errors: [], warnings: [] };
    const fail = message => output.errors.push(message);
    const warn = message => output.warnings.push(message);
    const area = job.area;
    const variantOffset = findVariant(rates, job.thickVariant)?.[1];
    const thickness = Number.isFinite(variantOffset) && Number.isFinite(job.thick)
      ? job.thick + variantOffset : NaN;
    const condition = findRow(rates.conditions, job.condition);
    const cover = findRow(rates.covers, job.cover);
    const finish = findRow(rates.finishes, job.finish);
    const methods = asArray(rates.methods);
    const constructions = asArray(rates.constructions);
    const overlap = job.method === methods[0] ? job.overlap : 0;
    // Older direct callers retain their explicit trips/nights. New jobs use
    // automatic logistics, while the stored manual inputs remain untouched.
    const logisticsMode = job.logisticsMode === undefined ? 'manual' : job.logisticsMode;
    const distanceSource = job.distanceSource === undefined ? 'manual' : job.distanceSource;
    const overnightThreshold = rates.overnightThresholdKm === undefined ? 100 : rates.overnightThresholdKm;
    output.t = thickness;
    output.over = overlap;

    if (!Number.isFinite(variantOffset)) fail('Neplatná varianta tloušťky.');
    if (!isPositive(area) || !isPositive(job.thick) ||
        (Number.isFinite(variantOffset) && !isPositive(thickness))) {
      fail('Plocha a tloušťka musí být kladné.');
    }
    if (![1, 2].includes(job.layers) ||
        (job.layers === 2 && (!isPositive(job.first) || job.first >= thickness))) {
      fail('Neplatná tloušťka první vrstvy.');
    }
    if (typeof job.method !== 'string' || !methods.includes(job.method) ||
        typeof job.construction !== 'string' || !constructions.includes(job.construction) ||
        !condition || !cover || !finish || !isNonnegative(job.overlap) ||
        !isNonnegative(job.extra) || job.extra >= 100 || !isNonnegative(job.hose)) {
      fail('Neplatné technické zadání.');
    }
    if (!['auto', 'manual'].includes(logisticsMode)) fail('Neplatný režim dopravy.');
    if (!['manual', 'mapy'].includes(distanceSource)) {
      fail('Neplatný zdroj vzdálenosti. Zadejte kilometry ručně nebo znovu načtěte dojezd.');
    } else if (distanceSource === 'mapy' && !hasValidSavedRoute(job, rates)) {
      fail('Uložená trasa Mapy.com je neplatná nebo neodpovídá zadaným místům. Načtěte dojezd znovu.');
    }
    if (!isNonnegative(job.distance) ||
        (logisticsMode === 'manual' && (!isNonnegativeInteger(job.trips) || !isNonnegativeInteger(job.nights))) ||
        !isNonnegativeInteger(job.crew) || job.crew < 1 ||
        !isNonnegativeInteger(job.mealDays) || !isNonnegative(job.other) || !isNonnegative(job.fixed) ||
        !isNonnegative(job.commission) || job.commission >= 100 ||
        (!isBlank(job.paidDays) && (!isNonnegativeInteger(job.paidDays) || job.paidDays < 1)) ||
        (!isBlank(job.foil) && !isNonnegative(job.foil)) ||
        (!isBlank(job.tape) && !isNonnegative(job.tape)) ||
        (!isBlank(job.bags) && !isNonnegativeInteger(job.bags)) ||
        !['Ano', 'Ne'].includes(job.surcharge)) {
      fail('Neplatné množství nebo provozní vstup.');
    }
    const nonnegativeRates = [rates.iso, rates.crewCost, rates.machine, rates.ppe, rates.km, rates.meal,
      rates.hotel, rates.foilCost, rates.tapeCost, rates.bagCost, rates.surchargeCost];
    const positiveRates = [rates.hours, rates.bagL, rates.compression, rates.isoDrum];
    if (!nonnegativeRates.every(isNonnegative) || !positiveRates.every(isPositive) ||
        !['Osoba', 'Posádka'].includes(rates.hotelUnit)) {
      fail('Neplatné sazby nebo parametry.');
    }
    if (logisticsMode === 'auto' && !isNonnegative(overnightThreshold)) {
      fail('Limit vzdálenosti pro nocleh musí být nezáporné číslo.');
    }
    if (output.errors.length) return output;

    const layerSpecs = job.layers === 2
      ? [[job.foam, job.first, 0], [job.second, thickness - job.first, overlap]]
      : [[job.foam, thickness, overlap]];
    const foams = asArray(rates.foams);
    output.layers = [];
    for (const [name, mm, add] of layerSpecs) {
      const foam = typeof name === 'string' && name ? foams.find(entry => entry?.name === name) : undefined;
      if (!foam || !isPositive(foam.kg) || !isNonnegative(foam.price) || !isPositive(foam.drum)) {
        fail('Neplatné parametry pěny.');
        return output;
      }
      const hasDensities = isPositive(foam.isoD) && isPositive(foam.polyD);
      let ratio = Number.isFinite(foam.ratio) ? foam.ratio / 100 : NaN;
      if (foam.code === 'SF 640100') {
        ratio = hasDensities ? foam.isoD / (foam.isoD + foam.polyD) : NaN;
      }
      if (!isPositive(ratio) || ratio >= 1) {
        fail('Neplatný poměr ISO/polyol.');
        return output;
      }
      const vol = area * mm / 1000;
      const spray = area * (mm + add) / 1000;
      const kg = spray * foam.kg * (1 + job.extra / 100);
      const iso = kg * ratio;
      const poly = kg - iso;
      const byVol = hasDensities && isPositive(rates.cycleL);
      const cycles = byVol ? (iso / foam.isoD + poly / foam.polyD) / rates.cycleL
        : isPositive(rates.cycleKg) ? kg / rates.cycleKg : NaN;
      output.layers.push({
        name, mm, add, vol, spray, kg, iso, poly,
        cost: iso * rates.iso + poly * foam.price,
        cycles, byVol,
        passes: isPositive(foam.max) ? ceil((mm + add) / foam.max) : null,
        R: isPositive(foam.lam) ? mm / 1000 / foam.lam : NaN,
        drum: foam.drum,
      });
    }

    const sum = key => output.layers.reduce((total, layer) => total + layer[key], 0);
    output.volume = sum('vol');
    output.spray = sum('spray');
    output.kg = sum('kg');
    output.iso = sum('iso');
    output.poly = sum('poly');
    output.cycles = sum('cycles');
    output.R = sum('R');
    output.isoDrums = ceil(output.iso / rates.isoDrum);
    const polyolByFoam = new Map();
    for (const layer of output.layers) {
      const previous = polyolByFoam.get(layer.name);
      polyolByFoam.set(layer.name, { kg: (previous?.kg ?? 0) + layer.poly, drum: layer.drum });
    }
    output.polyDrums = Object.fromEntries(Array.from(polyolByFoam,
      ([name, { kg, drum }]) => [name, ceil(kg / drum)]));
    output.passes = output.layers.every(layer => layer.passes !== null) ? sum('passes') : NaN;
    output.cycleMethod = output.layers.every(layer => layer.byVol) ? 'Odhad z objemu kapalin'
      : output.layers.some(layer => layer.byVol) ? 'Kombinovaný odhad' : 'Odhad z hmotnosti';

    output.perf = getPerformance(job, rates, thickness, overlap, condition, cover, finish);
    if (!isPositive(output.perf)) {
      fail('Zadejte ruční denní výkon v pokročilých volbách.');
      return output;
    }
    output.normDays = area / output.perf;
    output.normHours = output.normDays * rates.hours;
    output.reserve = ceil(output.normDays);
    output.days = isBlank(job.paidDays) ? output.reserve : job.paidDays;
    output.hours = output.days * rates.hours;
    output.cyclesDay = output.cycles / output.normDays;
    const overnight = logisticsMode === 'auto' && job.distance > overnightThreshold;
    output.logisticsMode = logisticsMode === 'auto' ? (overnight ? 'overnight' : 'commute') : 'manual';
    output.trips = logisticsMode === 'auto' ? (overnight ? 1 : output.days) : job.trips;
    output.nights = logisticsMode === 'auto' ? (overnight ? Math.max(0, output.days - 1) : 0) : job.nights;
    output.km = job.distance * 2 * output.trips;
    output.travelCost = output.km * rates.km;
    output.accommodationCost = output.nights * rates.hotel * (rates.hotelUnit === 'Osoba' ? job.crew : 1);
    if ((isBlank(job.foil) && !isNonnegative(cover[2])) ||
        (isBlank(job.tape) && !isNonnegative(cover[3]))) {
      fail('Neplatné množství zakrytí nebo odpadu.');
      return output;
    }
    output.foil = isBlank(job.foil) ? area * cover[2] : job.foil;
    output.tape = isBlank(job.tape) ? area * cover[3] : job.tape;
    output.bags = isBlank(job.bags)
      ? ceil(area * overlap / 1000 / (rates.bagL / 1000) / rates.compression) : job.bags;
    if (![output.foil, output.tape, output.bags].every(isNonnegative)) {
      fail('Neplatné množství zakrytí nebo odpadu.');
      return output;
    }
    output.costItems = [
      ['Suroviny', sum('cost')],
      ['Fólie, páska, pytle', output.foil * rates.foilCost + output.tape * rates.tapeCost + output.bags * rates.bagCost],
      ['Posádka', output.days * rates.crewCost],
      ['Stroj a OOPP', output.days * (rates.machine + rates.ppe)],
      ['Doprava', output.travelCost],
      ['Stravné a ubytování', job.crew * job.mealDays * rates.meal + output.accommodationCost],
      ['Ostatní / pevná provize', job.other + job.fixed],
    ];
    // Keep the full cost precision for the strategy and actual margin calculations.
    const cost = output.costItems.reduce((total, [, amount]) => total + amount, 0);
    output.cost = roundMoney(cost);
    const commissionRate = job.commission / 100;
    const surchargeCents = job.surcharge === 'Ano' ? toCents(rates.surchargeCost) : 0;
    const margins = asArray(rates.margins);
    output.strategyPrices = DEFAULT.rates.margins.map((_, index) => {
      const margin = asArray(margins[index])[1];
      const valid = isNonnegative(margin) && margin / 100 + commissionRate < 1;
      const baseUnitPrice = valid ? Math.ceil(cost / (1 - margin / 100 - commissionRate) / area) : NaN;
      return priceStrategy(baseUnitPrice, area, surchargeCents);
    });
    const manualUnitPrice = isPositive(job.manualPrice) ? roundMoney(job.manualPrice) : NaN;
    output.strategyPrices.push(priceStrategy(manualUnitPrice, area, surchargeCents));
    output.prices = output.strategyPrices.map(strategy => strategy.price);
    const selected = Number.isInteger(job.strategy) ? output.strategyPrices[job.strategy - 1] : undefined;
    if (!isNonnegative(selected?.price)) {
      fail('Neplatná cenová varianta nebo součet marže a provize.');
      return output;
    }
    Object.assign(output, selected);
    output.perM = output.baseUnitPrice;
    output.effectivePerM = output.price / area;
    const priceCents = toCents(output.price);
    output.commission = fromCents(multiplyAndRound(job.commission, priceCents, 100));
    output.contribution = output.price - cost - output.commission;
    output.margin = output.price > 0 ? output.contribution / output.price : NaN;
    const vatPercent = new Map([
      ['12 %', 12], ['21 %', 21], ['Neplátce', 0], ['Přenesení daňové povinnosti', 0],
    ]).get(job.vat);
    output.vatRate = vatPercent / 100;
    const vatCents = multiplyAndRound(vatPercent, priceCents, 100);
    output.vat = fromCents(vatCents);
    output.total = fromCents(priceCents + vatCents);
    if (!Number.isFinite(output.vatRate)) warn('Vyberte režim DPH.');
    if (output.contribution < 0) warn('Cena je nižší než náklady a provize.');
    if (job.crew !== 2) warn('Upravte denní sazbu celé posádky a OOPP.');
    if (output.days < output.reserve) warn('Plán placených dnů je nižší než normový odhad.');
    if (job.construction === constructions[12]) warn('Potrubí a nádrže: ověřte skutečný objem izolace.');
    return output;
  }

  function compareVariants(job, rates) {
    const configured = asArray(rates?.variants);
    const selectedRow = findVariant(rates, job?.thickVariant);
    const variants = DEFAULT.rates.variants.map(([defaultLabel, defaultOffset], index) => {
      const row = configured[index];
      const [configuredLabel, configuredOffset] = asArray(row);
      const label = isVariantKey(configuredLabel) ? configuredLabel : defaultLabel;
      const offset = Number.isFinite(configuredOffset) ? configuredOffset : defaultOffset;
      const calculation = calculate({ ...job, thickVariant: configuredLabel }, rates);
      return {
        key: label,
        label,
        offset,
        thickness: calculation.t,
        selected: Boolean(selectedRow) && row === selectedRow,
        available: calculation.errors.length === 0 && Number.isFinite(calculation.price),
        calculation,
        difference: NaN,
      };
    });
    const selected = variants.find(variant => variant.selected && variant.available);
    if (selected) {
      const selectedCents = toCents(selected.calculation.price);
      for (const variant of variants) {
        if (variant.available) {
          variant.difference = fromCents(toCents(variant.calculation.price) - selectedCents);
        }
      }
    }
    return variants;
  }

  return { DEFAULT, calculate, compareVariants, roundMoney, toCents };
});
