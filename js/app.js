'use strict';
const { DEFAULT, calculate, compareVariants } = PURCalculator;
const $ = id => document.getElementById(id);
const copy = value => JSON.parse(JSON.stringify(value));
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const nf = (value, digits = 0) => Number.isFinite(value)
  ? new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: digits }).format(value) : '—';
const money = (value, digits = 2) => Number.isFinite(value) ? nf(value, digits) + ' Kč' : '—';
const pct = value => Number.isFinite(value) ? nf(value * 100, 1) + ' %' : '—';
const unit = (value, suffix, digits = 0) => Number.isFinite(value) ? nf(value, digits) + ' ' + suffix : '—';
const workDays = (value, digits = 0) => {
  if (!Number.isFinite(value)) return '—';
  const form = new Intl.PluralRules('cs-CZ', { maximumFractionDigits: digits }).select(value);
  return nf(value, digits) + ' ' + ({ one: 'den', few: 'dny', many: 'dne', other: 'dnů' })[form];
};
const millimetres = new Intl.NumberFormat('cs-CZ', { maximumSignificantDigits: 21 });
const thickness = value => Number.isFinite(value) ? millimetres.format(value) + ' mm' : '—';
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const pos = value => Number.isFinite(value) && value > 0;
const nonneg = value => Number.isFinite(value) && value >= 0;
let storage;
try { storage = window.localStorage; } catch { storage = null; }
const loaded = PURStorage.load(storage, DEFAULT, today());
let state = loaded.state;
let j = state.job;
let r = state.rates;
let previewModel = null;
let previewPrintMissing = [];
let activeWorkspaceTab = 'calculation';
const routing = PURRouting.createController({
  document, getState: () => state, storage, api: PURMaps,
  onChange: () => { render(); save(); },
  onOpenSettings: () => { openSettings(); $('mapySettings').open = true; $('mapyApiKey').focus(); },
});

function notify(message, error = false) {
  $('notice').hidden = !message;
  $('notice').textContent = message;
  $('notice').className = 'alert' + (error ? ' error' : '');
}

function showStorageStatus(result) {
  $('saveStatus').textContent = result.warning
    ? (result.ok ? 'Zkontrolujte uložená data' : 'Změny nejsou uložené') : 'Uloženo v prohlížeči';
  $('storageWarning').hidden = !result.warning;
  $('storageMessage').textContent = result.warning;
  $('reloadStored').hidden = !result.stale;
}

function save(options) {
  const result = loaded.save(state, options);
  showStorageStatus(result);
  return result.ok;
}

function metric(label,value,sub='',cls=''){return `<div class="metric ${cls}"><span>${esc(label)}</span><strong>${esc(value)}</strong>${sub?`<small>${esc(sub)}</small>`:''}</div>`}function kv(label,value,cls=''){return `<div class="${cls}"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`}function kpi(label,value){return `<div class="kpi"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`}
function render() {
  const o = calculate(j, r);
  $('jobTitle').textContent = 'Výsledky kalkulace';
  $('jobSpec').textContent = `${unit(j.area, 'm²', 2)} · ${thickness(o.t)} · ${j.layers === 2 ? j.foam + ' + ' + j.second : j.foam}`;
  $('jobMethod').textContent = j.method;
  const messages = [...o.errors, ...o.warnings];
  $('alert').hidden = !messages.length;
  $('alert').className = 'alert' + (o.errors.length ? ' error' : '');
  $('alert').textContent = messages.join('  ·  ');
  $('printBtn').disabled = !!o.errors.length;
  $('hero').innerHTML = metric('Cena bez DPH', money(o.price), '', 'main')
    + metric('Základní cena / m²', money(o.baseUnitPrice), 'bez DPH a příplatku')
    + metric('Cena celkem', money(o.total), j.vat)
    + metric('Příspěvková marže', pct(o.margin), money(o.contribution), o.contribution < 0 ? 'bad' : '');
  $('material').innerHTML = kv('Čistý objem', unit(o.volume, 'm³', 2)) + kv('Objem nástřiku', unit(o.spray, 'm³', 2))
    + kv('Spotřeba celkem', unit(o.kg, 'kg', 1), 'total') + kv('ISO', unit(o.iso, 'kg', 1)) + kv('Polyol', unit(o.poly, 'kg', 1))
    + kv('Sudy ISO', unit(o.isoDrums, 'ks'))
    + Object.entries(o.polyDrums || {}).map(([key, value]) => kv('Sudy ' + key.split(' ')[0], unit(value, 'ks'))).join('')
    + kv('Nástřiky (min.)', unit(o.passes, '×')) + kv('Tepelný odpor izolace', unit(o.R, 'm²K/W', 2));
  $('work').innerHTML = kpi('Denní výkon', unit(o.perf, 'm²/den', 1)) + kpi('Dny zahrnuté do ceny', workDays(o.days))
    + kpi('Normová doba', workDays(o.normDays, 2)) + kpi('Pracovníci', nf(j.crew));
  $('workExtra').innerHTML = kv('Doprava', unit(o.km, 'km')) + kv('Hodiny podle placených dnů', unit(o.hours, 'h', 1))
    + kv('Fólie / páska', `${unit(o.foil, 'm²', 1)} / ${unit(o.tape, 'bm', 1)}`) + kv('Pytle odpadu', unit(o.bags, 'ks'));
  renderRealization(o);
  renderLogistics(o);
  routing.render();
  $('costs').innerHTML = (o.costItems || []).map(row => kv(row[0], money(row[1]))).join('')
    + kv('Zahrnuté náklady', money(o.cost), 'total') + kv('Provize z ceny', money(o.commission)) + kv('Příspěvek', money(o.contribution), 'total');
  $('cycles').innerHTML = kpi('Celkem', nf(o.cycles)) + kpi('Normový den', nf(o.cyclesDay));
  $('cycleMethod').textContent = o.cycleMethod || '';
  $('strategies').innerHTML = [...r.margins.map(row => row[0]), 'Ruční cena'].map((name, i) =>
    `<div class="strategy ${j.strategy === i + 1 ? 'active' : ''}"><span>${esc(name)}</span><strong>${money(o.prices?.[i])}</strong><small>${money(o.strategyPrices?.[i]?.baseUnitPrice)}/m²${o.surcharge ? ' + příplatek' : ''}</small></div>`
  ).join('');
  renderComparison(o);
  renderMobileSummary(o);
  return o;
}

