# PUR kalkulačka

Statická kalkulačka zakázek stříkané PUR izolace. Výpočet, nabídka i PDF
fungují v prohlížeči. Sazby a rozpracovaná zakázka se ukládají pouze v daném
prohlížeči. ARES vyžaduje připojení k internetu.

## Spuštění a nasazení

Pro aplikaci není potřeba Node ani sestavení. Publikujte obsah repozitáře
jako statický web, včetně `js/`, `styles.css`, ikon a `public/pdf/`.
PDF loader podporuje také dřívější umístění souborů pod `pdf/`.
Service worker vyžaduje HTTPS nebo localhost.

Pro lokální spuštění lze použít:

```sh
python3 -m http.server 8000
```

Potom otevřete `http://localhost:8000`. Offline režim je dostupný po úspěšném
uložení souborů aplikace do mezipaměti. Novou verzi aplikace potvrdíte tlačítkem
**Uložit a aktualizovat**. Pokud při instalaci chyběla PDF knihovna, úspěšné
online otevření PDF ji doplní do mezipaměti.

Při vydání další verze změňte `RELEASE` v `sw.js`. Současná aplikace načítá
`offer-model-pdf.js`. Pro stále otevřené karty předchozí verze ponechte
v adresáři PDF také původní `offer-pdf.js`. Soubor `sw.js` musí být dostupný bez
dlouhodobé HTTP cache podle pravidla v `_headers`. HTML, JS a CSS se instalují
do jedné verzované cache, aby se offline nemíchaly různé verze.

## Práce s nabídkou

1. Vyplňte plochu, výchozí tloušťku a technické zadání. Čtyři porovnávané
   tloušťky vždy odpovídají výchozí tloušťce −40, +0, +40 a +80 mm.
2. V porovnání vyberte hlavní variantu. Nedostupná varianta uvádí důvod,
   například chybějící ruční výkon mimo rozsah použitelné normy.
3. Zvolte cenovou strategii a režim DPH. Doplňte zákazníka a místo realizace.
4. Zvolte souhrnný nebo podrobný rozpis a případně přiložte alternativy.
5. V Náhledu lze nabídku tisknout nebo sdílet jako PDF. Pokud prohlížeč neumí
   sdílení souborů, stáhne PDF.

**Nová nabídka** vymaže zákazníka, adresu stavby, číslo a další údaje zakázky.
Vrátí technické zadání na výchozí hodnoty a nastaví aktuální datum. Zachová
dodavatele, sazby, materiálové parametry, logo, podmínky a preferovaný rozpis.
Předchozí nabídku lze uchovat stažením zálohy JSON v Nastavení.

Logo (PNG/JPEG do 1 MB), dodavatel a obchodní podmínky se nastavují v Nastavení.
Záloha JSON obsahuje nastavení i současnou zakázku včetně zákaznických údajů.
Tato verze neobsahuje serverový archiv ani synchronizaci mezi zařízeními.

## Odhad realizace

Přímo pod cenou je přehled **Realizace** pro aktuálně vybranou tloušťku:

- **Normový odhad práce**: plocha dělená upraveným denním výkonem. Ukazuje
  nezaokrouhlenou dobu v dnech a její přepočet na hodiny.
- **Rezervace posádky**: normová doba zaokrouhlená nahoru na celé dny.
- **Dny zahrnuté do ceny**: automaticky rezervace posádky, nebo ruční počet
  dnů v poli pod přehledem. Vymazání pole vrátí automatický výpočet.
- **Počet pracovníků** a použitý denní výkon posádky.

**Hodiny podle placených dnů** jsou dny zahrnuté do ceny násobené nastavenou
délkou pracovního dne. Ruční změna těchto dnů upravuje náklady posádky,
technologie a OOPP; nemění normový odhad ani rezervaci. Při nižším počtu
dnů proti normovému odhadu aplikace zobrazí varování.

Výchozích 120 m² a 250 mm S500 při výchozích podmínkách znamená přibližně
1,40 normového dne / 11,2 h, rezervaci 2 dnů a 16 h podle placených dnů.
Délka pracovního dne v Nastavení slouží pouze k převodu dnů na hodiny;
nemění denní výkon ani sazby za den. Čas se vztahuje na celou posádku,
nikoli na součet hodin pracovníků. Cesta, příprava a úklid nejsou rozpočítané
na samostatné hodiny. Tyto interní odhady se do zákaznické nabídky neexportují.

