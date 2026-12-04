(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./calculator.js'));
  } else {
    root.PUROffers = factory(root.PURCalculator);
  }
})(globalThis, function (calculator) {
  'use strict';
  const { toCents } = calculator;

  const number = new Intl.NumberFormat('cs-CZ', { maximumSignificantDigits: 21 });
  const currency = new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK' });
  const resistance = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });
  const dateFormat = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'UTC' });
  const unavailable = '—';
  const invalidLogo = 'Firemní logo je poškozené nebo není ve formátu PNG či JPEG. Nabídka je bez loga.';
  const formText = value => typeof value === 'string' ? value.trim() : '';
  const finite = value => Number.isFinite(value) ? value : null;
  const quantity = (value, unit) => value === null ? unavailable : number.format(value) + '\u00a0' + unit;
  const money = value => value === null ? unavailable : currency.format(value);
  const formatResistance = value => value === null ? unavailable : resistance.format(value);
  const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
  const htmlText = value => escapeHtml(value).replace(/\r\n?|\n/g, '<br>');

  const headings = {
    scope: 'Rozsah dodávky',
    items: ['Položka', 'Množství', 'Jednotková cena', 'Celkem bez DPH'],
    notes: 'Upřesnění',
    alternatives: 'Porovnání tlouštěk izolace',
    alternativeColumns: ['Varianta', 'Tloušťka', 'R izolace (m²·K/W)', 'Cena bez DPH', 'Cena s DPH', 'Rozdíl bez DPH'],
    terms: 'Obchodní a platební podmínky',
  };

  function freezeSnapshot(value) {
    if (value !== null && typeof value === 'object') {
      for (const child of Object.values(value)) freezeSnapshot(child);
      Object.freeze(value);
    }
    return value;
  }

  const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
    for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    return value;
  });

  function pngChecksum(bytes, start, end) {
    let crc = 0xffffffff;
    for (let index = start; index < end; index += 1) crc = crcTable[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function validPng(bytes, view) {
    // A PNG has a complete IHDR, at least one nonempty IDAT, and IEND after all chunk checksums.
    const bitDepths = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
    let hasImageData = false;
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const length = view.getUint32(offset);
      const data = offset + 8;
      const end = data + length;
      if (end + 4 > bytes.length || pngChecksum(bytes, offset + 4, end) !== view.getUint32(end)) return false;
      const type = String.fromCharCode(...bytes.subarray(offset + 4, data));
      if (offset === 8) {
        if (type !== 'IHDR' || length !== 13 || !view.getUint32(data) || !view.getUint32(data + 4)) return false;
        if (!bitDepths[bytes[data + 9]]?.includes(bytes[data + 8]) ||
            bytes[data + 10] !== 0 || bytes[data + 11] !== 0 || bytes[data + 12] > 1) return false;
      } else if (type === 'IHDR') {
        return false;
      } else if (type === 'IDAT' && length > 0) {
        hasImageData = true;
      } else if (type === 'IEND') {
        return hasImageData && length === 0 && end + 4 === bytes.length;
      }
      offset = end + 4;
    }
    return false;
  }

  function validJpeg(bytes, view) {
    // Check the segment lengths before the first scan, dimensions and the final EOI marker.
    const end = bytes.length - 2;
    if (end < 2 || view.getUint16(end) !== 0xffd9) return false;
    let hasFrame = false;
    for (let offset = 2; offset + 3 < end;) {
      if (bytes[offset++] !== 0xff) return false;
      while (bytes[offset] === 0xff) offset += 1;
      if (offset + 3 > end) return false;
      const marker = bytes[offset++];
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > end) return false;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        if (length < 11 || length !== 8 + 3 * bytes[offset + 7] ||
            !view.getUint16(offset + 3) || !view.getUint16(offset + 5)) return false;
        hasFrame = true;
      }
      if (marker === 0xda) {
        return hasFrame && length >= 8 && length === 6 + 2 * bytes[offset + 2] && offset + length < end;
      }
      offset += length;
    }
    return false;
  }

  function logoDataUrl(value) {
    if (typeof value !== 'string') return '';
    const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(value);
    if (!match) return '';
    const [, type, encoded] = match;
    const payload = encoded.replace(/[\r\n]/g, '');
    const signature = type === 'png' ? 'iVBORw0KGgo' : '/9j/';
    if (!payload.startsWith(signature) || payload.length % 4 !== 0 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) return '';
    const bytes = Uint8Array.from(atob(payload), character => character.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const valid = type === 'png' ? validPng(bytes, view) : validJpeg(bytes, view);
    return valid ? 'data:image/' + type + ';base64,' + payload : '';
  }

  function offerDates(value, days) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return { issued: '', validThrough: '' };
    }
    const date = new Date(value + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      return { issued: '', validThrough: '' };
    }
    const issued = dateFormat.format(date);
    if (!Number.isInteger(days) || days < 0) return { issued, validThrough: '' };
    date.setUTCDate(date.getUTCDate() + days);
    return { issued, validThrough: Number.isFinite(date.getTime()) ? dateFormat.format(date) : '' };
  }

  function allocateCents(cents, groups) {
    // Use a shared decimal scale so equal remainders stay equal and ties follow row order.
    const decimals = groups.map(({ weight }) => {
      const [coefficient, exponent = '0'] = String(weight).split('e');
      const [whole, fraction = ''] = coefficient.split('.');
      return { digits: BigInt(whole + fraction), scale: Number(exponent) - fraction.length };
    });
    const scale = Math.min(...decimals.map(value => value.scale));
    const weights = decimals.map(value => value.digits * 10n ** BigInt(value.scale - scale));
    const total = weights.reduce((sum, weight) => sum + weight, 0n);
    const shares = weights.map((weight, index) => {
      const numerator = BigInt(cents) * weight;
      return { index, cents: numerator / total, remainder: numerator % total };
    });
    const remaining = Number(BigInt(cents) - shares.reduce((sum, share) => sum + share.cents, 0n));
    const ordered = [...shares].sort((left, right) => {
      if (left.remainder === right.remainder) return left.index - right.index;
      return left.remainder > right.remainder ? -1 : 1;
    });
    for (const share of ordered.slice(0, remaining)) share.cents += 1n;
    return shares.map(share => Number(share.cents) / 100);
  }

  function offerItems(job, calculation, scope) {
    const baseItem = {
      label: 'Dodávka a aplikace PUR izolace včetně sjednané přípravy a dopravy',
      description: '',
      quantity: scope.area,
      unit: 'm²',
      unitPrice: finite(calculation.baseUnitPrice),
      amount: finite(calculation.basePrice),
    };
    const items = [baseItem];
    if (job.offerFormat === 'detailed' && baseItem.amount !== null) {
      const costs = new Map(calculation.costItems);
      const nights = finite(Object.prototype.hasOwnProperty.call(calculation, 'nights')
        ? calculation.nights : job.nights);
      const groups = [
        {
          label: 'Izolace a aplikace',
          description: [quantity(scope.area, 'm²'), layerText(scope.layers)].filter(Boolean).join(' · '),
          weight: costs.get('Suroviny') + costs.get('Posádka') + costs.get('Stroj a OOPP'),
        },
        {
          label: 'Příprava a dokončení',
          description: preparationDescription(scope, calculation),
          weight: costs.get('Fólie, páska, pytle'),
        },
        {
          label: 'Doprava',
          description: quantity(finite(calculation.km), 'km celkem'),
          weight: costs.get('Doprava'),
        },
        {
          label: 'Zázemí',
          description: nights > 0 ? 'Ubytování · ' + overnightStay(nights) : 'Zázemí při realizaci',
          weight: costs.get('Stravné a ubytování'),
        },
        {
          label: 'Ostatní sjednané práce',
          description: '',
          weight: job.other,
        },
      ].filter(group => Number.isFinite(group.weight) && group.weight > 0);
      if (groups.length) {
        const amounts = allocateCents(toCents(baseItem.amount), groups);
        items.splice(0, 1, ...groups.map(({ label, description }, index) => ({
          label, description, quantity: 1, unit: 'soubor', unitPrice: amounts[index], amount: amounts[index],
        })));
      }
    }
    if (job.surcharge === 'Ano') {
      const surcharge = finite(calculation.surcharge);
      items.push({
        label: 'Příplatek za nepřipravenost',
        description: '',
        quantity: 1,
        unit: 'soubor',
        unitPrice: surcharge,
        amount: surcharge,
      });
    }
    return items;
  }

  function overnightStay(nights) {
    if (nights === 1) return quantity(nights, 'noc');
    return quantity(nights, nights < 5 ? 'noci' : 'nocí');
  }

  function preparationDescription(scope, calculation) {
    const scopeDescription = [quantity(scope.area, 'm²'), scope.cover, scope.finish].filter(Boolean).join(' · ');
    const materials = [
      'Fólie: ' + quantity(finite(calculation.foil), 'm²'),
      'Páska: ' + quantity(finite(calculation.tape), 'bm'),
      'Pytle: ' + quantity(finite(calculation.bags), 'ks'),
    ];
    return scopeDescription + '\n' + materials.join(' · ');
  }

  function alternativeReason(variant) {
    const errors = variant.calculation?.errors ?? [];
    if (Number.isFinite(variant.thickness) && variant.thickness <= 0) return 'Tloušťka musí být kladná.';
    if (errors.includes('Neplatná tloušťka první vrstvy.')) return 'První vrstva musí být tenčí než celá izolace.';
    if (errors.includes('Zadejte ruční denní výkon v pokročilých volbách.')) {
      return 'Tloušťka je mimo rozsah pro zvolený způsob aplikace.';
    }
    if (errors.includes('Neplatná varianta tloušťky.')) return 'Varianta tloušťky není platně nastavená.';
    return 'Pro tuto skladbu není cena k dispozici.';
  }

  function createOffer(job, rates, calculation, variants = []) {
    const logo = logoDataUrl(rates.logo);
    const scope = {
      construction: formText(job.construction),
      detail: formText(job.detail),
      layers: (calculation.layers ?? []).map(layer => ({ name: formText(layer.name), mm: finite(layer.mm) })),
      method: formText(job.method),
      area: finite(job.area),
      cover: formText(job.cover),
      finish: formText(job.finish),
    };
    const alternatives = job.includeAlternatives === true ? variants.map(variant => ({
      label: formText(variant.label),
      thickness: finite(variant.thickness),
      selected: variant.selected === true,
      available: variant.available === true,
      resistance: variant.available ? finite(variant.calculation.R) : null,
      price: variant.available ? finite(variant.calculation.price) : null,
      total: variant.available ? finite(variant.calculation.total) : null,
      difference: variant.available ? finite(variant.difference) : null,
      reason: variant.available ? '' : alternativeReason(variant),
    })) : [];
    return freezeSnapshot({
      title: 'Cenová nabídka',
      subtitle: 'Stříkaná tepelná izolace PUR',
      number: formText(job.number),
      ...offerDates(job.date, rates.valid),
      logo,
      logoWarning: rates.logo && !logo ? invalidLogo : '',
      supplier: {
        name: formText(rates.supplier),
        address: formText(rates.supplierAddress),
        ico: formText(rates.ico),
        dic: formText(rates.dic),
        contact: [formText(rates.phone), formText(rates.email)].filter(Boolean).join('\n'),
      },
      customer: {
        name: formText(job.customer),
        address: formText(job.customerAddress),
        ico: formText(job.customerIco),
        dic: formText(job.customerDic),
        contact: formText(job.contact),
        worksite: formText(job.address),
      },
      scope,
      items: offerItems(job, calculation, scope),
      totals: {
        price: finite(calculation.price),
        vatMode: formText(job.vat),
        vatRate: finite(calculation.vatRate),
        vat: finite(calculation.vat),
        total: finite(calculation.total),
      },
      alternatives,
      terms: typeof rates.offerTerms === 'string' ? rates.offerTerms : '',
      bank: formText(rates.bank),
    });
  }

  function layerText(layers) {
    return layers.map(layer => layer.name + ' · ' + quantity(layer.mm, 'mm')).join(' + ');
  }

  const field = (label, value, emphasis = false) => ({ label, value, emphasis });

  function partyLines(party) {
    const ids = [party.ico && 'IČO: ' + party.ico, party.dic && 'DIČ: ' + party.dic];
    return [
      field('', party.name, true),
      field('', party.address),
      field('', ids.filter(Boolean).join(' · ')),
      field('', party.contact),
      field('Místo realizace', party.worksite),
    ].filter(line => line.value);
  }

  function scopeLines(scope) {
    return [
      field('Konstrukce', [scope.construction, scope.detail].filter(Boolean).join(' – ')),
      field('Izolace', layerText(scope.layers)),
      field('Způsob aplikace', scope.method),
      field('Plocha', quantity(scope.area, 'm²')),
      field('Termín realizace', 'Dle dohody.'),
    ].filter(line => line.value);
  }

  function noteLines(scope) {
    return [
      field('Příprava', scope.cover),
      field('Dokončení', scope.finish),
      field('', 'Uvedená tloušťka platí po případném ořezu.'),
    ].filter(line => line.value);
  }

  function totalRows(totals) {
    let tax = 'Režim DPH není vybrán.';
    if (totals.vatRate > 0) tax = 'DPH ' + totals.vatMode;
    if (totals.vatMode === 'Neplátce') tax = 'Dodavatel není plátcem DPH.';
    if (totals.vatMode === 'Přenesení daňové povinnosti') tax = 'Daň odvede zákazník – přenesení daňové povinnosti.';
    return [
      ['Cena bez DPH', money(totals.price)],
      [tax, totals.vatRate > 0 ? money(totals.vat) : ''],
      ['Celkem k úhradě', money(totals.total)],
    ];
  }

  function itemValues(item) {
    return [quantity(item.quantity, item.unit), money(item.unitPrice), money(item.amount)];
  }

  function alternativeValues(variant) {
    return [
      quantity(variant.thickness, 'mm'),
      formatResistance(variant.resistance),
      money(variant.price),
      money(variant.total),
      variant.difference > 0 ? '+' + money(variant.difference) : money(variant.difference),
    ];
  }

  function alternativeLabel(variant) {
    return variant.selected ? variant.label + ' · Hlavní nabídka' : variant.label;
  }

  function metadata(model) {
    return [
      'Číslo: ' + (model.number || unavailable),
      'Vystaveno: ' + (model.issued || unavailable),
      'Platnost do: ' + (model.validThrough || unavailable),
    ].join('  |  ');
  }

  function htmlLines(lines) {
    return lines.map(({ label, value, emphasis }) => {
      const text = htmlText(value);
      return '<p>' + (label ? '<b>' + escapeHtml(label) + ':</b> ' : '') +
        (emphasis ? '<b>' + text + '</b>' : text) + '</p>';
    }).join('');
  }

  const htmlHead = labels => '<thead><tr>' + labels.map(label => '<th scope="col">' +
    escapeHtml(label) + '</th>').join('') + '</tr></thead>';
  const htmlCells = cells => cells.map(value => '<td>' + htmlText(value) + '</td>').join('');
  const htmlDescription = description => description ? '<small class="item-description">' +
    htmlText(description) + '</small>' : '';

  function renderOffer(model) {
    const notes = htmlLines(noteLines(model.scope));
    const customer = htmlLines(partyLines(model.customer));
    const items = model.items.map(item => '<tr><td>' + htmlText(item.label) +
      htmlDescription(item.description) + '</td>' + htmlCells(itemValues(item)) + '</tr>').join('');
    const totals = totalRows(model.totals).map(([label, value], index) =>
      '<div' + (index === 2 ? ' class="grand"' : '') + '><span>' + htmlText(label) +
        '</span><strong>' + htmlText(value) + '</strong></div>').join('');
    const alternativeRows = model.alternatives.map(variant =>
      '<tr' + (variant.selected ? ' class="alternative-selected"' : '') + '><td>' +
      htmlText(alternativeLabel(variant)) + htmlDescription(variant.reason) + '</td>' +
      htmlCells(alternativeValues(variant)) + '</tr>').join('');

    return `
      <div class="printhead">
        ${model.logo ? '<img class="offer-logo" src="' + escapeHtml(model.logo) + '" alt="Logo dodavatele">' : ''}
        <h1>${htmlText(model.title)}</h1><div>${htmlText(model.subtitle)}</div><div class="meta">${htmlText(metadata(model))}</div>
      </div>
      <div class="printcols">
        <section><strong>Dodavatel</strong>${htmlLines(partyLines(model.supplier))}</section>
        ${customer ? '<section><strong>Zákazník</strong>' + customer + '</section>' : ''}
      </div>
      <section><h2>${headings.scope}</h2>${htmlLines(scopeLines(model.scope))}</section>
      <table>${htmlHead(headings.items)}<tbody>${items}</tbody></table>
      <div class="printtotal">${totals}</div>
      ${alternativeRows ? '<section class="alternatives"><h2>' + headings.alternatives + '</h2><table>' +
        htmlHead(headings.alternativeColumns) + '<tbody>' + alternativeRows + '</tbody></table></section>' : ''}
      <section><h2>${headings.notes}</h2>${notes}</section>
      ${model.terms.trim() ? '<h2>' + headings.terms + '</h2><p class="offer-terms">' + escapeHtml(model.terms) + '</p>' : ''}
      ${model.bank ? '<p class="end">Bankovní spojení: ' + htmlText(model.bank) + '</p>' : ''}`;
  }

  const color = { ink: '#1c3037', muted: '#516970', accent: '#17666b', line: '#d1dadd', tint: '#edf3f3' };

  function pdfLines(lines) {
    return lines.map(({ label, value, emphasis }) => ({
      text: label ? [{ text: label + ': ', bold: true }, value] : value,
      bold: emphasis,
      margin: [0, 0, 0, 4],
    }));
  }

  function pdfSection(title, lines) {
    return { margin: [0, 13, 0, 0], stack: [{ text: title, style: 'sectionTitle' }, ...lines] };
  }

  function pdfTable(labels, rows, widths) {
    const header = labels.map((text, index) => ({ text, bold: true, alignment: index > 0 ? 'right' : 'left' }));
    return {
      margin: [0, 7, 0, 0],
      table: { headerRows: 1, dontBreakRows: true, widths, body: [header, ...rows] },
      layout: {
        hLineWidth: index => index === 0 ? 0 : 0.6,
        hLineColor: () => color.line,
        vLineWidth: () => 0,
        fillColor: index => index === 0 ? color.tint : null,
        paddingLeft: () => 5,
        paddingRight: () => 5,
        paddingTop: () => 6,
        paddingBottom: () => 6,
      },
    };
  }

  function pdfRow(label, description, values, selected = false) {
    const stack = [{ text: label }];
    if (description) stack.push({ text: description, style: 'description' });
    const emphasis = selected ? { bold: true, fillColor: '#edf5f2' } : {};
    return [{ stack, ...emphasis }, ...values.map(text => ({ text, alignment: 'right', ...emphasis }))];
  }

  function pdfTotals(totals) {
    const rows = totalRows(totals).map(([label, value], index) => {
      const style = index === 2 ? 'grand' : undefined;
      return [{ text: label, style }, { text: value, style, bold: true, alignment: 'right' }];
    });
    return {
      margin: [150, 9, 0, 0],
      table: { dontBreakRows: true, widths: ['*', 'auto'], body: rows },
      layout: {
        hLineWidth: index => index === 2 ? 1.5 : index === 1 ? 0.6 : 0,
        hLineColor: index => index === 2 ? color.accent : color.line,
        vLineWidth: () => 0,
        paddingLeft: () => 0,
        paddingRight: () => 0,
        paddingTop: () => 6,
        paddingBottom: () => 6,
      },
    };
  }

  function buildPdfDefinition(model) {
    const header = { width: '*', stack: [
      { text: model.title, style: 'title' },
      { text: model.subtitle, fontSize: 11 },
      { text: metadata(model), style: 'meta' },
    ] };
    const customer = partyLines(model.customer);
    const parties = [{ width: '*', stack: pdfLines([field('', 'Dodavatel', true), ...partyLines(model.supplier)]) }];
    if (customer.length) parties.push({ width: '*', stack: pdfLines([field('', 'Zákazník', true), ...customer]) });
    const content = [
      model.logo ? { columns: [header, { image: model.logo, fit: [90, 46], width: 'auto', alignment: 'right' }], columnGap: 18 } : header,
      {
        canvas: [{ type: 'line', x1: 0, y1: 0, x2: 507, y2: 0, lineWidth: 2, lineColor: color.accent }],
        margin: [0, 10, 0, 13],
      },
      { columns: parties, columnGap: 22 },
      pdfSection(headings.scope, pdfLines(scopeLines(model.scope))),
      pdfTable(headings.items, model.items.map(item => pdfRow(item.label, item.description, itemValues(item))),
        ['*', 'auto', 'auto', 'auto']),
      pdfTotals(model.totals),
    ];
    if (model.alternatives.length) {
      const rows = model.alternatives.map(variant => pdfRow(alternativeLabel(variant), variant.reason,
        alternativeValues(variant), variant.selected));
      const labels = [...headings.alternativeColumns];
      labels[2] = labels[2].replace(' (', '\n(');
      const table = pdfTable(labels, rows, ['*', 46, 65, 71, 71, 70]);
      table.fontSize = 9;
      content.push({ ...pdfSection(headings.alternatives, [table]), unbreakable: true });
    }
    content.push(pdfSection(headings.notes, pdfLines(noteLines(model.scope))));
    if (model.terms.trim()) content.push(pdfSection(headings.terms, [{ text: model.terms }]));
    if (model.bank) content.push({ text: 'Bankovní spojení: ' + model.bank, style: 'meta', margin: [0, 11, 0, 0] });

    return {
      info: { title: model.title },
      pageSize: 'A4',
      pageMargins: [44, 42, 44, 42],
      defaultStyle: { font: 'Roboto', fontSize: 10, color: color.ink, lineHeight: 1.12 },
      styles: {
        title: { fontSize: 27, bold: true, color: color.accent, margin: [0, 0, 0, 4] },
        meta: { fontSize: 9, color: color.muted, margin: [0, 4, 0, 0] },
        sectionTitle: { fontSize: 13, bold: true, color: color.accent, margin: [0, 0, 0, 5] },
        description: { fontSize: 8.5, color: color.muted, margin: [0, 2, 0, 0] },
        grand: { fontSize: 14, bold: true, color: color.accent },
      },
      content,
    };
  }

  return { createOffer, renderOffer, buildPdfDefinition };
});