function renderMobileSummary(o) {
  const valid = !o.errors.length;
  $('mobilePrice').textContent = valid ? money(o.price) : '—';
  $('mobileQuote').dataset.state = valid ? 'ready' : 'error';
  $('mobileSummaryLink').textContent = valid ? 'Cena a čas' : 'Chyba zadání';
  $('mobileSummaryLink').setAttribute('href', valid ? '#resultSummary' : '#alert');
}

function renderRealization(o) {
  const valid = !o.errors.length;
  const value = key => valid ? o[key] : NaN;
  $('realizationMetrics').innerHTML = metric('Normový čas', unit(value('normHours'), 'h', 1),
    valid ? `${workDays(o.normDays, 2)} při ${nf(r.hours, 2)} h/den` : 'Doplňte platné zadání')
    + metric('Rezervace posádky', workDays(value('reserve')),
      valid ? `Výkon ${unit(o.perf, 'm²/den', 1)}` : '');
  $('job_paidDays').placeholder = valid ? `Auto: ${nf(o.reserve)}` : 'Auto';
  $('job_paidDays_help').textContent = valid
    ? `${unit(o.hours, 'h', 1)} v ceně${j.paidDays === null ? ' · automaticky' : ''}` : 'Prázdné pole = automaticky';
}

function renderLogistics(o) {
  const valid = !o.errors.length;
  const mode = o.logisticsMode === 'manual' ? 'Ruční doprava'
    : o.logisticsMode === 'commute' ? 'Denní dojezd' : o.nights > 0 ? 'S noclehem' : 'Jednodenní dojezd';
  const nights = o.nights === 0 ? 'Bez noclehu'
    : unit(o.nights, o.nights === 1 ? 'noc' : o.nights < 5 ? 'noci' : 'nocí');
  const item = (label, value, detail = '') => `<div class="logisticsMetric"><span>${esc(label)}</span><strong>${esc(value)}</strong>${detail ? `<small>${esc(detail)}</small>` : ''}</div>`;
  $('logisticsSummary').innerHTML = valid
    ? item('Režim', mode) + item('Zpáteční cesty', nf(o.trips) + '×', unit(o.km, 'km celkem', 3)) + item('Nocleh', nights)
    : item('Režim', '—') + item('Zpáteční cesty', '—') + item('Nocleh', '—');
  $('logisticsSummary').dataset.mode = valid ? o.logisticsMode : 'pending';
  $('enableAutoLogistics').hidden = j.logisticsMode !== 'manual';
}

function strategyDescription() {
  if (j.strategy === 5) return 'Ruční cena za m² se použije jako základ. Příplatek se přičte zvlášť; kalkulačka dál hlídá náklady a výslednou marži.';
  const descriptions = [
    'Konkurenční: nižší cílová marže pro cenově citlivou zakázku.',
    'Standardní: běžná nabídka podle nastavené cílové marže.',
    'B2B: sazba pro obchodní spolupráci podle nastavené marže.',
    'Rámcová: sazba pro rámcovou spolupráci podle nastavené marže.',
  ];
  return (descriptions[j.strategy - 1] || '') + ` Cílová marže: ${nf(r.margins[j.strategy - 1]?.[1], 2)} %. Provize je zahrnutá ve výpočtu.`;
}

function renderComparison(o) {
  const strategy = j.strategy === 5 ? 'Ruční cena' : r.margins[j.strategy - 1]?.[0] || '';
  $('priceSummary').innerHTML = `<div class="quoteHeading"><h1>Nabídka · ${thickness(o.t)}</h1><span>${unit(j.area, 'm²', 2)} · ${esc(strategy)}</span></div>`
    + `<div class="quotePrice"><span>Cena bez DPH</span><strong>${money(o.price)}</strong></div>`
    + `<dl class="quoteBreakdown"><div><dt>Základní cena / m²</dt><dd>${money(o.baseUnitPrice)}</dd></div>`
    + (o.surcharge > 0 ? `<div><dt>Příplatek</dt><dd>${money(o.surcharge)}</dd></div>` : '')
    + `<div class="quoteTotal"><dt>Celkem <small>${esc(j.vat)}</small></dt><dd>${money(o.total)}</dd></div></dl>`;
  $('strategyExplanation').textContent = strategyDescription();
  $('comparisonNote').textContent = 'R je tepelný odpor samotné izolace.'
    + (j.strategy === 5 ? ' Při ruční ceně mají všechny tloušťky stejnou prodejní cenu za m²; materiál a tepelný odpor se mění.' : '')
    + (j.performance === 'Ruční výkon' ? ' Zadaný ruční denní výkon se používá pro všechny tloušťky.' : '');
  const variants = compareVariants(j, r);
  for (const option of $('job_thickVariant').options) {
    option.disabled = !variants.some(variant => variant.key === option.value && variant.available);
  }
  $('variantCards').innerHTML = variants.map(variant => {
    const calculation = variant.calculation;
    const difference = Number.isFinite(variant.difference)
      ? `${variant.difference > 0 ? '+' : ''}${money(variant.difference)} proti vybrané` : '';
    return `<article class="variantCard ${variant.selected ? 'selected' : ''} ${variant.available ? '' : 'unavailable'}"><div class="variantHeading"><h3>${thickness(variant.thickness)}</h3>${variant.selected ? '<span class="tag">Hlavní nabídka</span>' : ''}</div>`
      + (variant.available
        ? `<strong class="variantPrice">${money(calculation.price)}</strong><small>bez DPH · ${money(calculation.total)} celkem</small><p>R = ${unit(calculation.R, 'm²K/W', 2)}</p><p class="variantDifference">${esc(difference)}</p>`
        : `<p class="bad">Nedostupná varianta</p><p class="variantReason">${esc(calculation.errors.join(' '))}</p>`)
      + `<button class="btn ${variant.selected ? 'primary' : ''}" type="button" data-variant="${esc(variant.key)}" ${!variant.available || variant.selected ? 'disabled' : ''}>${variant.selected ? 'Vybraná varianta' : 'Zvolit ' + thickness(variant.thickness)}</button></article>`;
  }).join('');
}

