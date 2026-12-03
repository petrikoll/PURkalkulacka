# PUR kalkulačka

Statická kalkulačka zakázek stříkané PUR izolace. Výpočet, nabídka i PDF
fungují v prohlížeči. Sazby a rozpracovaná zakázka se ukládají pouze v daném
prohlížeči. ARES a nové vyhledání trasy přes Mapy.com vyžadují připojení
k internetu.

## Spuštění a nasazení

Pro aplikaci není potřeba Node ani sestavení. Publikujte obsah repozitáře
jako statický web, včetně `js/`, `styles.css`, ikon, `public/pdf/`
a `public/mapy/` s logem Mapy.com.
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

Hlavní obrazovka spojuje cenu a realizaci do kompaktního přehledu. Pole
**Dny v ceně** a **Posádka (os.)** jsou přímo u výsledků. Vysvětlení výpočtu,
zákaznické údaje, ruční výjimky pro dopravu a porovnání tlouštěk jsou
v rozbalovacích částech, které jsou při otevření formuláře zavřené.

1. Vyplňte plochu, výchozí tloušťku a technické zadání. Zvolte cenovou
   strategii a režim DPH.
2. Zadejte **Místo realizace** a stiskněte **Načíst dojezd**. Při více
   odpovídajících adresách vyberte správné místo. Vzdálenost lze také
   zadat ručně do pole **Km tam**.
3. Zkontrolujte normový čas, dny v ceně a přehled dopravy a noclehů.
4. V rozbaleném **Porovnání tlouštěk** lze změnit hlavní variantu. Čtyři
   tloušťky odpovídají výchozí tloušťce −40, +0, +40 a +80 mm. Nedostupná
   varianta uvádí důvod, například chybějící ruční výkon mimo rozsah normy.
5. Rozbalte **Zákazník a nabídka**, doplňte údaje a zvolte souhrnný nebo
   podrobný rozpis, případně přiložení alternativ.
6. V Náhledu lze nabídku tisknout nebo sdílet jako PDF. Pokud prohlížeč neumí
   sdílení souborů, stáhne PDF.

**Nová nabídka** vymaže zákazníka, adresu stavby, číslo a další údaje zakázky.
Vrátí technické zadání na výchozí hodnoty a nastaví aktuální datum. Zachová
dodavatele, sazby, materiálové parametry, logo, podmínky a preferovaný rozpis.
Předchozí nabídku lze uchovat stažením zálohy JSON v Nastavení.

Logo (PNG/JPEG do 1 MB), dodavatel a obchodní podmínky se nastavují v Nastavení.
Záloha JSON obsahuje nastavení i současnou zakázku včetně zákaznických údajů.
Tato verze neobsahuje serverový archiv ani synchronizaci mezi zařízeními.

## Odhad realizace

Přímo u ceny je přehled realizace pro aktuálně vybranou tloušťku:

- **Normový odhad práce**: plocha dělená upraveným denním výkonem. Ukazuje
  nezaokrouhlenou dobu v dnech a její přepočet na hodiny.
- **Rezervace posádky**: normová doba zaokrouhlená nahoru na celé dny.
- **Dny v ceně**: automaticky rezervace posádky, nebo ruční počet dnů
  v přehledu. Vymazání pole vrátí automatický výpočet.
- **Posádka (os.)**: počet pracovníků na zakázce.

**Hodiny podle placených dnů** jsou dny zahrnuté do ceny násobené nastavenou
délkou pracovního dne. Ruční změna těchto dnů upravuje náklady posádky,
technologie a OOPP a v automatickém režimu také počet výjezdů nebo noclehů.
Nemění normový odhad ani rezervaci. Při nižším počtu dnů proti normovému
odhadu aplikace zobrazí varování. Podrobnosti jsou v části
**Jak se počítá cena a čas** a v interní kalkulaci v Nastavení.

Výchozích 120 m² a 250 mm S500 při výchozích podmínkách znamená přibližně
1,40 normového dne / 11,2 h, rezervaci 2 dnů a 16 h podle placených dnů.
Délka pracovního dne v Nastavení slouží pouze k převodu dnů na hodiny;
nemění denní výkon ani sazby za den. Čas se vztahuje na celou posádku,
nikoli na součet hodin pracovníků. Cesta, příprava a úklid nejsou rozpočítané
na samostatné hodiny. Tyto interní odhady se do zákaznické nabídky neexportují.

## Doprava a nocleh

Výchozí místo je **Jeseník jako město**. V **Nastavení → Doprava a Mapy.com**
lze změnit výchozí město i **Limit pro nocleh (km)**, jehož výchozí hodnota
je **100 km jedním směrem**. Rozhodnutí vychází z nezaokrouhlené vzdálenosti,
nikoli z jejího zkráceného zobrazení.

Automatika používá počet **Dnů v ceně**:

| Vzdálenost jedním směrem | Zpáteční výjezdy | Počet nocí |
| --- | --- | --- |
| Do limitu včetně | Jeden výjezd každý pracovní den | 0 |
| Nad limitem | Jeden výjezd za celou zakázku | `max(0, dny − 1)` |

