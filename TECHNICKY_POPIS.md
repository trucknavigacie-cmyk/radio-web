# TECHNICKÝ POPIS — JKL AUDIO SYSTEM (Internetové rádio)

**Verzia dokumentu:** v1.8.6 · **Dátum:** 29.11.2026
**Účel:** kompletná špecifikácia na replikáciu aplikácie alebo pokračovanie vývoja v novom chate.

---

## 1. Prehľad

Single-page webová aplikácia na prehrávanie internetového rádia.
**Zero-build architektúra** — jeden HTML súbor + jedna JS knižnica, hostované na GitHub Pages.
Všetok kód je vanilla JS (ES6+), CSS v `<style>`, žiadne frameworky.

**Live:** https://trucknavigacie-cmyk.github.io/radio-web/
**Repo:** github.com/trucknavigacie-cmyk/radio-web (public — Pages vyžaduje public)

### Súbory

| Súbor | Účel |
|---|---|
| `index.html` | Hostovaná verzia (načítava lokálny `hls.min.js`) |
| `radio-svet.html` | Single-file prenosná verzia (hls.js z CDN jsdelivr) — identický kód, iný `<script src>` |
| `hls.min.js` | hls.js v1.5.13 (Apache-2.0, licencia v `LICENSE.hls.js` + banner) |
| `tests/logic.test.js` | 23 automatizovaných testov (jsdom), `npm test` |
| `~/radio-exe/` | **Electron desktop wrapper** (mimo repa) — `main.cjs` + skopírované app súbory; `npm run dist` → `dist/JKL-Audio-System-X-portable.exe` (~106 MB). Build na Linuxe: NSIS inštalátor vyžaduje `wine` (nemáme sudo) → funguje iba **portable** target |
| `LICENSE` | Všetky práva vyhradené — JKL AUDIO SYSTEM © 2026 |
| `THIRD_PARTY_NOTICES.md` | Audit knižníc a licencií |

**Pravidlo:** `index.html` a `radio-svet.html` musia byť identické okrem riadku s hls.js src.

---

## 2. UI štruktúra

- **Horný panel (VFD displej):** branding `JKL AUDIO SYSTEM`, hodiny, dátum, marquee bežiaci text (názov stanice, podtitul, stav)
- **Transport:** predchádzajúca / play-pause / ďalšia, červené REC tlačidlo, LCD časovač (STOP/PLAY/PAUSE/LIVE/REC + čas + formát + progress bar), info o kodeku/bitrate
- **Audio skupina (4 tlačidlá):** 🔇 mute (ikona sa prepína na reproduktor s krížom), ❤️ obľúbené (srdce sa vypĺňa), **≋ Broadcast DSP**, **∿ Leveler DSP**
- **Analyzér:** 15-pásmový RTA (ISO 266), vlastná FFT 4096 + Hannovo okno, geometrické pásma 35 Hz–17 kHz, zobrazenie 30 segmentov, peak hold
- **Dolný panel (3 záložky cez menu Input):**
  - **Rádiá:** vyhľadávanie (názov, žáner, krajina, formát) + results grid + "Načítať ďalšie"
  - **Obľúbené:** tabs Obľúbené/Naposledy hrané + ⬇ Stiahnuť obľúbené (M3U) / ⬆ Načítať obľúbené (iba .m3u)
  - **Úložisko:** tabs Nahrávky z rádia / Externý disk + nahrávací panel s časovačom
- **Mobilný mini-player** (`mbar`) na malých obrazovkách
- **Footer:** `Radio & media browser · storage & recorder` | `JKL Audio System · vX.Y.Z · © 2026` (presne v strede, CSS grid 1fr auto 1fr) | tlačidlo „Nahlásiť chybu"

### Marquee (`mq()`)
Pre single-line texty ktoré pretekajú: wrapper span s 2 kópiami textu, CSS animácia `translateX(0→-50%)` lineárna infinite, dynamické trvanie ~28 px/s. Použité na: názov stanice, podtitul, stav vyhľadávania, správa analyzéra, mobilný mini-player.

---

## 3. Vyhľadávanie — Radio Browser API

- API: `https://{server}.api.radio-browser.info/json/*`
- `getBases()` — zoznam serverov z `all.api.radio-browser.info/json/servers`, náhodne zamiešané + fallbacky `de1,de2,fi1,nl1`, **skúša 6**
- `api(path)` — iteruje bases, `tmo()` timeout 7 s na request
- `search()` — parametre: `name`, `tag` (**VŽDY lowercase** — API je case-sensitive!), `countrycode`, `codec`, `order=votes`, `offset`, `limit=48`, `hidebroken=true`, `is_https=true` (na HTTPS stránke)
- `resolveCountry()` — mapuje názov/kód krajiny na ISO cez `countryCache` (z `/json/countries`) + `COUNTRY_ALIASES` + `stripDiacritics`
- `norm()` — mapuje API objekt: `stationuuid→id`, `name→n`, `url_resolved||url→url`, `favicon→fav`, `codec`, `bitrate→br`, `hls===1`, `countrycode→cc`, `country→co`, `tags`, `language→lang`, `homepage→home`
- Dedup podľa `id`, "Načítať ďalšie" incrementuje offset