const choice = rows => rows.map(row => Array.isArray(row) ? row[0] : row);
const field = (key, label, type = 'number', options = {}) => ({ key, label, type, ...options });
const num = (key, label, options) => field(key, label, 'number', options);
const txt = (key, label, options) => field(key, label, 'text', options);
const sel = (key, label, options, extra) => field(key, label, 'select', { options, ...extra });

function formField(f, scope = 'job') {
  const value = (scope === 'job' ? j : r)[f.key];
  const id = scope + '_' + f.key;
  const attributes = `id="${id}" data-scope="${scope}" data-key="${f.key}"${f.note ? ` aria-describedby="${id}_help"` : ''}`;
  let control;
  if (f.type === 'select') {
    const knownValue = f.options.some(item => String(Array.isArray(item) ? item[0] : item) === String(value));
    control = `<select ${attributes} ${f.numeric ? 'data-num="1"' : ''}>${knownValue ? '' : '<option value="" disabled selected>Vyberte hodnotu</option>'}${f.options.map(item => {
      const [v, label] = Array.isArray(item) ? item : [item, item];
      return `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(label)}</option>`;
    }).join('')}</select>`;
  } else if (f.type === 'textarea') {
    control = `<textarea ${attributes} rows="4">${esc(value)}</textarea>`;
  } else if (f.type === 'checkbox') {
    control = `<input ${attributes} type="checkbox" ${value ? 'checked' : ''}>`;
  } else {
    control = `<input ${attributes} type="${f.type}" ${f.type === 'number' ? `step="${f.step ?? 'any'}" min="${f.min ?? 0}"${f.max !== undefined ? ` max="${f.max}"` : ''} inputmode="decimal"` : ''} ${f.required ? 'required' : ''} value="${esc(value)}" placeholder="${esc(f.placeholder || '')}">`;
  }
  return `<div class="field ${f.wide ? 'span' + f.wide : ''} ${f.type === 'checkbox' ? 'checkfield' : ''}" id="wrap_${id}"><label for="${id}">${esc(f.label)}</label>${control}${f.note ? `<small id="${id}_help" class="fieldHelp">${esc(f.note)}</small>` : ''}</div>`;
}

function section(name, fields, collapse = false, scope = 'job', className = '') {
  const body = `<div class="fields">${fields.map(f => formField(f, scope)).join('')}</div>`;
  return collapse
    ? `<details class="section ${esc(className)}"><summary>${esc(name)}</summary>${body}</details>`
    : `<section class="section ${esc(className)}"><h3>${esc(name)}</h3>${body}</section>`;
}

