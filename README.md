# Web Speech Voice Consistency PoC

Minimal single-file PoC ([`index.html`](index.html)) and standalone DevTools Console script ([`probe.js`](probe.js)) demonstrating multi-layer `window.speechSynthesis` voice-pack consistency checks across desktop/mobile browsers, Chromium forks, automation frameworks, and privacy browsers — using only standard W3C Web Speech APIs.

## Why Naive `getVoices()` Checks Are Not Enough

Checking only whether `"Google US English"` exists in `speechSynthesis.getVoices()` breaks in both directions: it misses browsers that hardcode a fake list of 19 Google voices, and it causes false positives on mobile Chrome (which does not load the desktop component extension) or privacy browsers.

| Layer | Signal | What It Catches | False-Positive Guard |
| :--- | :--- | :--- | :--- |
| **1. Built-in Remote Voice Presence** | Desktop `brands` includes `"Google Chrome"` vs. 19 remote `Google *` voices (`localService === false`) | Unbranded Chromium forks (missing `GOOGLE_CHROME_BRANDING`) and real Chrome launched by Selenium/Puppeteer/Playwright (`--disable-component-extensions-with-background-pages`) | Skip on Android/iOS (mobile Chrome uses OS TTS with `0` desktop remote voices) and Class-1 privacy browsers |
| **2. Upstream NBSP Code-Point Fingerprint** | Exact `charCodeAt(6)` of `zh-CN` and `zh-HK` Google remote voices (`U+00A0` NBSP vs. `U+0020` ASCII space; `zh-TW` is `U+0020`) | Hardcoded C++/JS mock voice lists where editors or hand-typing normalize invisible `U+00A0` spaces into `U+0020` | Verified directly against Chromium's public BSD-licensed [`network_speech_synthesis/manifest.json`](https://github.com/chromium/chromium/blob/main/chrome/browser/resources/network_speech_synthesis/manifest.json) (MV2 & MV3) |
| **3. WebIDL Brand & Cross-Realm `<iframe>` Parity** | `SpeechSynthesisVoice.prototype.name` brand check (`TypeError` on `{}`) + same-origin `<iframe>` voice count parity | JS shims that hook only top-level `window.speechSynthesis` or return plain objects | Waits for `iframe`'s asynchronous `voiceschanged` population |
| **4. OS / Engine Provenance & Privacy Detection** | URI scheme (`com.apple.*`, `urn:moz-tts:*`, bare name), Android underscore `lang` (`en_US`), duplicate local `voiceURI` | Cross-OS / cross-engine spoofing; identifies legitimate Class-1 privacy defenses (`[]` in LibreWolf/Mullvad, farbled local voice with duplicate `voiceURI` in Brave Shields) | Classifies Class-1 privacy behaviors explicitly as non-malicious |
| **5. Active Silent `speak()` Challenge (Click-Triggered)** | Silent (`volume = 0`) `SpeechSynthesisUtterance` targeting `"Google US English"` after user click | Mocked voice lists lacking a functional Google Network Speech backend (`onerror` or stalled synthesis) | Advisory signal only (offline or Google-blocked networks also trigger `network` error) |

### Why Official Desktop Chrome Needs Zero Downloads

In Chromium's open-source [`chrome/browser/resources/network_speech_synthesis/`](https://github.com/chromium/chromium/tree/main/chrome/browser/resources/network_speech_synthesis) component extension, all 19 remote Google voices are declared statically in `manifest.json` (`tts_engine.voices`, `"remote": true`). On official desktop Google Chrome builds, those 19 entries register into `speechSynthesis.getVoices()` out of the box — even on a fresh blank profile, in Incognito, with `--disable-extensions`, or completely offline — via a two-wave `voiceschanged` sequence (component remote voices + OS local voices). By contrast, unbranded Chromium forks skip `AddNetworkSpeechSynthesisExtension()`, and Selenium/Puppeteer/Playwright's default `--disable-component-extensions-with-background-pages` switch disables it even on official Chrome.

---

## Audit Summary

| Browser / Configuration | Claims `"Google Chrome"` | Total | Local | Remote `Google *` | `zh-CN` / `zh-HK` / `zh-TW` `charCodeAt(6)` | Notable Observation |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Google Chrome `155` (macOS, fresh profile)** | Yes | `199` | `180` | **`19`** | **`U+00A0` / `U+00A0` / `U+0020`** | 2-wave `voiceschanged`; works identically offline, in Incognito, `--disable-extensions`, and `--headless=new` |
| **Google Chrome `155`/`158` (Selenium / Playwright default flag)** *(macOS & Win 11)* | Yes | `180` / `3` | `180` / `3` | **`0`** | `N/A` | Default `--disable-component-extensions-with-background-pages` switch strips all 19 built-in Google voices |
| **Perplexity Comet `158` (macOS)** | Yes | `199` | `180` | `19` | **`U+0020` / `U+0020` / `U+0020`** | Exposes 19 Google voices (`instanceof` & `<iframe>` pass), but replaces both upstream `U+00A0` NBSPs with ASCII `U+0020` |
| **Playwright Chromium (macOS, headful & headless)** | No | `180` | `180` | `0` | `N/A` | Unbranded Chromium build (`0` remote Google voices) |
| **Brave `158` (macOS, fresh profile)** | No (`Brave`) | `181` | `181` | `0` | `N/A` | Shields farbling appends 1 synthetic local voice whose `voiceURI` duplicates the default voice (`name !== voiceURI`) |
| **Mozilla Firefox `162` (macOS) / `161` (Win 11)** | No | `53` / `5` | `53` / `5` | `0` | `N/A` | `urn:moz-tts:osx:*` / `urn:moz-tts:sapi:*` URI prefix |
| **LibreWolf `161` / Mullvad Browser (macOS)** | No | `0` | `0` | `0` | `N/A` | Privacy hardening returns `[]` |
| **Apple Safari `27.2` / `18.4` & DuckDuckGo (macOS)** | No | `69` / `221` | `69` / `221` | `0` | `N/A` | `com.apple.voice.*` / `com.apple.eloquence.*` URIs |
| **Android Chrome & Samsung Internet (Galaxy S25)** | Yes / No | `88` | `88` | `0` | `N/A` | Mobile Chrome uses Android OS TTS (`0` desktop remote voices; underscore locales such as `en_US`, `as_IN`) |

---

## Usage

- **Interactive page**: Open [`index.html`](index.html) directly in any browser (or serve via static hosting / GitHub Pages). Click **Run Silent Speak Challenge** to test Layer 5 after user activation.
- **DevTools Console**: Paste [`probe.js`](probe.js) directly into DevTools Console on any page. Call `window.__runSilentSpeakChallenge()` after clicking the page to run the active silent synthesis test.

## License

MIT