---

## 4. Prehrávanie — fallback reťazec

`play(s, mode, url, px, orig)` — rekurzívne pokusy:

```
1. mode='cors'  → direct URL, crossOrigin='anonymous'
   └ fail → proxy×3 (allorigins.win/raw, codetabs.com/v1/proxy, test.cors.workers.dev)
              — proxy IBA pre non-HLS; HLS sa neproxuje
2. mode='plain' → originálna URL bez CORS (pre non-CORS stanice; platí aj pre HLS —
              na iOSe native HLS funguje bez ACAO)
3. http→https upgrade originálnej URL (mode='cors', px=0)
4. fail → kill() + toast podľa typu (HTTP-only / offline / lokálny súbor)
```

- Timeout 12 s na pokus; `a.play().catch()` — `AbortError` ignorovaný (pauza), `NotAllowedError` → armiuje `pendRetry` (iOS: ďaľší pokus až po ďalšom tape), iné → fail
- **`pendRetry`:** iOS Safari vyžaduje user gesture pre `play()` — fallback hop bez gestu dostane `NotAllowedError` → toast „Klepni kdekoľvek" → `pointerdown` handler spustí armovaný pokus v rámci gestu
- `pmode` (globálna) drží aktuálny mode — `pointerdown` retry `hook()` ak `playing && pmode!=='plain' && !an`
- `token` guard — staré async handlery sa po prepnutí stanice ignorujú
- `hook()` je **async** — `await ctx.resume()` + 400 ms retry ak suspended; `onplaying` má `await hook()` + token re-check
- ICY metadáta: `icy()` fetch s `Icy-MetaData: 1` → `StreamTitle` → zobrazenie v podtitul
- **Analyzér vyžaduje CORS** — plain-mode stanice ho nemajú (správa v `#am`)

---

## 5. DSP — dva prepínateľné režimy

Prepínanie: `dspMode` v localStorage `rs-dsp` (`'off'|'bcast'|'lvl'`, default `'lvl'`).
`wireDSP()` prepája `MediaElementSource` na vstup aktívneho reťazca za behu.
Oba reťazce sú vybudované v `hook()`; výstupy (`out`) idú do `an` (spektrálny analyzér) a `dst` (nahrávací tap).

### 5a. BroadcastProcessor (`BP`) — „hutný rádiový" zvuk

```
src → GainNode(drive=1.1)
    → AGC DynamicsCompressor(thresh=-28, knee=18, ratio=2.2, attack=0.5s, release=1.8s)
    → 3-pásmový Linkwitz-Riley crossover 24 dB/oct (Q=0.707, kaskádované BiquadFiltery)
        Low  <200 Hz   : 2× lowpass 200
        Mid  200–3k Hz : 2× highpass 200 → 2× lowpass 3000
        High >3k Hz    : 2× highpass 3000
    → na každé pásmo: DynamicsCompressor(thresh=-17, knee=10, ratio=2.0, attack=0.03, release=0.25) + GainNode(1.1)
    → súčet → Limiter(thresh=-4, knee=3, ratio=12, attack=0.003, release=0.1)
    → out
```

Metódy: `BP.init(ctx,src)`, `BP.setDrive(v)` (input gain), `BP.toggleBypass()` (src→analyzér priamo), `BP.resume()`, `BP.disconnect()`.

### 5b. AudiophileLeveler (`LVL`) — transparentná normalizácia

```
src → AnalyserNode(fftSize=4096, smoothingTimeConstant=0.95)   ← meranie RMS
    → GainNode (=1, riadený zvonka) → Limiter(thresh=-1.5, knee=1, ratio=12, attack=0.001, release=0.15)
    → out
```

- **Žiadne filtry** — nulové fázové skreslenie
- Interval 900 ms: RMS z `mAn` → `targetGain = clamp(0.09/rms, 0.5, 2.0)` → `g.gain.setTargetAtTime(tg, ctx.currentTime, 2.5)` — pomalé, nepočuteľné
- Metódy: `LVL.init`, `LVL.toggleBypass`, `LVL.resume`, `LVL.disconnect`

### 5c. Vzťah k ostatnému DSP