function table(name, headers, rows, keys, options = {}) {
  return `<details class="section"><summary>${esc(name)}</summary><div class="settingsTable"><table><thead><tr>${headers.map(header => `<th>${esc(header)}</th>`).join('')}</tr></thead><tbody>${rows.map((row, i) => `<tr>${keys.map((key, column) => {
    if (options.readonly?.includes(key)) return `<td>${esc(row[key])}</td>`;
    return `<td><input aria-label="${esc(headers[column] + ' ' + (row.name || row[0]))}" type="number" step="any" min="0" data-scope="table" data-table="${options.table}" data-row="${i}" data-col="${key}" value="${esc(row[key])}" ${options.table === 'foams' && i === 1 && key === 'ratio' ? 'readonly' : ''}></td>`;
  }).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}

function buildForm() {
  const foams = r.foams.map(foam => foam.name);
  $('paidDaysControl').innerHTML = formField(num('paidDays', 'Dny v ceně', {
    step: 1, min: 1, placeholder: 'Automaticky',
    note: 'Prázdné pole = automaticky',
  }));
  $('crewControl').innerHTML = formField(num('crew', 'Posádka (os.)', { step: 1, min: 1 }));
  $('routeAddressControl').innerHTML = formField(txt('address', 'Místo realizace', { placeholder: 'Obec nebo adresa zakázky' }));
  $('routeDistanceControl').innerHTML = formField(num('distance', 'Km tam', { placeholder: 'Načíst / zadat' }));
  $('mapyRateFields').innerHTML = [
    txt('originAddress', 'Výchozí město'),
    num('overnightThresholdKm', 'Limit pro nocleh (km)', { note: 'Do limitu včetně každodenní dojezd. Nad limitem nocleh mezi pracovními dny.' }),
  ].map(item => formField(item, 'rates')).join('');
  $('mapyAllowedHost').textContent = location.host || 'doménu této aplikace';
  $('jobForm').innerHTML = section('Zadání zakázky', [
    num('area', 'Plocha (m²)', { required: true }),
    num('thick', 'Výchozí tloušťka (mm)', { required: true }),
    sel('foam', 'Pěna', foams), sel('method', 'Aplikace', r.methods),
    sel('construction', 'Konstrukce', r.constructions, { wide: 2 }),
    sel('condition', 'Podmínky stavby', choice(r.conditions)),
    sel('cover', 'Zakrytí', choice(r.covers)), sel('finish', 'Dokončení', choice(r.finishes)),
  ], false, 'job', 'technicalSection');
  $('pricingControls').innerHTML = [
    sel('strategy', 'Cenová strategie', [...r.margins.map((row, i) => [i + 1, row[0]]), [5, 'Ruční cena']], { numeric: true }),
    sel('vat', 'DPH', r.vats),
    num('manualPrice', 'Základní cena (Kč/m²)', { wide: 2, note: 'Bez DPH a bez případného příplatku.' }),
  ].map(item => formField(item)).join('');
  $('customerForm').innerHTML = section('Zákazník a nabídka', [
    txt('customerIco', 'IČO zákazníka'), txt('customerDic', 'DIČ zákazníka'),
    txt('customer', 'Zákazník / firma', { wide: 2 }), txt('customerAddress', 'Adresa zákazníka', { wide: 2 }),
    txt('number', 'Číslo nabídky'), field('date', 'Datum nabídky', 'date', { required: true }),
    txt('contact', 'Kontakt (telefon / e-mail)', { wide: 2 }),
    txt('detail', 'Upřesnění konstrukce', { wide: 2 }),
  ], false, 'job', 'customerSection');
  $('logisticsControls').innerHTML = section('Ruční úpravy dopravy', [
    sel('logisticsMode', 'Výpočet dopravy', [['auto', 'Automaticky podle vzdálenosti'], ['manual', 'Ruční výjimka']]),
    num('trips', 'Zpáteční výjezdy', { step: 1 }),
    num('nights', 'Noci', { step: 1 }), num('mealDays', 'Dny se stravným', { step: 1 }),
  ], false, 'job', 'logisticsSection');
  $('offerOptions').innerHTML = section('Podoba nabídky', [
    sel('offerFormat', 'Rozpis ceny', [['summary', 'Souhrnný'], ['detailed', 'Podrobný']], { note: 'Oba rozpisy mají stejnou konečnou cenu.' }),
    field('includeAlternatives', 'Přiložit porovnání tlouštěk k nabídce', 'checkbox'),
  ]);
  $('form').innerHTML = section('Dodavatel a nabídka', [
    txt('supplier', 'Dodavatel'), txt('supplierAddress', 'Adresa', { wide: 2 }), txt('ico', 'IČO'),
    txt('dic', 'DIČ'), txt('phone', 'Telefon'), txt('email', 'E-mail'), txt('bank', 'Bankovní účet'),
    num('valid', 'Platnost nabídky (dny)', { step: 1 }),
    field('offerTerms', 'Obchodní a platební podmínky', 'textarea', { wide: 3 }),
  ], true, 'rates') + `<details class="section"><summary>Logo v hlavičce nabídky</summary><div class="logoSettings"><label for="logoUpload">Logo PNG nebo JPEG (do 1 MB)</label><input id="logoUpload" type="file" accept="image/png,image/jpeg"><div id="logoPreview"></div><button id="removeLogo" class="btn" type="button">Odebrat logo</button><small id="logoStatus" role="status"></small></div></details>`
    + section('Pokročilé volby', [
      sel('thickVariant', 'Vybraná varianta tloušťky', choice(r.variants)),
      sel('layers', 'Počet materiálových vrstev', [[1, '1'], [2, '2']], { numeric: true }),
      num('first', 'První vrstva (mm)'), sel('second', 'Druhá pěna', foams),
      num('overlap', 'Přesah pro ořez (mm)'), num('extra', 'Procesní přídavek (%)', { max: 99.99 }),
      sel('performance', 'Určení výkonu', ['Norma OTZ', 'Ruční výkon']),
      num('manualPerf', 'Ruční výkon (m²/den)'),
      num('hose', 'Délka hadice (m)', { note: 'Evidenční údaj; cenu ani výkon nemění.' }),
    ], true) + section('Ostatní ruční náklady', [
      num('other', 'Další náklady (Kč)'), sel('surcharge', 'Příplatek za nepřipravenost', ['Ne', 'Ano']),
      num('fixed', 'Pevná provize / režie (Kč)'), num('commission', 'Provize z ceny (%)', { max: 99.99 }),
      num('foil', 'Fólie (m²)', { placeholder: 'Automaticky' }), num('tape', 'Páska (bm)', { placeholder: 'Automaticky' }),
      num('bags', 'Pytle (ks)', { step: 1, placeholder: 'Automaticky' }),
    ], true) + section('Sazby a technické parametry', [
      num('iso', 'ISO (Kč/kg)'), num('crewCost', 'Posádka (Kč/den)'), num('machine', 'Technologie (Kč/den)'),
      num('ppe', 'OOPP (Kč/den)'), num('km', 'Doprava (Kč/km)'), num('meal', 'Stravné (Kč/os./den)'),
      num('hotel', 'Ubytování (Kč/noc)'), sel('hotelUnit', 'Ubytování za', ['Osoba', 'Posádka']),
      num('foilCost', 'Fólie (Kč/m²)'), num('tapeCost', 'Páska (Kč/bm)'), num('bagCost', 'Pytel (Kč/ks)'),
      num('hours', 'Pracovní den (h)', { note: 'Přepočet dnů na hodiny; denní sazbu nemění.' }),
      num('bagL', 'Objem pytle (l)'), num('compression', 'Stlačení odpadu (×)'), num('surchargeCost', 'Příplatek (Kč)'),
      num('isoDrum', 'Sud ISO (kg)'), num('cycleL', 'Objem / cyklus (l)'), num('cycleKg', 'Odhad kg / cyklus'),
    ], true, 'rates')
    + table('Parametry pěn', ['Pěna', 'Kód', 'Kč/kg polyol', 'kg/m³', 'λ', 'Max. mm', 'ISO %', 'ISO kg/l', 'Polyol kg/l', 'Sud kg'], r.foams, ['name', 'code', 'price', 'kg', 'lam', 'max', 'ratio', 'isoD', 'polyD', 'drum'], { table: 'foams', readonly: ['name', 'code'] })
    + table('Výkonové normy (m²/den)', ['mm', 'S500 rastr', 'S500 přesno', 'S500 volná', 'H200'], r.norms, [0, 1, 2, 3, 4], { table: 'norms', readonly: [0] })
    + table('Koeficienty podmínek', ['Podmínky', 'Koeficient'], r.conditions, [0, 1], { table: 'conditions', readonly: [0] })
    + table('Zakrytí', ['Zakrytí', 'Výkon', 'Fólie m²/m²', 'Páska bm/m²'], r.covers, [0, 1, 2, 3], { table: 'covers', readonly: [0] })
    + table('Koeficienty dokončení', ['Dokončení', 'Koeficient'], r.finishes, [0, 1], { table: 'finishes', readonly: [0] })
    + table('Cílové marže', ['Strategie', 'Marže (%)'], r.margins, [0, 1], { table: 'margins', readonly: [0] });
  prepareCustomerLookup();
  $('logoUpload').addEventListener('change', uploadLogo);
  $('removeLogo').onclick = () => { r.logo = ''; updateLogo(); save(); };
  updateLogo();
  visibility();
  routing.attach();
}

function visibility() {
  for (const [key, hidden] of [
    ['first', j.layers !== 2], ['second', j.layers !== 2], ['overlap', j.method !== r.methods[0]],
    ['manualPerf', j.performance !== 'Ruční výkon'], ['manualPrice', j.strategy !== 5],
    ['trips', j.logisticsMode !== 'manual'], ['nights', j.logisticsMode !== 'manual'],
  ]) {
    const element = $('wrap_job_' + key);
    if (element) element.hidden = hidden;
  }
}

function updateLogo() {
  $('logoPreview').innerHTML = r.logo ? `<img src="${esc(r.logo)}" alt="Logo dodavatele">` : '<span>Logo není nastavené.</span>';
  $('removeLogo').disabled = !r.logo;
}

async function uploadLogo(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const status = $('logoStatus');
  if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 1024 * 1024) {
    status.textContent = 'Vyberte PNG nebo JPEG o velikosti nejvýše 1 MB.';
    event.target.value = '';
    return;
  }
  const currentRates = r;
  try {
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = resolve;
      image.onerror = reject;
      image.src = data;
    });
    if (r !== currentRates) return;
    r.logo = data;
    updateLogo();
    status.textContent = 'Logo je připravené pro nabídku.';
    save();
  } catch { status.textContent = 'Obrázek se nepodařilo načíst. Vyberte jiný PNG nebo JPEG.'; }
  event.target.value = '';
}