## Cenová pravidla

- Výrobní parametry, normy, procesní přídavek a nominální sazby navazují na
  původní kalkulačku. Nejsou nově převzaté ze srovnávaných Excelů.
- Automatická základní cena za m² je
  `ceil(náklady / (1 − cílová marže − procentní provize) / plocha)`.
- Ruční cena je základní cena za m² bez DPH a příplatku. Nejprve se zaokrouhlí
  na haléře; touto zobrazenou jednotkovou cenou se počítá cena plochy.
- Příplatek za nepřipravenost se přičte samostatně v přesné nastavené částce.
- Cena plochy, příplatek, procentní provize a DPH se vyjadřují v celých haléřích.
  Mezní desetinné součiny se zaokrouhlují z desetinných operandů, bez tolerance,
  která by mohla změnit částku těsně pod půlhaléřem.
- Skutečná příspěvková marže se počítá z konečné ceny, nákladů a provize.
- Prázdný potřebný koeficient fólie/pásky je chyba. Výslovně zadaná nula je
  platná. Ruční množství nepotřebuje koeficient automatického množství.
- Ruční cena a ruční výkon jsou společné pro všechny porovnávané tloušťky;
  automatická cena se u jednotlivých tlouštěk znovu vypočítá z nákladů.

Podrobná nabídka rozděluje stejnou základní **prodejní** cenu mezi izolaci
a aplikaci, přípravu a dokončení, dopravu a případné další sjednané položky.
Poměr vychází z příslušných nákladových skupin; haléřový zbytek se rozdělí
metodou největšího zbytku. Nákladové částky, provize ani marže se zákazníkovi
neexportují. Souhrnný a podrobný rozpis proto mají stejný konečný součet.

R v porovnání znamená tepelný odpor samotné izolace, nikoli celé konstrukce.
Placené dny z interní kalkulace nejsou slibem termínu realizace; nabídka uvádí
termín dle dohody. Přesnou skladbu a podmínky je třeba sjednat pro zakázku.

## Uložená data a migrace

Starý klíč `pur-kalkulacka-v4-html-1` se při prvním spuštění načte a doplní
o nová pole. Zadané nuly a prázdné koeficienty se nezaměňují. Původní klíč
se nemaže. Nové nastavení a zakázka mají oddělené, verzované záznamy.
Poškozený záznam nebo záznam z novější verze zůstane chráněný a zdravá část
se načte. Původní data lze výslovně nahradit obnovením zálohy nebo výchozích
hodnot v Nastavení. Pokud stejnou nabídku mezitím uložila jiná karta, stáhněte
si místní úpravy jako zálohu a použijte **Načíst uložené údaje**. Do té doby
můžete s místními údaji dál vytvářet a exportovat nabídku.

Náhled vytváří neměnný model nabídky. Tisk a PDF z náhledu používají tento
model. Nativní Ctrl+P mimo náhled vytvoří dokument z aktuálního zadání.
Je-li zadání neplatné, vytiskne se chybové sdělení namísto staré ceny.

## Struktura a testy

| Soubor | Odpovědnost |
| --- | --- |
| `js/calculator.js` | Výchozí parametry, výpočet, cenové strategie, čtyři tloušťky |
| `js/storage.js` | Migrace, uložení, nová nabídka a JSON záloha |
| `js/offers.js` | Společný zákaznický model, HTML a definice PDF |
| `js/app.js` | Formuláře, ARES, náhled, tisk, sdílení a aktualizace |
| `sw.js` | Verzovaná offline cache |
| `public/pdf/` | Lokální pdfmake, fonty a adaptéry pro současnou a předchozí verzi |

Node 20+ slouží jen pro vývojové ověření:

```sh
npm ci --ignore-scripts
npm test
```

Testy pokrývají výpočty, zaokrouhlení a varianty, migraci a zachování dat,
model nabídky a PDF, DOM události formuláře a tisk/sdílení, instalaci a obnovu
offline cache. Linkedom je pouze vývojová závislost; aplikace jej nenačítá.
DOM testy nenahrazují ověření nativního sdílení a instalace PWA na konkrétním
telefonu. Před produkčním nasazením ověřte Náhled → Tisk/Sdílet, offline
otevření a aktualizaci na cílových zařízeních.