- Analyzér (`an`, fftSize=4096) a nahrávací tap (`dst`, MediaStreamDestination) sú **za** výstupom aktívneho reťazca → analyzér aj nahrávky odrážajú spracovaný signál
- Režim `off`: `src → an → destination` a `src → dst` priamo

---

## 6. Nahrávanie

- `dst.stream` (MediaStreamDestination za DSP) → nahrávka **obsahuje aktívny DSP**
- **Hybridný výber formátu** (`REC_MIMES` priority):
  1. `audio/mp4` → `.m4a` (AAC ~160 kbps stereo)
  2. `audio/aac` → `.aac`
  3. `audio/webm;codecs=opus` → `.webm`
  4. `audio/ogg;codecs=opus` → `.ogg`
  5. Fallback: PCM WAV 16-bit mono cez `ScriptProcessorNode` + vlastný RIFF encoder `wavBlob()`
- `rec` objekt: `{mr}` (MediaRecorder) alebo `{nodes}` (WAV); `stopRec()` vetví podľa typu
- `recSave()` → `DB.put` (IndexedDB) + **automatický download** do Downloads (`saveFile`)
- Názov: `{stanica}_{ISO timestamp}.{ext}`

---

## 7. Úložisko

| Dáta | Kde | Kľúč/DB |
|---|---|---|
| Obľúbené | localStorage | `rs-fav` (pole staníc) |
| Naposledy hrané | localStorage | `rs-rec` (max 20) |
| Hlasitosť (fixná 100) | — | `vol=100` hardcoded |
| DSP režim | localStorage | `rs-dsp` |
| Časovače nahrávania | localStorage | `rs-timers` (max 10) |
| Nahrávky | **IndexedDB** `jkl-audio` v1, store `recs` (keyPath `id`) | blob + meta `{id,name,station,mime,size,dur,ts,blob}` |
| Externé súbory | RAM (object URLs v `ru` Map) | len do zatvorenia stránky |

Objektové URL nahrávok sa cache-ujú v `ru` (Map), invalidujú sa pri delete.

---

## 8. Časovače nahrávania

- Max **10** časovačov, max trvanie **6 h**, formát `HH:MM - DD.MM.YY`
- `parseDT` validuje reálne dátumy; `maskDT` formátuje vstup; `datetime-local` picker (`pkS`/`pkE`)
- `overlap()` — kontrola prekrytia (len aktívne `wait`/`rec`, vylučuje seba)
- `tick()` cez **Web Worker** (Blob) + fallback `setInterval(1000)`; tiež na `pointerdown` a `visibilitychange`
- Stavy: `wait` → `rec` → `done`/`missed`/`err`; `busy` + `retryAt` (30 s retry) pri zlyhaní stanice
- `launch()`: `play(st)` → `waitFor(playing, 35 s)` → skontroluj `canAn&&dst` → `startRec()`
- `finishTimer()` → `stopRec()` + `kill()`
- Po reloadi: `rec`→`err`, expirované `wait`→`missed`
- Wake Lock (`navigator.wakeLock`) počas aktívnych časovačov; `beforeunload` varovanie

---

## 9. Externé súbory a M3U

- `addFiles()` — drag&drop alebo file input; akceptuje `audio/*`,`video/*` + ext `.mp3 .aac .m4a .ogg .oga .opus .flac .wav .webm .mp4`; `probeDur()` meria dĺžku
- **M3U export:** `#EXTM3U` + `#EXTINF:-1 tvg-id tvg-name tvg-logo group-title` riadky; filename `IR_Oblubene_stanice_HH.MM-DD.MM.YY.m3u` (lokálny čas)
- **M3U import:** iba `.m3u` (accept + guard); parsuje tvg-* atribúty, `tvg-id` alebo generované `m3u-{hash}`; **deduplikácia** podľa URL

---

## 10. Chybové hlásenie

- `reportErr()` → ntfy.sh téma `radio-web-chyby-7f3a9k2x` (sendBeacon alebo fetch POST) — **agent si ju vie prečítať cez curl**
- Zachytáva `window.error` + `unhandledrejection` + `console.error` (do `_elog` buffera, posledných 10)
- **Dve cesty k manuálnemu hláseniu:** tlačidlo „Nahlásiť chybu" v pätičke + **dlhý stisk ~0.8 s na text verzie** (`#ftv`, vibrácia na Android); obe volajú `sendBug()`
- `sendBug()` pýta voliteľný popis cez `prompt()` a posiela JSON diagnostiku: `{v, note, os, view, found, online, st:{n,u,hls,loc}, play:{on,mode,an,canAn,ctx,dsp,muted,hls}, errs, lang, t}`
- `os` sa deteguje z UA (iOS/Android/Windows/macOS/Linux)
- Dedup: rovnaká chyba max 1×/min, max 20 správ; payload limit 2500 znakov; ntfy telo + URL + UA + screen + čas
- **`?debug` query** → nahraje Eruda konzolu z CDN (pre mobilné testovanie)

