// Standalone DevTools Console PoC — Web Speech Voice Consistency Auditor
// Pure read-only W3C Web Speech APIs; zero external requests during passive checks.
(async function runSpeechVoiceConsistencyAudit() {
  const hasSS = typeof window.speechSynthesis !== 'undefined' && typeof window.speechSynthesis.getVoices === 'function';
  if (!hasSS) {
    console.warn('window.speechSynthesis is unavailable in this browser.');
    return null;
  }

  const vcWaves = [];
  const t0 = performance.now();
  try {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      const cur = window.speechSynthesis.getVoices();
      vcWaves.push({
        ms: Math.round(performance.now() - t0),
        total: cur.length,
        local: cur.filter(v => v.localService).length,
        remote: cur.filter(v => !v.localService).length,
      });
    });
  } catch (_) {}

  window.speechSynthesis.getVoices();
  await new Promise(r => setTimeout(r, 900));
  const vs = Array.from(window.speechSynthesis.getVoices());

  const ua = navigator.userAgent || '';
  const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
  const brands = (navigator.userAgentData?.brands || []).map(b => b.brand);
  const claimsChrome = brands.includes('Google Chrome');
  const claimsBrave = brands.includes('Brave');
  const claimsEdge = brands.includes('Microsoft Edge') || /\bEdg\//.test(ua);

  const localVoices = vs.filter(v => v.localService === true);
  const googleVoices = vs.filter(v => !v.localService && /^Google[\s\u00a0]/i.test(v.name));

  // Layer 2: Upstream Chromium NBSP check (zh-CN & zh-HK = U+00A0; zh-TW = U+0020)
  const zhCN = googleVoices.find(v => v.lang === 'zh-CN');
  const zhHK = googleVoices.find(v => v.lang === 'zh-HK');
  const zhTW = googleVoices.find(v => v.lang === 'zh-TW');
  const hexAt6 = v => (v && v.name.length > 6)
    ? 'U+' + v.name.charCodeAt(6).toString(16).toUpperCase().padStart(4, '0')
    : 'N/A';

  const nbspBroken = Boolean(
    (zhCN && zhCN.name.charCodeAt(6) !== 0x00A0) ||
    (zhHK && zhHK.name.charCodeAt(6) !== 0x00A0) ||
    (zhTW && zhTW.name.charCodeAt(6) !== 0x0020)
  );

  // Layer 3: WebIDL prototype brand check & same-origin iframe parity
  let webidlBrandOk = false;
  try {
    Object.getOwnPropertyDescriptor(SpeechSynthesisVoice.prototype, 'name').get.call({});
  } catch (e) {
    webidlBrandOk = e instanceof TypeError;
  }
  const allInstances = vs.every(v => v instanceof SpeechSynthesisVoice);

  let iframeTotal = -1;
  let iframeGoogle = -1;
  try {
    const ifr = document.createElement('iframe');
    ifr.style.display = 'none';
    document.body.appendChild(ifr);
    ifr.contentWindow.speechSynthesis.getVoices();
    await new Promise(r => setTimeout(r, 700));
    const ivs = Array.from(ifr.contentWindow.speechSynthesis.getVoices());
    iframeTotal = ivs.length;
    iframeGoogle = ivs.filter(v => !v.localService && /^Google[\s\u00a0]/i.test(v.name)).length;
    ifr.remove();
  } catch (_) {}

  // Layer 4: OS provenance & Class-1 Brave farbling detection
  const dupLocalUri = localVoices.length !== new Set(localVoices.map(v => v.voiceURI)).size;
  const mismatchedLocal = localVoices.filter(
    v => v.voiceURI !== v.name && !v.voiceURI.startsWith('com.apple.') && !v.voiceURI.startsWith('urn:moz-tts:')
  );
  const braveFarbling = dupLocalUri || mismatchedLocal.length > 0;

  const missingDesktopGoogle = !isMobile && claimsChrome && !claimsBrave && !claimsEdge && googleVoices.length === 0;
  const spoofedGoogleList = nbspBroken || (googleVoices.length > 0 && googleVoices.length !== 19) ||
    (iframeGoogle >= 0 && iframeGoogle !== googleVoices.length) || !webidlBrandOk || !allInstances;

  const verdict = spoofedGoogleList ? 'SPOOFED_GOOGLE_VOICES'
    : missingDesktopGoogle ? 'CHROME_MISSING_GOOGLE_VOICES'
    : (braveFarbling || (vs.length === 0 && /Firefox\//.test(ua))) ? 'CLASS1_PRIVACY_BROWSER'
    : 'CLEAN_NATIVE';

  const summary = {
    verdict,
    claimsChrome,
    isMobile,
    totalVoices: vs.length,
    localVoices: localVoices.length,
    googleRemoteVoices: googleVoices.length,
    iframeGoogleVoices: iframeGoogle,
    zhCN_char6: hexAt6(zhCN),
    zhHK_char6: hexAt6(zhHK),
    zhTW_char6: hexAt6(zhTW),
    nbspBroken,
    webidlBrandOk,
    allInstances,
    braveFarbling,
    vcWaveCount: vcWaves.length,
  };

  console.table(summary);

  // Layer 5 helper: call window.__runSilentSpeakChallenge() after clicking anywhere on the page
  window.__runSilentSpeakChallenge = () => {
    const g = speechSynthesis.getVoices().find(v => v.name === 'Google US English' && !v.localService);
    if (!g) return console.log('NO_GOOGLE_US_ENGLISH');
    const u = new SpeechSynthesisUtterance('a');
    u.voice = g; u.volume = 0; u.rate = 2;
    const st = performance.now();
    const log = (ev, detail = '') => console.log(`[+${Math.round(performance.now() - st)}ms] ${ev} ${detail}`);
    u.onstart = () => log('START (backend TTS responded)');
    u.onend   = () => log('END (PASS: real Google Network Speech)');
    u.onerror = e  => log('ERROR:', e.error);
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    setTimeout(() => log('4S_CHECK', `speaking=${speechSynthesis.speaking} pending=${speechSynthesis.pending}`), 4000);
  };
  console.log('Tip: click the page once, then run window.__runSilentSpeakChallenge() to test active silent synthesis.');
  return { summary, vcWaves, mismatchedLocal };
})();
