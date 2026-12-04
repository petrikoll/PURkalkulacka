(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PURStorage = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = 1;
  const KEYS = {
    settings: 'pur-kalkulacka-settings-v1',
    draft: 'pur-kalkulacka-draft-v1',
    legacy: 'pur-kalkulacka-v4-html-1',
  };
  const DEFAULT_TERMS = 'Konkrétní skladba, vhodnost podkladu a podmínky realizace se upřesní před objednáním. Platební podmínky budou uvedeny v objednávce.';
  const clone = value => JSON.parse(JSON.stringify(value));
  const object = value => !!value && typeof value === 'object' && !Array.isArray(value);

  function defaults(original) {
    const state = clone(original);
    state.job.offerFormat = 'summary';
    state.job.includeAlternatives = false;
    state.rates.offerTerms = DEFAULT_TERMS;
    state.rates.logo = '';
    return state;
  }

  // Only known keys are restored. Missing fields are migrated; deliberate nulls
  // and zeroes survive and are validated by the calculator, not silently replaced.
  function merge(template, value) {
    if (Array.isArray(template)) {
      if (!Array.isArray(value)) return clone(template);
      return template.map((item, index) => merge(item, value[index]));
    }
    if (object(template)) {
      const source = object(value) ? value : {};
      return Object.fromEntries(Object.entries(template).map(([key, item]) => [key, merge(item, source[key])]));
    }
    if (value === undefined || (value !== null && typeof value === 'object')) return template;
    return value;
  }

  function normalize(value, original) {
    if (!object(value) || !object(value.job) || !object(value.rates)) {
      throw new Error('Záloha neobsahuje nabídku a nastavení.');
    }
    const state = merge(defaults(original), value);
    // Existing offers explicitly priced their own trips and nights. Adopting
    // the new automatic rule must not silently change those stored prices.
    if (value.job.logisticsMode === undefined) {
      if (['area', 'distance', 'trips', 'nights'].some(key => Object.prototype.hasOwnProperty.call(value.job, key))) {
        state.job.logisticsMode = 'manual';
      }
    } else {
      // Keep explicitly malformed values visible to calculator validation;
      // generic merge would otherwise replace an object with the default.
      state.job.logisticsMode = clone(value.job.logisticsMode);
    }
    // Missing sources belong to older manual distances. Explicit malformed
    // sources must reach validation instead of laundering stale routes as manual.
    state.job.distanceSource = value.job.distanceSource === undefined ? 'manual' : clone(value.job.distanceSource);
    state.rates.originAddress = String(state.rates.originAddress ?? '');
    for (const key of ['originQuery', 'destinationQuery', 'originName', 'destinationName', 'calculatedAt']) {
      state.job.route[key] = String(state.job.route[key] ?? '');
    }
    // Do not turn malformed imported flags into an apparently unrestricted route.
    const restricted = object(value.job.route) ? value.job.route.restricted : undefined;
    state.job.route.restricted = restricted === undefined ? false : clone(restricted);
    // Older hand-edited backups may use a number for an identifier. Keep what
    // the text input displays and what the customer document receives identical.
    for (const [scope, keys] of [
      ['job', ['number', 'date', 'customer', 'customerAddress', 'customerIco', 'customerDic', 'address', 'contact', 'detail']],
      ['rates', ['supplier', 'supplierAddress', 'ico', 'dic', 'phone', 'email', 'bank']],
    ]) {
      for (const key of keys) {
        if (state[scope][key] !== null && state[scope][key] !== undefined) state[scope][key] = String(state[scope][key]);
      }
    }
    if (!['summary', 'detailed'].includes(state.job.offerFormat)) state.job.offerFormat = 'summary';
    state.job.includeAlternatives = state.job.includeAlternatives === true;
    if (typeof state.rates.offerTerms !== 'string') state.rates.offerTerms = DEFAULT_TERMS;
    if (typeof state.rates.logo !== 'string' || (state.rates.logo && !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=\r\n]+$/.test(state.rates.logo))) state.rates.logo = '';
    if (object(value.customerAres) && typeof value.customerAres.ico === 'string') {
      state.customerAres = { ico: value.customerAres.ico, fields: {} };
      for (const key of ['customer', 'customerAddress', 'customerDic']) {
        if (typeof value.customerAres.fields?.[key] === 'string') state.customerAres.fields[key] = value.customerAres.fields[key];
      }
    }
    return state;
  }

  const recordNames = ['settings', 'draft'];

  function serialize(state) {
    return {
      settings: JSON.stringify({ version: VERSION, rates: state.rates }),
      draft: JSON.stringify({ version: VERSION, job: state.job, customerAres: state.customerAres }),
    };
  }

  function load(storage, original, initialDate) {
    const baseline = {};
    const protectedRecords = new Set();
    function readRecord(name, field) {
      try {
        const raw = storage.getItem(KEYS[name]);
        baseline[name] = raw;
        if (raw === null) return {};
        const value = JSON.parse(raw);
        if (value?.version !== VERSION || !object(value[field])) throw new Error();
        return value;
      } catch {
        protectedRecords.add(name);
        return {};
      }
    }
    const settings = readRecord('settings', 'rates');
    const draft = readRecord('draft', 'job');
    let state = normalize({ rates: settings.rates ?? {}, job: draft.job ?? {}, customerAres: draft.customerAres }, original);
    let migrated = false;
    if (baseline.settings === null && baseline.draft === null) {
      try {
        const legacy = storage.getItem(KEYS.legacy);
        if (legacy !== null) {
          state = normalize(JSON.parse(legacy), original);
          migrated = true;
        }
      } catch {
        // Creating new records would hide the original on the next load.
        for (const name of recordNames) protectedRecords.add(name);
      }
    }
    // Date a fresh form before taking its local snapshot. Merely opening a
    // protected draft must not count as an edit that prevents an app update.
    if (!state.job.date && initialDate) state.job.date = initialDate;
    // Source bytes detect external writes. Normalized values detect local edits
    // without marking an older record dirty just because we filled a default.
    const saved = serialize(state);

    function recoveryWarning() {
      if (!protectedRecords.size) return '';
      const labels = { settings: 'nastavení', draft: 'rozpracovanou nabídku' };
      const parts = [...protectedRecords].map(name => labels[name]).join(' a ');
      return 'Nelze načíst ' + parts + '. Původní data jsou chráněna. Pro uchování změn stáhněte zálohu v Nastavení. Ukládání obnovíte načtením zálohy nebo obnovením výchozích hodnot.';
    }

    function save(current, { replace = false } = {}) {
      const written = [];
      const previous = {};
      let next;
      try {
        next = serialize(current);
        const dirty = recordNames.filter(name => next[name] !== saved[name]);
        for (const name of recordNames) previous[name] = storage.getItem(KEYS[name]);
        if (!replace && recordNames.some(name => baseline[name] !== undefined && previous[name] !== baseline[name])) {
          const message = dirty.length
            ? 'Údaje mezitím změnila jiná karta. Místní změny nejsou uložené. Stáhněte si je jako zálohu v Nastavení a pak načtěte uložené údaje.'
            : 'Údaje mezitím změnila jiná karta. Načtěte uložené údaje pro zobrazení aktuální nabídky a nastavení.';
          return { ok: !dirty.length, stale: true, warning: [message, recoveryWarning()].filter(Boolean).join(' ') };
        }
        const pending = recordNames.filter(name => replace ||
          (!protectedRecords.has(name) && (previous[name] === null || dirty.includes(name))));
        for (const name of pending) {
          if (previous[name] === next[name]) continue;
          storage.setItem(KEYS[name], next[name]);
          written.push(name);
        }
        for (const name of pending) {
          baseline[name] = next[name];
          saved[name] = next[name];
        }
        if (replace) protectedRecords.clear();
        return { ok: !dirty.some(name => protectedRecords.has(name)), warning: recoveryWarning() };
      } catch (error) {
        for (const name of written.reverse()) {
          try {
            if (storage.getItem(KEYS[name]) !== next[name]) continue;
            if (previous[name] === null) storage.removeItem(KEYS[name]);
            else storage.setItem(KEYS[name], previous[name]);
          } catch { /* Best effort when browser storage is unavailable. */ }
        }
        return { ok: false, error, warning: [recoveryWarning(), 'Změny se nepodařilo uložit v prohlížeči. Stáhněte zálohu v Nastavení, než stránku zavřete.'].filter(Boolean).join(' ') };
      }
    }

    const partial = (baseline.settings === null) !== (baseline.draft === null);
    const warning = recoveryWarning() || (partial ? 'Část uložených údajů chybí. Zkontrolujte nabídku a nastavení.' : '');
    return { state, migrated, warning, save };
  }

  function newOffer(state, original, date) {
    const next = defaults(original);
    next.rates = clone(state.rates);
    next.job.date = date;
    next.job.offerFormat = state.job.offerFormat;
    next.job.includeAlternatives = state.job.includeAlternatives;
    return next;
  }

  function exportBackup(state, date = new Date().toISOString()) {
    return JSON.stringify({ application: 'PURkalkulacka', version: VERSION, exportedAt: date, state }, null, 2);
  }

  function importBackup(text, original) {
    let value;
    try { value = JSON.parse(text); }
    catch { throw new Error('Soubor není platná záloha JSON.'); }
    if (value.application !== 'PURkalkulacka' || value.version !== VERSION) throw new Error('Soubor není podporovaná záloha PUR kalkulačky.');
    return normalize(value.state, original);
  }

  return { VERSION, KEYS, DEFAULT_TERMS, defaults, normalize, load, newOffer, exportBackup, importBackup };
});