---

## 11. Licencie a third-party

| Komponenta | Licencia | Poznámka |
|---|---|---|
| hls.js v1.5.13 | Apache-2.0 | `LICENSE.hls.js` + banner v `hls.min.js` |
| Google Fonts (Barlow Condensed, Share Tech Mono) | SIL OFL 1.1 | cez fonts.googleapis.com |
| Radio Browser API | verejné API | vyhľadávanie staníc |
| ntfy.sh | služba | error reporting |
| Vlastný kód | Všetky práva vyhradené | `LICENSE`, `THIRD_PARTY_NOTICES.md` |

---

## 12. Známe obmedzenia

- **CORS:** DSP/analyzér/nahrávanie fungujú len cez `crossOrigin='anonymous'` streamy — riešené proxy fallbackom (verejné proxy, nespoľahlivé); HLS sa neproxuje
- **iOS/Safari:** AudioContext vyžaduje user gesture — `ctx.resume()` v `play()` (sync v kliku) + `pointerdown` listener; `hook()` async s retry; `NotAllowedError` → tap-retry; HLS plain fallback (native HLS funguje bez CORS)
- **Proxy závislosť:** verejné CORS proxy (allorigins, codetabs, cors.workers.dev) sú nespoľahlivé — 429/401/timeout; `corsproxy.io` vyžaduje API kľúč (odstránený); `test.cors.workers.dev` má rate limit
- **Radio Browser API:** reálne servery `de1`, `de2`, `all` (`.api.radio-browser.info`); `fi1`/`nl1` neexistujú (NXDOMAIN)
- **WAV nahrávky:** mono 16-bit, ~5.5 MB/min (len fallback ak niet MediaRecorder)
- **`createMediaElementSource`** — iba 1× na Audio element; `a` sa vytvára pri každom `play()`
- **Verzie:** `APPVER` const + footer text musia sedieť (test to kontroluje); tagy `vX.Y.Z` za každú zmenu

---

## 13. Release proces

1. Úprava `index.html` → sync `radio-svet.html` (iba iný hls src) → bump `APPVER` + footer
2. `npm test` (23 testov) → commit → tag `vX.Y.Z` → push → GitHub Pages deploy ~1 min
3. Sync kópií: `~/Documents/JKL/app/`, `~/Downloads/radio-svet (10).html`
4. Update `CHANGELOG.md` v `~/Documents/JKL/`

---

## 14. Pokračovanie vývoja — tipy pre AI

- **Štýl kódu:** hustý minifikovaný-štýl vanilla JS, jedno-písmenové premenné, `const $=id=>getElementById`, `esc()` pre HTML escape, `ld/sv` pre localStorage
- **Testy:** `tests/logic.test.js` — jsdom harness, `ev()` evaluje funkcie v contexte, `t(name,fn)`/`eq()`/`ok()`
- **Verzionovanie:** každá zmena = bump `APPVER` + footer + tag + changelog
- **Synchronizácia:** vždy oba HTML súbory + všetky kópie naraz

---

## 15. Verzie v1.8.x — zhrnutie zmien (od v1.7.1)

| Verzia | Zmena |
|---|---|
| v1.8.0 | Úložisko: zlúčený zoznam nahrávky+súbory (tab „Externý disk / USB" odstránený); tlačidlá „Načítať súbory" (viacero súborov) + „Zložka" (`webkitdirectory`); formáty +aif/aiff/caf; disk súbory majú ✕ removal |
| v1.8.1 | **iOS fixy:** `NotAllowedError` tap-retry (`pendRetry`), `ctx.resume()` pri každom tapse, `hook()` async + 400 ms retry, HLS plain fallback |
| v1.8.2 | `?debug` Eruda konzola; overené cez Playwright WebKit |
| v1.8.3 | `hook()` retry pri tapse (`pmode` globálna) |
| v1.8.4 | `sendBug()` diagnostika (stanica, AudioContext, DSP, console log) + prompt popis; `_elog` buffer; limit 2500 |
| v1.8.5 | `os` pole v hlásení (iOS/Android/Windows/macOS/Linux) |
| v1.8.6 | Dlhý stisk na `#ftv` (verzia v pätičke) = rýchle hlásenie chyby |

**Prebiehajúca práca:** diagnostika iPhone problémov (spúšťanie staníc, analyzér). Prvý testovací report prišiel z **Androidu** (funguje) — čaká sa report z iPhonu po reprodukovaní chyby. Pipeline hlásení je overená.