const aresFields = ['customer', 'customerAddress', 'customerDic'];
const aresEndpoint = 'https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/';
let customerLookupTimer;
let customerLookupRequest;

function lookupStatus(message, retry = false) {
  $('customerLookupStatus').textContent = message;
  $('retryCustomerLookup').hidden = !retry;
}

function stopCustomerLookup() {
  clearTimeout(customerLookupTimer);
  const request = customerLookupRequest;
  customerLookupRequest = null;
  request?.abort();
}

function prepareCustomerLookup() {
  stopCustomerLookup();
  const input = $('job_customerIco');
  input.inputMode = 'numeric';
  input.setAttribute('aria-describedby', 'customerLookupStatus');
  $('wrap_job_customerIco').insertAdjacentHTML('beforeend',
    '<small id="customerLookupStatus" role="status"></small><button class="btn" type="button" id="retryCustomerLookup" hidden>Zkusit znovu</button>');
  $('retryCustomerLookup').onclick = () => {
    input.focus();
    scheduleCustomerLookup(0);
  };
  input.addEventListener('blur', () => {
    const ico = input.value.replace(/\s/g, '');
    if (ico && !/^\d{8}$/.test(ico)) lookupStatus('Zadejte osm číslic.');
  });
}

function updateCustomerField(key, value) {
  j[key] = value;
  $('job_' + key).value = value;
}

function scheduleCustomerLookup(delay = 300) {
  stopCustomerLookup();
  const ico = String(j.customerIco ?? '').replace(/\s/g, '');
  const previous = state.customerAres;
  if (previous && previous.ico !== ico) {
    // Drop values from the previous company while retaining manual edits.
    for (const key of aresFields) {
      const autoValue = previous.fields?.[key];
      if (autoValue && j[key] === autoValue) updateCustomerField(key, '');
    }
    delete state.customerAres;
  }
  lookupStatus('');
  if (!/^\d{8}$/.test(ico)) return;
  if (j.customerIco !== ico) updateCustomerField('customerIco', ico);
  if (state.customerAres?.ico === ico) {
    lookupStatus('Firma nalezena v ARES.');
    return;
  }
  lookupStatus('Vyhledávám v ARES…');
  customerLookupTimer = setTimeout(() => loadAresCustomer(ico), delay);
}

