(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.PURRouting = factory(root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const KEY_STORAGE_KEY = 'pur-kalkulacka-mapy-key-v1';
  const ERROR_MESSAGES = {
    KEY_REQUIRED: 'V Nastavení zadejte API klíč Mapy.com.',
    INVALID_QUERY: 'Zadejte adresu zakázky a výchozí město, každé nejvýše 150 znaků.',
    INVALID_POSITION: 'Vybrané místo nemá platné souřadnice. Vyhledejte je znovu.',
    INVALID_RESPONSE: 'Mapy.com vrátily neplatné údaje. Zkuste vyhledání znovu.',
    INVALID_REQUEST: 'Mapy.com nemohly zpracovat zadání. Zkontrolujte adresu a vybraná místa.',
    AUTHORIZATION: 'Mapy.com odmítly přístup. Zkontrolujte API klíč, povolené služby a doménu.',
    RATE_LIMIT: 'Mapy.com dočasně omezily požadavky. Zkuste to za chvíli.',
    NO_ROUTE: 'Mapy.com mezi vybranými místy nenašly silniční trasu.',
    NETWORK: 'Mapy.com jsou nedostupné. Zkontrolujte připojení a zkuste to znovu.',
    TIMEOUT: 'Mapy.com neodpověděly včas. Zkuste to znovu.',
    ABORTED: 'Vyhledání trasy bylo zrušeno.',
    NO_ORIGIN: 'Výchozí město se nepodařilo najít. Upřesněte je v Nastavení.',
    NO_DESTINATION: 'Adresa zakázky se nenašla. Upřesněte ulici, číslo domu nebo obec.',
  };

  const queryText = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  const queryFingerprint = value => queryText(value).normalize('NFC').toLocaleLowerCase('cs');
  const validNumber = value => Number.isFinite(value) && value >= 0;
  const missingDistance = value => value === null || value === undefined || value === '' || Number.isNaN(value);
  const validPosition = value => value && Number.isFinite(value.lon) && Math.abs(value.lon) <= 180
    && Number.isFinite(value.lat) && Math.abs(value.lat) <= 90;
  const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);

  function emptyRoute() {
    return {
      originQuery: '', destinationQuery: '', originName: '', destinationName: '',
      startLon: null, startLat: null, endLon: null, endLat: null,
      lengthMeters: null, durationSeconds: null, calculatedAt: '', restricted: false,
    };
  }

  function routeIsValid(job, rates) {
    const route = job.route;
    return job.distanceSource === 'mapy' && route && typeof route === 'object'
      && queryFingerprint(route.originQuery) === queryFingerprint(rates.originAddress)
      && queryFingerprint(route.destinationQuery) === queryFingerprint(job.address)
      && Boolean(queryText(route.originQuery)) && Boolean(queryText(route.destinationQuery))
      && Boolean(queryText(route.originName)) && Boolean(queryText(route.destinationName))
      && validNumber(route.lengthMeters) && validNumber(route.durationSeconds)
      && job.distance === route.lengthMeters / 1000
      && validPosition({ lon: route.startLon, lat: route.startLat })
      && validPosition({ lon: route.endLon, lat: route.endLat })
      && typeof route.restricted === 'boolean'
      && typeof route.calculatedAt === 'string'
      && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(route.calculatedAt)
      && Number.isFinite(Date.parse(route.calculatedAt));
  }

  function createController(options) {
    const { document, getState, api, onChange, onOpenSettings } = options;
    let storage;
    let storageReadable = false;
    let apiKey = '';
    let possiblyStoredKey = false;
    let keyStatus = '';
    let generation = 0;
    let active = null;
    let feedback = null;
    const listeners = [];
    const element = id => document.getElementById(id);

    // Keep credentials outside the serializable application state and outside HTML.
    try {
      storage = options.storage === undefined ? root.localStorage : options.storage;
      if (typeof storage?.getItem !== 'function') throw new Error('unavailable');
      const saved = storage.getItem(KEY_STORAGE_KEY);
      storageReadable = true;
      possiblyStoredKey = Boolean(saved);
      if (typeof saved === 'string' && saved.trim() && !/[\r\n]/.test(saved)) apiKey = saved.trim();
      else if (saved) keyStatus = 'Uložený klíč nelze použít. Vložte nový API klíč.';
    } catch {
      keyStatus = 'Úložiště prohlížeče není dostupné. Vložený klíč bude platit jen do obnovení této stránky.';
    }

    function snapshot() {
      const { job, rates } = getState();
      return { job, originQuery: queryText(rates.originAddress), destinationQuery: queryText(job.address), key: apiKey, id: generation };
    }

    function matches(task) {
      const current = snapshot();
      return task && current.id === task.id && current.job === task.job && current.key === task.key
        && current.originQuery === task.originQuery && current.destinationQuery === task.destinationQuery;
    }

    function isCurrent(task) {
      return active === task && matches(task) && !task.controller.signal.aborted
        && task.job.distanceSource === 'mapy' && missingDistance(task.job.distance);
    }

    function clearCandidates() {
      const container = element('routeCandidates');
      if (container) { container.innerHTML = ''; container.hidden = true; }
    }

    function cancel() {
      generation += 1;
      const previous = active;
      active = null;
      feedback = null;
      previous?.controller.abort();
      clearCandidates();
    }

    function clearDistance(job) {
      job.distance = null;
      job.route = emptyRoute();
      job.distanceSource = apiKey ? 'mapy' : 'manual';
      const input = element('job_distance');
      if (input) input.value = '';
    }

    function setFeedback(text, state = 'error') {
      feedback = { ...snapshot(), text, state };
    }

    function changed() {
      if (typeof onChange === 'function') onChange();
      render();
    }

    function displayName(candidate) {
      return candidate.location ? `${candidate.name}, ${candidate.location}` : candidate.name;
    }

    function validateCandidates(value, municipalitiesOnly) {
      if (!Array.isArray(value) || value.length > 15 || value.some(candidate => !candidate
        || !queryText(candidate.name) || typeof candidate.location !== 'string'
        || typeof candidate.label !== 'string' || !validPosition(candidate.position)
        || (municipalitiesOnly && candidate.type !== 'regional.municipality'))) {
        throw { code: 'INVALID_RESPONSE' };
      }
      return value;
    }

    function showCandidates(task) {
      const container = element('routeCandidates');
      if (!container) return;
      const select = (id, label, candidates, selected) => `<label for="${id}">${label}</label>
        <select id="${id}" aria-label="${label}">
          <option value=""${selected ? '' : ' selected'}>Vyberte místo…</option>
          ${candidates.map((candidate, index) => `<option value="${index}"${candidate === selected ? ' selected' : ''}>${escapeHtml(displayName(candidate))}${candidate.label ? ` (${escapeHtml(candidate.label)})` : ''}</option>`).join('')}
        </select>`;
      container.innerHTML = `<div class="routeCandidateField">${select('mapyOriginCandidate', 'Výchozí město', task.origins, task.origin)}</div>
        <div class="routeCandidateField">${select('mapyDestinationCandidate', 'Místo zakázky', task.destinations, task.destination)}</div>
        <button id="confirmRouteCandidates" type="button" class="btn primary">Potvrdit místa a spočítat km</button>`;
      container.hidden = false;
    }

    function fail(task, error) {
      if (!isCurrent(task)) return null;
      active = null;
      task.controller.abort();
      clearCandidates();
      // Only fixed messages may reach the UI; errors may contain URLs or credentials.
      const code = error?.name === 'AbortError' ? 'ABORTED' : error?.code;
      const message = Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, code) ? ERROR_MESSAGES[code] : ERROR_MESSAGES.NETWORK;
      const previous = task.previousResult;
      if (previous && routeIsValid({
        address: task.job.address, distance: previous.distance, distanceSource: 'mapy', route: previous.route,
      }, getState().rates)) {
        task.job.distance = previous.distance;
        task.job.distanceSource = 'mapy';
        task.job.route = previous.route;
        const input = element('job_distance');
        if (input) input.value = String(previous.distance);
        const distanceText = previous.distance.toLocaleString('cs-CZ', { maximumFractionDigits: 3 });
        let warning = `Načtení se nezdařilo; ponechána poslední uložená vzdálenost ${distanceText} km (${previous.route.originName} → ${previous.route.destinationName}). ${message}`;
        if (previous.route.restricted) warning += ' Trasa zahrnuje místo s omezeným přístupem. Ověřte příjezd na stavbu.';
        setFeedback(warning, 'warning');
        changed();
      } else {
        setFeedback(message);
        render();
      }
      return null;
    }

    async function routeSelected(task, origin, destination) {
      if (!isCurrent(task)) return null;
      task.phase = 'routing';
      clearCandidates();
      render();
      try {
        const result = await api.route(origin.position, destination.position, {
          apiKey: task.key, signal: task.controller.signal,
        });
        if (!isCurrent(task)) return null;
        if (!result || !validNumber(result.lengthMeters) || !validNumber(result.durationSeconds)
          || result.distanceKm !== result.lengthMeters / 1000 || typeof result.restricted !== 'boolean') {
          throw { code: 'INVALID_RESPONSE' };
        }
        task.job.distance = result.distanceKm;
        task.job.distanceSource = 'mapy';
        task.job.route = {
          originQuery: task.originQuery, destinationQuery: task.destinationQuery,
          originName: displayName(origin), destinationName: displayName(destination),
          startLon: origin.position.lon, startLat: origin.position.lat,
          endLon: destination.position.lon, endLat: destination.position.lat,
          lengthMeters: result.lengthMeters, durationSeconds: result.durationSeconds,
          calculatedAt: new Date().toISOString(), restricted: result.restricted,
        };
        active = null;
        feedback = null;
        const input = element('job_distance');
        if (input) input.value = String(result.distanceKm);
        changed();
        return result;
      } catch (error) { return fail(task, error); }
    }

    async function lookup(task) {
      try {
        const [origins, destinations] = await Promise.all([
          api.geocode(task.originQuery, { apiKey: task.key, signal: task.controller.signal, municipalitiesOnly: true }),
          api.geocode(task.destinationQuery, { apiKey: task.key, signal: task.controller.signal }),
        ]);
        if (!isCurrent(task)) return null;
        task.origins = validateCandidates(origins, true);
        task.destinations = validateCandidates(destinations, false);
        if (!task.origins.length) throw { code: 'NO_ORIGIN' };
        if (!task.destinations.length) throw { code: 'NO_DESTINATION' };
        const exact = api.findExactMunicipality(task.origins, task.originQuery);
        task.origin = task.origins.includes(exact) ? exact : null;
        task.destination = task.destinations.length === 1 ? task.destinations[0] : null;
        if (task.origin && task.destination) return await routeSelected(task, task.origin, task.destination);
        task.phase = 'choice';
        showCandidates(task);
        render();
        return null;
      } catch (error) { return fail(task, error); }
    }

    function requestRoute() {
      if (active && isCurrent(active)) return active.promise || Promise.resolve(null);
      cancel();
      if (!apiKey) {
        setFeedback(ERROR_MESSAGES.KEY_REQUIRED);
        render();
        if (typeof onOpenSettings === 'function') onOpenSettings();
        const settings = element('mapySettings');
        if (settings) settings.open = true;
        element('mapyApiKey')?.focus();
        return Promise.resolve(null);
      }
      const task = { ...snapshot(), controller: new AbortController(), phase: 'geocoding', promise: null };
      if (!task.originQuery || !task.destinationQuery || task.originQuery.length > 150 || task.destinationQuery.length > 150) {
        setFeedback(ERROR_MESSAGES.INVALID_QUERY);
        render();
        return Promise.resolve(null);
      }
      // A failed refresh of the same route must not erase a verified saved distance.
      // Restoration still passes isCurrent(), so later user edits always take priority.
      task.previousResult = routeIsValid(task.job, getState().rates)
        ? { distance: task.job.distance, route: { ...task.job.route } } : null;
      active = task;
      clearDistance(task.job);
      changed();
      if (!isCurrent(task)) return Promise.resolve(null);
      task.promise = lookup(task);
      return task.promise;
    }

    function confirmCandidates() {
      const task = active;
      if (!task || !isCurrent(task) || task.phase !== 'choice') return Promise.resolve(null);
      const selected = (id, candidates) => {
        const value = element(id)?.value;
        return /^(0|[1-9]\d*)$/.test(value || '') ? candidates[Number(value)] : null;
      };
      const origin = selected('mapyOriginCandidate', task.origins);
      const destination = selected('mapyDestinationCandidate', task.destinations);
      if (!origin || !destination) {
        setFeedback('Vyberte výchozí město i místo zakázky.');
        render();
        return Promise.resolve(null);
      }
      feedback = null;
      task.promise = routeSelected(task, origin, destination);
      return task.promise;
    }

    function saveKey() {
      const input = element('mapyApiKey');
      const value = typeof input?.value === 'string' ? input.value.trim() : '';
      if (input) input.value = '';
      if (!value || /[\r\n]/.test(value)) {
        keyStatus = 'Nejprve vložte platný API klíč Mapy.com.';
        render();
        return;
      }
      cancel();
      apiKey = value;
      try {
        if (!storageReadable || typeof storage?.setItem !== 'function') throw new Error('unavailable');
        storage.setItem(KEY_STORAGE_KEY, apiKey);
        possiblyStoredKey = true;
        keyStatus = 'API klíč je uložen v tomto prohlížeči.';
      } catch {
        keyStatus = 'Klíč se nepodařilo uložit. Použije se jen do obnovení této stránky.';
      }
      render();
    }

    function removeKey() {
      cancel();
      apiKey = '';
      const input = element('mapyApiKey');
      if (input) input.value = '';
      try {
        if (!storageReadable || typeof storage?.removeItem !== 'function') throw new Error('unavailable');
        storage.removeItem(KEY_STORAGE_KEY);
        possiblyStoredKey = false;
        keyStatus = 'API klíč byl odstraněn.';
      } catch {
        keyStatus = possiblyStoredKey
          ? 'Klíč je odstraněn z otevřené stránky. Z úložiště se jej nepodařilo smazat; po obnovení stránky se může vrátit.'
          : 'Klíč je odstraněn z otevřené stránky. Úložiště prohlížeče není dostupné.';
      }
      render();
    }

    function handleInput(scope, key) {
      const { job } = getState();
      if (scope === 'job' && key === 'address') {
        cancel();
        clearDistance(job);
      } else if (scope === 'rates' && key === 'originAddress') {
        const wasMapy = job.distanceSource === 'mapy' || Boolean(active);
        cancel();
        if (wasMapy) clearDistance(job);
      } else if (scope === 'job' && key === 'distance') {
        cancel();
        job.distanceSource = 'manual';
        job.route = emptyRoute();
      }
    }

    function render() {
      if (active && !isCurrent(active)) cancel();
      if (feedback && !matches(feedback)) feedback = null;
      const { job, rates } = getState();
      const origin = element('routeOriginName');
      if (origin) origin.textContent = queryText(rates.originAddress) || 'Doplňte výchozí město v Nastavení';
      const keyInput = element('mapyApiKey');
      if (keyInput) {
        keyInput.type = 'password';
        keyInput.setAttribute('autocomplete', 'off');
        keyInput.setAttribute('spellcheck', 'false');
      }
      const keyInfo = element('mapyKeyStatus');
      if (keyInfo) keyInfo.textContent = keyStatus || (apiKey
        ? 'API klíč je uložen v tomto prohlížeči.' : 'API klíč zatím není vložen.');
      const removeButton = element('removeMapyKey');
      if (removeButton) {
        removeButton.disabled = !apiKey && !possiblyStoredKey;
        removeButton.hidden = !apiKey && !possiblyStoredKey;
      }
      const button = element('calculateRoute');
      if (button) button.disabled = Boolean(active);

      let text;
      let state;
      if (feedback) ({ text, state } = feedback);
      else if (active) {
        state = active.phase === 'choice' ? 'choice' : 'pending';
        text = active.phase === 'geocoding' ? 'Mapy.com: hledám výchozí město a adresu zakázky…'
          : active.phase === 'routing' ? 'Mapy.com: počítám silniční vzdálenost…'
            : 'Mapy.com našly více možností nebo jiné výchozí město. Potvrďte správná místa.';
      } else if (routeIsValid(job, rates)) {
        const route = job.route;
        const minutes = Math.ceil(route.durationSeconds / 60);
        const duration = minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
        text = `Mapy.com: ${route.originName} → ${route.destinationName}; ${job.distance.toLocaleString('cs-CZ', { maximumFractionDigits: 3 })} km jedním směrem, přibližně ${duration} jízdy.`;
        if (route.restricted) text += ' Pozor: trasa zahrnuje místo s omezeným přístupem. Ověřte příjezd na stavbu.';
        state = route.restricted ? 'warning' : 'ready';
      } else if (job.distanceSource === 'manual' && !missingDistance(job.distance)) {
        text = apiKey ? 'Vzdálenost zadaná ručně. Z Mapy.com ji můžete načíst znovu.'
          : 'Vzdálenost zadaná ručně. Pro Mapy.com vložte klíč v Nastavení.';
        state = 'manual';
      } else {
        text = apiKey ? 'Vzdálenost zatím není určena. Vyplňte adresu zakázky a načtěte km z Mapy.com.'
          : 'Vzdálenost zatím není určena. Zadejte km ručně nebo vložte klíč Mapy.com v Nastavení.';
        state = 'idle';
      }
      const status = element('routeStatus');
      if (status) {
        status.textContent = text;
        status.dataset.state = state;
        status.dataset.source = job.distanceSource === 'mapy' ? 'mapy' : 'manual';
        status.setAttribute('aria-busy', active && active.phase !== 'choice' ? 'true' : 'false');
      }
      const distance = element('job_distance');
      if (distance) distance.dataset.source = job.distanceSource === 'mapy' ? 'mapy' : 'manual';
    }

    function listen(id, type, listener) {
      const target = element(id);
      if (!target) return;
      target.addEventListener(type, listener);
      listeners.push(() => target.removeEventListener(type, listener));
    }

    function attach() {
      cancel();
      for (const remove of listeners.splice(0)) remove();
      const { job, rates } = getState();
      if (job.distanceSource === 'mapy' && !routeIsValid(job, rates)) clearDistance(job);
      if (job.distanceSource !== 'mapy') job.route = emptyRoute();
      const distance = element('job_distance');
      if (distance) distance.value = missingDistance(job.distance) ? '' : String(job.distance);
      const keyInput = element('mapyApiKey');
      if (keyInput) keyInput.value = '';
      listen('calculateRoute', 'click', event => { event.preventDefault(); void requestRoute(); });
      listen('job_address', 'blur', () => {
        const current = getState();
        if (apiKey && queryText(current.job.address) && missingDistance(current.job.distance)) void requestRoute();
      });
      listen('saveMapyKey', 'click', event => { event.preventDefault(); saveKey(); });
      listen('removeMapyKey', 'click', event => { event.preventDefault(); removeKey(); });
      listen('mapyApiKey', 'keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); saveKey(); }
      });
      listen('routeCandidates', 'click', event => {
        if (event.target.closest?.('#confirmRouteCandidates')) { event.preventDefault(); void confirmCandidates(); }
      });
      listen('routeCandidates', 'change', () => {
        if (active?.phase === 'choice') { feedback = null; render(); }
      });
      render();
    }

    return { attach, handleInput, render, requestRoute };
  }

  return { createController, KEY_STORAGE_KEY };
});