Každý zpáteční výjezd představuje dvojnásobek vzdálenosti jedním směrem.
Nad limitem tedy zůstává započtená cesta na zakázku a zpět a přidá se
ubytování mezi pracovními dny. Jednodenní zakázka nemá nocleh ani nad
limitem. Ubytování respektuje nastavenou sazbu za noc a volbu **Osoba**
nebo **Posádka**. Stravné se nadále řídí samostatně zadanými dny se stravným.

Pod trasou je vidět režim dopravy, počet výjezdů, celkové kilometry a noci.
Část **Upravit dopravu a stravné** nabízí ruční výjimku s vlastním počtem
výjezdů a nocí. Nové nabídky používají automatiku. Dříve uložené nabídky,
které režim dopravy ještě neměly, zachovají ruční výjezdy a noci, aby se
samotným otevřením nezměnila jejich cena. Tlačítko **Použít automatické
pravidlo** je převede na nový výpočet.

Výchozí příklad 120 m², 250 mm S500 a ručně zadaných 90 km tam používá
2 pracovní dny, 2 zpáteční výjezdy, celkem 360 km a žádný nocleh. Při
výchozích sazbách a strategii je cena **91 440 Kč bez DPH**, při 12% DPH
**102 412,80 Kč celkem**. Předvyplněných 90 km je ruční hodnota, nikoli
výsledek vyhledání v Mapy.com.

## Nastavení Mapy.com

1. U svého klíče v účtu Mapy.com povolte služby **Geocoding** a **Routing**.
2. V omezení HTTP refererů povolte host aplikace. Podmínka obsahuje pouze
   host, případně port, bez `https://`, cesty nebo lomítek. Pro samostatnou
   testovací verzi použijte `pur-kalkulacka-test-petrikoll.petrikol.chatgpt.site`.
   Pro lokální zkoušku může být samostatná podmínka například `localhost:8000`.
3. Otevřete **Nastavení → Doprava a Mapy.com**, vložte klíč do pole
   **API klíč Mapy.com** a potvrďte **Uložit klíč**.

Pole klíče je typu `password`. Klíč se ukládá odděleně pouze v daném
prohlížeči pod klíčem localStorage `pur-kalkulacka-mapy-key-v1`; není
součástí zálohy JSON, nabídky, PDF ani zdrojového kódu v repozitáři.
Při použití jiného prohlížeče nebo jiné domény se zadává znovu. Klíč
nevkládejte do zdrojových souborů ani zveřejněných ukázek.

Geocoding převádí zadaná místa na souřadnice, Routing počítá silniční
trasu pro automobil. Výsledek uvádí nalezené výchozí i cílové místo;
nejednoznačné zadání vyžaduje výběr. Změna místa realizace nebo výchozího
města zneplatní původní kilometrový údaj. Nový výsledek se musí znovu
načíst nebo se vzdálenost zadá ručně. Výpadek API se nenahrazuje odhadem
vzdušné vzdálenosti. Bez internetu lze použít uložený platný výsledek
pro stejná místa nebo ruční zadání kilometrů.

Oficiální dokumentace:
[Routing API](https://developer.mapy.com/rest-api-mapy-cz/function/routing/)
a [zabezpečení API klíče](https://developer.mapy.com/my-account/api-key-security/).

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
| `js/maps.js` | Klient Mapy.com Geocoding a Routing API, validace odpovědí |
| `js/routing.js` | Ovládání trasy, výběr míst, ruční kilometry a oddělené uložení API klíče |
| `js/offers.js` | Společný zákaznický model, HTML a definice PDF |
| `js/app.js` | Formuláře, ARES, náhled, tisk, sdílení a aktualizace |
| `sw.js` | Verzovaná offline cache |
| `public/mapy/logo.svg` | Lokální logo pro označení služby Mapy.com |
| `public/pdf/` | Lokální pdfmake, fonty a adaptéry pro současnou a předchozí verzi |

Node 20+ slouží jen pro vývojové ověření:

```sh
npm ci --ignore-scripts
npm test
```

Testy pokrývají výpočty, zaokrouhlení a varianty, migraci a zachování dat,
model nabídky a PDF, DOM události formuláře a tisk/sdílení, dopravu a noclehy
na hranici limitu i instalaci a obnovu offline cache. Mapy klient, ovládání
trasy a logo jsou součástí společné cache aplikace; service worker
nepřebírá ani neukládá požadavky na API Mapy.com. Linkedom je pouze
vývojová závislost; aplikace jej nenačítá.

Integrace Mapy.com se ověřuje proti odpovědím podle oficiální dokumentace
a testovacím fixtures, včetně odmítnutého klíče, chyb API a opožděných
odpovědí. Živý výpočet s uživatelovým klíčem zatím ověřený není; klíč
nebyl pro vývoj poskytnutý. Po jeho zadání ověřte konkrétní trasu
z Jeseníku do místa realizace a správně nalezené adresy.

DOM testy nenahrazují ověření nativního sdílení a instalace PWA na konkrétním
telefonu. Před produkčním nasazením ověřte Náhled → Tisk/Sdílet, offline
otevření a aktualizaci na cílových zařízeních.