async function loadAresCustomer(ico) {
  const request = new AbortController();
  customerLookupRequest = request;
  const timeout = setTimeout(() => request.abort(), 8000);
  const isCurrent = () => customerLookupRequest === request && j.customerIco === ico;

  try {
    const response = await fetch(aresEndpoint + ico, {
      signal:request.signal, credentials:'omit', referrerPolicy:'no-referrer'
    });
    if (!isCurrent()) return;
    if (response.status === 404) {
      lookupStatus('ARES toto IČO nenašel. Údaje zadejte ručně.');
      return;
    }
    if (!response.ok) throw new Error('ARES lookup failed');
    const subject = await response.json();
    if (!isCurrent()) return;
    const name = subject?.obchodniJmeno;
    if (subject?.ico !== ico || typeof name !== 'string' || !name.trim()) {
      throw new Error('Invalid ARES response');
    }

    const values = {
      customer:name,
      customerAddress:subject.sidlo?.textovaAdresa,
      customerDic:subject.dic,
    };
    const fields = {};
    for (const key of aresFields) {
      const value = typeof values[key] === 'string' ? values[key].trim() : '';
      if (!value || String(j[key] ?? '').trim()) continue;
      updateCustomerField(key, value);
      fields[key] = value;
    }
    state.customerAres = {ico,fields};
    lookupStatus(Object.keys(fields).length ? 'Doplněno z ARES.' : 'Firma nalezena v ARES.');
    render();
    save();
  } catch {
    if (isCurrent()) lookupStatus('ARES je nedostupný. Údaje můžete zadat ručně.', true);
  } finally {
    clearTimeout(timeout);
    if (customerLookupRequest === request) customerLookupRequest = null;
  }
}

document.addEventListener('input', event => {
  const element = event.target;
  const d = element.dataset;
  if (!d.scope) return;
  const value = element.type === 'checkbox' ? element.checked
    : element.type === 'number' || d.num ? (element.value === '' ? null : Number(element.value)) : element.value;
  if (d.scope === 'job' && d.key === 'thickVariant'
      && !compareVariants(j, r).some(variant => variant.key === value && variant.available)) {
    element.value = j.thickVariant;
    return;
  }
  if (d.scope === 'table') {
    r[d.table][+d.row][d.col] = value;
    if (d.table === 'foams' && +d.row === 1 && ['isoD', 'polyD'].includes(d.col)) {
      const foam = r.foams[1];
      foam.ratio = pos(foam.isoD) && pos(foam.polyD) ? 100 * foam.isoD / (foam.isoD + foam.polyD) : null;
      document.querySelector('[data-table="foams"][data-row="1"][data-col="ratio"]').value = foam.ratio ?? '';
    }
  } else {
    if (d.scope === 'job' && d.key === 'logisticsMode' && value === 'manual' && j.logisticsMode === 'auto') {
      const current = calculate(j, r);
      if (!current.errors.length) {
        j.trips = current.trips;
        j.nights = current.nights;
        $('job_trips').value = j.trips;
        $('job_nights').value = j.nights;
      }
    }
    (d.scope === 'job' ? j : r)[d.key] = value;
    routing.handleInput(d.scope, d.key);
  }
  if (d.scope === 'job' && d.key === 'customerIco') scheduleCustomerLookup();
  visibility();
  render();
  save();
});

function showWorkspaceTab(name, focus = false) {
  const names = ['calculation', 'customer', 'comparison'];
  if (!names.includes(name)) return;
  activeWorkspaceTab = name;
  for (const key of names) {
    const selected = key === name;
    $('tab_' + key).setAttribute('aria-selected', String(selected));
    $('tab_' + key).tabIndex = selected ? 0 : -1;
    $(key + 'Panel').hidden = !selected;
  }
  if (focus) $('tab_' + name).focus();
}

