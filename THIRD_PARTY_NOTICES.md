# THIRD PARTY NOTICES — JKL AUDIO SYSTEM

Audit tretích strán a externých závislostí v aplikácii.
Dátum auditu: 29.11.2026 · Verzia aplikácie: v1.4.0

## 1. hls.js — MPEG-TS / MPEG-DASH fragment loader

| Položka | Hodnota |
|---|---|
| Verzia | v1.5.13 |
| Zdroj | https://github.com/video-dev/hls.js |
| Licencia | **Apache License 2.0** |
| Copyright | (c) 2017 Dailymotion; časti z videojs-contrib-hls: (c) 2013–2015 Brightcove |
| Použitie | `hls.min.js` (lokálne, `index.html`) a CDN jsdelivr (`radio-svet.html`) — HLS streamy `.m3u8` |
| Plný text licencie | `LICENSE.hls.js` v tomto repozitári + banner v hlavičke `hls.min.js` |

**Povinnosti splnené:** Apache-2.0 vyžaduje zachovanie copyright
upovedomenia a kópiu licencie — banner je pridaný priamo do
`hls.min.js`, plný text je v `LICENSE.hls.js`. Modifikácie
minifikovaného súboru neboli vykonané.

## 2. Google Fonts — Barlow Condensed, Share Tech Mono

| Položka | Hodnota |
|---|---|
| Licencia | **SIL Open Font License 1.1 (OFL)** |
| Zdroj | https://fonts.google.com |
| Použitie | Načítané cez `fonts.googleapis.com` CSS — typografia UI |

**Povinnosti:** OFL povoľuje bezplatné použitie vrátane
komerčného, nevyžaduje atribúciu. Fonty nie sú modifikované
ani redistribuované — načítavajú sa priamo z Google CDN.

## 3. Radio Browser API — verejný katalog rádiových staníc

| Položka | Hodnota |
|---|---|
| Zdroj | https://www.radio-browser.info (api.radio-browser.info) |
| Licencia | ** Verejný API** — data zhromažďované od komunity, API je bezplatné pre rozumné použitie |
| Použitie | Vyhľadávanie staníc (`/json/stations/*`), zoznam krajín, zoznam serverov |

**Poznámka:** nejedná sa o knižnicu — je to dátové API. Dodržiavame
ich pravidlá: rozumná frekvencia požiadaviek, fallback na viacero
mirror serverov, žiadne hromadné scrapovanie.

## 4. ntfy.sh — push notifikácie chýb

| Položka | Hodnota |
|---|---|
| Zdroj | https://ntfy.sh (otvorený software, Apache-2.0 / GPL-2.0 server) |
| Použitie | Reportovanie chýb z aplikácie (`sendBeacon`/`fetch` POST) |

**Poznámka:** používa sa iba ako HTTP endpoint — žiadny ich kód
nie je súčasťou aplikácie.

## 5. Ostatné — originálny kód

Všetok ostatný kód (`index.html`, `radio-svet.html`), vizuálny
dizajn, logika, SVG ikony a testy boli vytvorené pre tento projekt.
Žiadne knižnice, frameworky ani skopírované komponenty sa nepoužívajú.

## Zhrnutie povinností

| Komponenta | Typ | Vyžaduje atribúciu? | Stav |
|---|---|---|---|
| hls.js | Knižnica (Apache-2.0) | Áno — copyright + licencia | ✅ Splnené |
| Google Fonts | Fonty (OFL) | Nie | ✅ OK |
| Radio Browser API | Dátové API | Odporúčané (nie povinné) | ✅ OK |
| ntfy.sh | Služba | Nie | ✅ OK |
| Vlastný kód | — | — | ✅ Originál |