$('workspaceTabs').addEventListener('click', event => {
  const button = event.target.closest('button[data-workspace-tab]');
  if (button) showWorkspaceTab(button.dataset.workspaceTab);
});
$('workspaceTabs').addEventListener('keydown', event => {
  const button = event.target.closest('button[data-workspace-tab]');
  if (!button || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const names = ['calculation', 'customer', 'comparison'];
  const current = names.indexOf(button.dataset.workspaceTab);
  const index = event.key === 'Home' ? 0 : event.key === 'End' ? names.length - 1
    : (current + (event.key === 'ArrowRight' ? 1 : -1) + names.length) % names.length;
  showWorkspaceTab(names[index], true);
});

function setModal(overlay, open) {
  $(overlay).hidden = !open;
  const anyModal = !$('settingsOverlay').hidden || !$('previewOverlay').hidden;
  document.body.classList.toggle('settings-open', anyModal);
  $('workspaceHeader').inert = anyModal;
  $('workspace').inert = anyModal;
}

function openSettings() {
  setModal('settingsOverlay', true);
  $('settingsBtn').setAttribute('aria-expanded', 'true');
  $('closeSettings').focus();
}

function closeSettings() {
  setModal('settingsOverlay', false);
  $('settingsBtn').setAttribute('aria-expanded', 'false');
  save();
  $('settingsBtn').focus();
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00');
  return Number.isFinite(date.getTime()) && date.getFullYear() === Number(value.slice(0, 4))
    && date.getMonth() + 1 === Number(value.slice(5, 7)) && date.getDate() === Number(value.slice(8, 10));
}

function missingPrintDetails(calculation) {
  const missing = [];
  if (!validDate(j.date)) missing.push('platné datum nabídky');
  if (!Number.isFinite(calculation.vatRate)) missing.push('režim DPH');
  if (!Number.isInteger(r.valid) || r.valid < 0 || !String(r.supplier ?? '').trim() || !String(r.ico ?? '').trim()) {
    missing.push('údaje dodavatele a platnost nabídky');
  }
  return missing;
}

function currentOffer(calculation = calculate(j, r)) {
  return PUROffers.createOffer(j, r, calculation, compareVariants(j, r));
}

function openPreview() {
  const calculation = calculate(j, r);
  if (calculation.errors.length) return;
  previewPrintMissing = missingPrintDetails(calculation);
  previewModel = currentOffer(calculation);
  $('previewContent').innerHTML = PUROffers.renderOffer(previewModel);
  $('offer').innerHTML = $('previewContent').innerHTML;
  const shareMissing = [];
  if (!String(j.customer ?? '').trim()) shareMissing.push('zákazníka');
  if (!String(j.address ?? '').trim()) shareMissing.push('místo realizace');
  const notices = [];
  if (previewModel.logoWarning) notices.push(previewModel.logoWarning);
  if (previewPrintMissing.length) notices.push('Pro tisk a sdílení doplňte ' + previewPrintMissing.join(', ') + '.');
  if (shareMissing.length) notices.push('Pro sdílení doplňte ' + shareMissing.join(' a ') + '.');
  $('previewMissing').hidden = !notices.length;
  $('previewMissing').textContent = notices.join(' ');
  $('doPrint').disabled = !!previewPrintMissing.length;
  $('shareOfferBtn').disabled = true;
  $('shareOfferBtn').removeAttribute('aria-busy');
  $('shareStatus').textContent = '';
  previewPdf = null;
  setModal('previewOverlay', true);
  $('closePreview').focus();
  if (!previewPrintMissing.length && !shareMissing.length) {
    previewPdf = { number: j.number, model: previewModel };
    void prepareOfferPdf(previewPdf);
  }
}

function closePreview() {
  previewPdf = null;
  previewModel = null;
  setModal('previewOverlay', false);
  $('printBtn').focus();
}

function preparePrint() {
  let errors;
  let model;
  if (previewModel && !$('previewOverlay').hidden) {
    model = previewModel;
    errors = previewPrintMissing.map(item => 'Doplňte ' + item + '.');
  } else {
    const calculation = calculate(j, r);
    errors = [...calculation.errors, ...missingPrintDetails(calculation).map(item => 'Doplňte ' + item + '.')];
    if (!errors.length) model = currentOffer(calculation);
  }
  $('offer').innerHTML = errors.length
    ? `<div class="printhead"><h1>Nabídku nelze vytisknout</h1></div><p>Opravte zadání a spusťte tisk znovu.</p><ul>${errors.map(error => `<li>${esc(error)}</li>`).join('')}</ul>`
    : PUROffers.renderOffer(model);
  return !errors.length;
}

function replaceState(next, options) {
  stopCustomerLookup();
  state = next;
  j = state.job;
  r = state.rates;
  buildForm();
  render();
  return save(options);
}

function startNewOffer() {
  if (!confirm('Založit novou nabídku? Aktuální zadání a zákazník se vymažou. Dodavatel, sazby, logo a podmínky zůstanou. Aktuální nabídku lze předem stáhnout jako zálohu v Nastavení.')) return;
  replaceState(PURStorage.newOffer(state, DEFAULT, today()));
  notify('Nová nabídka je připravená. Dodavatel a nastavení zůstaly zachované.');
  showWorkspaceTab('calculation');
  $('job_area').focus();
}

function exportBackup() {
  const blob = new Blob([PURStorage.exportBackup(state)], { type: 'application/json' });
  downloadOfferPdf(new File([blob], 'PUR-zaloha-' + today() + '.json', { type: blob.type }));
}

async function restoreBackup(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('Záloha je příliš velká (maximum 5 MB).');
    const restored = PURStorage.importBackup(await file.text(), DEFAULT);
    if (!confirm('Nahradit aktuální nabídku a nastavení daty ze zálohy?')) return;
    if (!replaceState(restored, { replace: true })) {
      $('backupStatus').textContent = 'Záloha byla načtena do formuláře, ale uložení selhalo. Soubor zálohy si ponechte.';
      return;
    }
    closeSettings();
    notify('Nabídka a nastavení byly obnoveny ze zálohy.');
  } catch (error) {
    $('backupStatus').textContent = error.message || 'Zálohu se nepodařilo načíst.';
  } finally { event.target.value = ''; }
}

let previewPdf;
let pdfScripts;

function loadPdfScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(new Error('Could not load ' + src));
    };
    document.head.append(script);
  });
}

async function loadPdfScripts() {
  for (const directory of ['./pdf/', './public/pdf/']) {
    try {
      await loadPdfScript(directory + 'pdfmake.min.js');
      await loadPdfScript(directory + 'vfs_fonts.js');
      await loadPdfScript(directory + 'offer-model-pdf.js');
      return;
    } catch {
      // The repository root and the deployed site use different publish roots.
    }
  }
  throw new Error('Could not load PDF generator');
}

async function prepareOfferPdf(preview) {
  const button = $('shareOfferBtn');
  const status = $('shareStatus');
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  status.textContent = 'Připravuji PDF…';

  try {
    pdfScripts ??= loadPdfScripts().catch(error => {
      pdfScripts = null;
      throw error;
    });
    await pdfScripts;
    if (previewPdf !== preview) return;

    let warning = '';
    const blob = await window.makeOfferPdf(preview.model, message => { warning = String(message); });
    if (previewPdf !== preview) return;
    const number = String(preview.number ?? '').trim().replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 60);
    const filename = 'cenova-nabidka-PUR' + (number ? '-' + number : '') + '.pdf';
    preview.file = new File([blob], filename, {type:'application/pdf'});
    preview.warning = warning;
    status.textContent = warning;
  } catch {
    if (previewPdf === preview) status.textContent = 'PDF se nepodařilo připravit. Zkuste to znovu.';
  } finally {
    if (previewPdf === preview) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }
}

function downloadOfferPdf(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function sharePreview() {
  const preview = previewPdf;
  if (!preview || preview.sharing || $('shareOfferBtn').disabled) return;
  const status = $('shareStatus');
  if (!preview.file) {
    await prepareOfferPdf(preview);
    if (previewPdf === preview && preview.file) status.textContent = 'PDF je připravené. Stiskněte Sdílet.';
    return;
  }

  preview.sharing = true;
  status.textContent = preview.warning || '';
  const data = {files:[preview.file]};
  try {
    try {
      if (typeof navigator.share === 'function' && navigator.canShare?.(data)) {
        await navigator.share(data);
        return;
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }

    if (previewPdf !== preview) return;
    downloadOfferPdf(preview.file);
    status.textContent = ['PDF se stahuje.', preview.warning].filter(Boolean).join(' ');
  } finally {
    preview.sharing = false;
  }
}
$('settingsBtn').setAttribute('aria-controls', 'settings');
$('settingsBtn').setAttribute('aria-expanded', 'false');
$('settingsBtn').onclick = openSettings;
$('closeSettings').onclick = closeSettings;
$('settingsOverlay').addEventListener('click', event => { if (event.target === $('settingsOverlay')) closeSettings(); });
$('reloadStored').onclick = () => {
  if (save() || confirm('Načíst uložené údaje a zahodit místní neuložené změny? Předem si je můžete stáhnout jako zálohu v Nastavení.')) location.reload();
};
$('newOfferBtn').onclick = startNewOffer;
$('enableAutoLogistics').onclick = () => {
  j.logisticsMode = 'auto';
  $('job_logisticsMode').value = 'auto';
  visibility(); render(); save();
};
$('exportBackup').onclick = exportBackup;
$('importBackup').addEventListener('change', restoreBackup);
$('reset').onclick = () => {
  if (!confirm('Obnovit všechny výchozí hodnoty včetně dodavatele, sazeb a zákazníka? Před obnovením si můžete stáhnout zálohu JSON.')) return;
  const next = PURStorage.defaults(DEFAULT);
  next.job.date = today();
  replaceState(next, { replace: true });
};
$('variantCards').addEventListener('click', event => {
  const button = event.target.closest('button[data-variant]');
  if (!button || button.disabled) return;
  const variant = compareVariants(j, r).find(item => item.key === button.dataset.variant);
  if (!variant?.available) return;
  j.thickVariant = variant.key;
  $('job_thickVariant').value = variant.key;
  render();
  save();
  // Re-rendering replaces the clicked control; keep focus in the comparison.
  const selectedCard = $('variantCards').querySelector('.selected');
  selectedCard.tabIndex = -1;
  selectedCard.focus();
});
$('shareOfferBtn').onclick = sharePreview;
$('printBtn').onclick = openPreview;
$('closePreview').onclick = closePreview;
$('previewOverlay').addEventListener('click', event => { if (event.target === $('previewOverlay')) closePreview(); });
$('doPrint').onclick = () => { if (preparePrint()) window.print(); };
window.addEventListener('beforeprint', preparePrint);

document.addEventListener('keydown', event => {
  const dialog = !$('previewOverlay').hidden ? $('previewDialog') : !$('settingsOverlay').hidden ? $('settings') : null;
  if (!dialog) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    if (!$('previewOverlay').hidden) closePreview(); else closeSettings();
  } else if (event.key === 'Tab') {
    const controls = [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex="0"]')]
      .filter(element => element.getClientRects().length);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
});

buildForm();
render();
if (loaded.warning) showStorageStatus({ ok: true, warning: loaded.warning });
else save();

if ('serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:') {
  let updateRequested = false;
  let reloading = false;
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    if (updateRequested && !reloading && save()) {
      reloading = true;
      location.reload();
    } else if (!reloading && navigator.serviceWorker.controller) {
      // Another tab may have accepted the update. Preserve this tab until its
      // user saves and reloads rather than silently discarding its current UI.
      $('updateNotice').hidden = false;
      $('updateApp').onclick = () => { if (save()) location.reload(); };
    }
  });
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
      const showUpdate = () => {
        if (!registration.waiting || !navigator.serviceWorker.controller) return;
        $('updateNotice').hidden = false;
        $('updateApp').onclick = () => {
          if (!save()) return;
          updateRequested = true;
          if (registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
          else location.reload();
        };
      };
      showUpdate();
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => { if (worker.state === 'installed') showUpdate(); });
      });
      // Recheck when an installed app returns after being open in the background.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void registration.update().catch(() => {});
      });
    } catch { notify('Offline režim zatím není připravený. Při dalším připojení stránku znovu načtěte.'); }
  });
}
