/* La Parlotte (antes French Trainer / Lingua Trainer) — web/PWA version. Data lives in localStorage on each device.
   Export/import uses the same JSON format as the desktop app (data/cards.json). */
'use strict';

// ------------------------------------------------------------------ constants
const STORAGE_KEY = 'ft_state_v1';
const SESSION_KEY = 'ft_session_v1';
const NEW = 'new', DIFF = 'difficult', LEARNED = 'learned';
const LABELS = { new: 'Nueva', difficult: 'Difícil', learned: 'Aprendida' };
const ORDER = { difficult: 0, new: 1, learned: 2 };
const STATUS_COLORS = { new: '#7c8cff', difficult: '#ff9a4d', learned: '#22c58b' };
const IV = { NEW: 1, DIFF_WRONG: 2, DIFF_RIGHT: 3, LEARNED_BASE: 10, GROWTH: 1.5, MAX: 40 };
const STREAK_TO_LEARN = 3;      // aciertos seguidos para pasar a «Aprendida» (desde nueva o difícil)
const MISSES_TO_DIFF = 2;       // fallos seguidos para pasar a «Difícil»
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const TOPIC_BG = ['#ffd6e8', '#d9e6ff', '#d4f5e6', '#fff0c7', '#e9dcff', '#ffe0cc', '#cff4f7', '#f1f7c9', '#ffd9d9', '#dfe3ff', '#d8f3dc', '#fde2f3'];
const TOPIC_INK = ['#b4246a', '#2f55c4', '#16815a', '#9a6b00', '#6a3fd1', '#b4531a', '#127b85', '#6a7a12', '#b3313a', '#3d48b8', '#2c7a3f', '#a3337c'];
const DEFAULT_SETTINGS = { dailyGoal: 20, autoSpeak: false, updated: 0 };
const APP_VERSION = '2026-12-29b';
const LANGS = {
  fr: { name: 'Français', es: 'francés', badge: '🇫🇷', levels: ['B1', 'B2', 'C1'], keys: ['é', 'è', 'ê', 'à', 'â', 'ç', 'î', 'ô', 'û', 'ù', 'ë', 'œ'], ph: 'Hier, je me suis levée à…' },
  it: { name: 'Italiano', es: 'italiano', badge: '🇮🇹', levels: ['A1', 'A2', 'B1', 'B2'], keys: ['à', 'è', 'é', 'ì', 'ò', 'ù'], ph: 'Ieri mi sono alzata alle…' },
  de: { name: 'Deutsch', es: 'alemán', badge: '🇩🇪', levels: ['A1', 'A2', 'B1'], keys: ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'], ph: 'Gestern bin ich um sieben Uhr aufgestanden…' },
  ca: { name: 'Català', es: 'catalán', badge: '', levels: ['A1', 'A2', 'B1'], keys: ['à', 'è', 'é', 'í', 'ï', 'ò', 'ó', 'ú', 'ü', 'ç', '·'], ph: 'Ahir em vaig llevar a les set…' },
  tr: { name: 'Türkçe', es: 'turco', badge: '🇹🇷', levels: ['A1', 'A2'], keys: ['ç', 'ğ', 'ı', 'İ', 'ö', 'ş', 'ü'], ph: 'Dün saat yedide kalktım…' },
  eu: { name: 'Euskara', es: 'euskera', badge: '', levels: ['A1', 'A2', 'B1', 'B2'], keys: ['ñ'], ph: 'Atzo zazpietan jaiki nintzen…' },
};
const LANG_KEY = 'ft_lang_v1';                    // language being learnt: per device
let LANG = (() => { try { const l = localStorage.getItem(LANG_KEY); return LANGS[l] ? l : 'fr'; } catch { return 'fr'; } })();
const L_ = () => LANGS[LANG];
// Ikurriña (no existe como emoji): rojo, aspa verde y cruz blanca.
const IKURRINA = '<svg class="flag-svg" viewBox="0 0 50 28" aria-label="ikurriña"><rect width="50" height="28" fill="#D52B1E"/><path d="M0 0L50 28M50 0L0 28" stroke="#009B48" stroke-width="4.5"/><path d="M25 0V28M0 14H50" stroke="#fff" stroke-width="4.5"/></svg>';
// Senyera (bandera catalana): tampoco tiene emoji fiable.
const SENYERA = '<svg class="flag-svg" viewBox="0 0 36 24" aria-label="senyera"><rect width="36" height="24" fill="#FCDD09"/><g fill="#DA121A"><rect y="2.67" width="36" height="2.67"/><rect y="8" width="36" height="2.67"/><rect y="13.33" width="36" height="2.67"/><rect y="18.67" width="36" height="2.67"/></g></svg>';
const flagHtml = l => l === 'eu' ? IKURRINA : l === 'ca' ? SENYERA : esc(LANGS[l].badge);
const langOf = c => c.lang || 'fr';
const SYNC_KEY = 'ft_sync_v1';            // token + gist id: stays on this device, never exported
const GIST_FILE = 'french_trainer_sync.json';

// ------------------------------------------------------------------ helpers
const $ = (sel, root = document) => root.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtN = n => (Math.round(n * 2) / 2).toLocaleString('es-ES');   // 10.5 → «10,5»
const pointsOf = h => h.correct ? 1 : h.almost ? 0.5 : 0;             // «casi» (tildes) = medio punto
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayIso = () => isoOf(new Date());
function formatDate(iso) {
  if (!iso) return 'Nunca';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
const uid = () => Math.random().toString(16).slice(2, 10);
const clone = o => JSON.parse(JSON.stringify(o));
const isExercise = es => /^(Completa|Corrige):/.test(es || '');

const CRC_TABLE = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(str) {
  const bytes = new TextEncoder().encode(str); let c = 0xFFFFFFFF;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function topicColors(topic) { const i = crc32(topic || '-') % TOPIC_BG.length; return [TOPIC_BG[i], TOPIC_INK[i]]; }
function topicChip(topic, extra = '') {
  if (!topic) return '';
  const [bg, ink] = topicColors(topic);
  return `<span class="chip" style="background:${bg};color:${ink};${extra}">${esc(topic.replace(/^(C1|A1|A2|B1|B2) · /, ''))}</span>`;
}
function statusChip(status, extra = '') { return `<span class="chip" style="background:${STATUS_COLORS[status]};color:#fff;${extra}">${LABELS[status]}</span>`; }

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

// ------------------------------------------------------------------ pronunciation (Web Speech API, works offline with system voices)
const canSpeak = 'speechSynthesis' in window;
let frVoice = null, frVoices = [];
const VOICE_KEY = 'ft_voice_v1';                    // chosen voice + speed: per device (each device has its own voices)
const voicePref = Object.assign({ name: '', speed: 1 }, (() => { try { return JSON.parse(localStorage.getItem(VOICE_KEY)) || {}; } catch { return {}; } })());
const saveVoicePref = () => { try { localStorage.setItem(VOICE_KEY, JSON.stringify(voicePref)); } catch {} };
const NOVELTY = /grandma|grandpa|grand-m|grand-p|eddy|flo\b|reed|rocko|sandy|shelley|jacques|bad news|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|bahh|fred|junior|kathy|ralph/i;
function voiceScore(v) {
  let s = 0;
  if (/natural|neural|online/i.test(v.name)) s += 6;          // Edge / Windows neural voices
  if (/premium|enhanced|améliorée|mejorada/i.test(v.name)) s += 5; // Apple downloaded voices
  if (/google/i.test(v.name)) s += 4;                          // Chrome / Android
  if (/^fr[-_]FR/i.test(v.lang)) s += 2;
  if (NOVELTY.test(v.name)) s -= 20;
  return s;
}
const voiceName = () => LANG === 'fr' ? voicePref.name : (voicePref.byLang || {})[LANG];
function setVoiceName(n) { if (LANG === 'fr') voicePref.name = n; else (voicePref.byLang = voicePref.byLang || {})[LANG] = n; saveVoicePref(); }
function pickVoice() {
  if (!canSpeak) return;
  frVoices = speechSynthesis.getVoices().filter(v => new RegExp('^' + LANG, 'i').test(v.lang)).sort((a, b) => voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name));
  frVoice = frVoices.find(v => v.name === voiceName()) || frVoices[0] || null;
  try { if (activeTab === 'data') RENDER.data(); } catch {}   // voices load async; activeTab may not exist yet on first call
}
if (canSpeak) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
// iOS sometimes lists voices that cannot actually speak (silence, no error). If the chosen voice doesn't start,
// we retry with the system default French voice and remember that voice as broken for this session.
const badVoices = new Set(); let curUtter = null; const speechLog = [];
const synthState = () => canSpeak ? `speaking=${speechSynthesis.speaking} pending=${speechSynthesis.pending} paused=${speechSynthesis.paused}` : 'sin speechSynthesis';
const logSpeech = m => {
  speechLog.push(`${new Date().toLocaleTimeString()} ${m}`); if (speechLog.length > 14) speechLog.shift();
  const d = document.querySelector('.diag'); if (d && typeof diagText === 'function') d.textContent = diagText();
};
function speak(text, rate = 0.92, onend) {
  if (!canSpeak || !text) return;
  if (LANG !== 'fr' && !frVoice) return;            // no voice for this language on this device: better silence than a wrong accent
  const synth = speechSynthesis, clean = text.replace(/…/g, '').replace(/____/g, ' ');
  const make = voice => {
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = voice ? voice.lang : (frVoice ? frVoice.lang : 'fr-FR'); if (voice) u.voice = voice; u.rate = rate * (voicePref.speed || 1);
    return u;
  };
  const voice = frVoice && !badVoices.has(frVoice.name) ? frVoice : null;
  const u = make(voice); curUtter = u; let started = false, fell = false;
  const name = voice ? voice.name : 'voz por defecto';
  const fallback = why => {
    if (fell || started || curUtter !== u || !voice) return;
    fell = true; badVoices.add(voice.name); logSpeech(`«${voice.name}» no suena (${why}) → voz por defecto`);
    const u2 = make(null); curUtter = u2; let ok2 = false;
    u2.onstart = () => { ok2 = true; logSpeech('voz por defecto: empieza ✓'); }; u2.onerror = e => logSpeech('voz por defecto: error ' + e.error);
    if (onend) u2.onend = onend;
    try { synth.cancel(); } catch {}
    setTimeout(() => { synth.speak(u2); setTimeout(() => { if (!ok2 && curUtter === u2) { logSpeech(`nada en 3 s (${synthState()})`); try { synth.cancel(); } catch {} toast('🔇 No se ha podido reproducir la voz · mira Datos → 🩺 Diagnóstico'); } }, 3000); }, 150);
  };
  u.onstart = () => { started = true; logSpeech(`${name}: empieza ✓`); };
  u.onerror = e => { logSpeech(`${name}: error ${e.error}`); if (!/interrupted|canceled/.test(e.error)) fallback(e.error); };
  if (onend) u.onend = onend;
  const go = () => {
    if (curUtter !== u) return;
    logSpeech(`speak → ${name} (${synthState()})`);
    try { synth.resume(); } catch {}
    synth.speak(u);
    setTimeout(() => {
      if (started || fell || curUtter !== u) return;
      if (voice) return fallback('no empieza');
      logSpeech(`nada en 3 s (${synthState()})`); try { synth.cancel(); } catch {}
      toast('🔇 No se ha podido reproducir la voz · mira Datos → 🩺 Diagnóstico');
    }, voice ? 1800 : 3000);
  };
  // iOS drops an utterance queued in the same tick as cancel(): only cancel when needed, then wait a moment.
  if (synth.speaking || synth.pending) { synth.cancel(); setTimeout(go, 150); } else go();
}
document.addEventListener('touchstart', () => {}, { passive: true });   // iOS only shows :active (pressed) styles with a touch listener
const TEST_PHRASE = { fr: 'Bonjour ! Comment ça va ?', it: 'Ciao! Come stai?', de: 'Hallo! Wie geht es dir?', ca: 'Hola! Com estàs?', tr: 'Merhaba! Nasılsın?', eu: 'Kaixo! Zer moduz?' };
const hasVoice = () => canSpeak && (LANG === 'fr' || !!frVoice);
const speakBtn = (text, cls = 'icon-btn') => hasVoice() ? `<button class="${cls}" data-speak="${esc(text)}" title="Escuchar">🔊</button>` : '';
document.addEventListener('click', e => { const b = e.target.closest('[data-speak]'); if (b) { e.stopPropagation(); speak(b.dataset.speak); } });

// ------------------------------------------------------------------ answer checking
const QUOTES = { '’': "'", '‘': "'", '`': "'", '´': "'", '«': '', '»': '', '“': '', '”': '', '"': '' };
function normalize(text) {
  let t = (text || '').normalize('NFC').toLowerCase().replace(/i\u0307/g, 'i');   // Turkish «İ».toLowerCase() → i + combining dot
  for (const [k, v] of Object.entries(QUOTES)) t = t.split(k).join(v);
  return t.replace(/[  ]/g, ' ').replace(/\s*'\s*/g, "'").replace(/[.!?¿¡;:,…]/g, ' ').replace(/\s+/g, ' ').trim();
}
const stripAccents = t => t.replace(/ß/g, 'ss').replace(/ı/g, 'i').replace(/·/g, '').normalize('NFD').replace(/\p{M}/gu, '');   // ß ≈ ss: «casi»
function similarity(a, b) {
  if (a === b) return 1;
  const m = a.length, n = b.length; if (!m || !n) return 0;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}
function checkAnswer(userText, card) {
  const answers = [card.fr, ...(card.alt || [])].filter(Boolean);
  const u = normalize(userText);
  for (const a of answers) if (u === normalize(a)) return { verdict: 'correct', matched: a };
  for (const a of answers) if (stripAccents(u) === stripAccents(normalize(a))) return { verdict: 'accents', matched: a };
  let best = card.fr, bestR = 0;
  for (const a of answers) { const r = similarity(u, normalize(a)); if (r > bestR) { bestR = r; best = a; } }
  return bestR >= 0.88 ? { verdict: 'close', matched: best } : { verdict: 'wrong', matched: card.fr };
}

/* Easy mode: one box per letter, ~30 % of letters revealed (stable per card), punctuation always shown. */
function hintHtml(text, seed) {
  let x = crc32(seed) || 1;
  const rnd = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  return text.split(/\s+/).filter(Boolean).map(word => {
    const chars = [...word], letters = chars.map((ch, i) => /\p{L}/u.test(ch) ? i : -1).filter(i => i >= 0);
    const n = letters.length <= 2 ? 0 : Math.min(letters.length - 1, Math.max(1, Math.round(letters.length * 0.3)));
    const shown = new Set();
    while (shown.size < n) shown.add(letters[Math.floor(rnd() * letters.length)]);
    return `<span class="hw">${chars.map((ch, i) => /\p{L}/u.test(ch)
      ? `<span class="hl${shown.has(i) ? ' on' : ''}">${shown.has(i) ? esc(ch) : ''}</span>`
      : `<span class="hp">${esc(ch)}</span>`).join('')}</span>`;
  }).join('');
}
/* Highlights the letters that differ when both strings have the same shape (e.g. è vs é). */
function diffPair(user, target) {
  const u = [...user.trim().normalize('NFC')], t = [...target.trim().normalize('NFC')];
  if (u.length !== t.length) return null;
  let diffs = 0;
  const mark = (arr, other, cls) => arr.map((ch, i) => {
    const d = ch.toLowerCase() !== other[i].toLowerCase(); if (d && cls === 'ok') diffs++;
    return d ? `<mark class="${cls}">${esc(ch)}</mark>` : esc(ch);
  }).join('');
  const target_ = mark(t, u, 'ok'), user_ = mark(u, t, 'ko');
  return diffs && diffs <= 4 ? { user: user_, target: target_ } : null;
}

// ------------------------------------------------------------------ deck (same model as the desktop app)
const stripDay = t => (t || '').replace(/^Día \d+ · /, '');   // topics used to be "Día 12 · Le travail…"
function cardDefaults(c) {
  if (c && c.topic) c.topic = stripDay(c.topic);
  return Object.assign({
    id: uid(), alt: [], note: '', topic: '', status: NEW, created: todayIso(), last_practiced: null,
    next_session: 0, interval: IV.NEW, streak: 0, misses: 0, history: [], source: 'seed', updated: 0,
  }, c);
}
function normalizeState(raw) {
  if (Array.isArray(raw)) raw = { cards: raw };
  const cards = (raw.cards || []).filter(c => c && c.es && c.fr).map(cardDefaults);
  return {
    version: 1, session_count: Number(raw.session_count) || 0, cards,
    packs: Array.isArray(raw.packs) ? raw.packs : ['base'],
    fixes: Array.isArray(raw.fixes) ? raw.fixes : [],
    settings: Object.assign({}, DEFAULT_SETTINGS, raw.settings || {}),
    defis: raw.defis && typeof raw.defis === 'object' ? raw.defis : {},
    deleted: raw.deleted && typeof raw.deleted === 'object' ? raw.deleted : {},
    social: Object.assign({ name: '', publish: false, friends: [], challenges: [], updated: 0 }, raw.social && typeof raw.social === 'object' ? raw.social : {}),
    journal: { entries: raw.journal && raw.journal.entries && typeof raw.journal.entries === 'object' ? raw.journal.entries : {} },
    tcf: { log: raw.tcf && raw.tcf.log && typeof raw.tcf.log === 'object' ? raw.tcf.log : {},
      days: raw.tcf && raw.tcf.days && typeof raw.tcf.days === 'object' ? raw.tcf.days : {},
      goal: Object.assign({ main: 'B2', stretch: 'C1', updated: 0 }, raw.tcf && raw.tcf.goal || {}) },
    route: raw.route && typeof raw.route === 'object' ? raw.route : {},
  };
}
function initialState() { return normalizeState({ session_count: 0, cards: clone(window.SEED_CARDS || []), packs: ['base'] }); }
/* Content packs (e.g. "Días 12–21") are added once to every device, without touching existing progress. */
function applyPacks(st) {
  let added = 0;
  for (const pack of window.CONTENT_PACKS || []) {
    if (st.packs.includes(pack.id)) continue;
    const same = st.cards.filter(c => langOf(c) === (pack.lang || 'fr'));
    const es = new Set(same.map(c => normalize(c.es))), fr = new Set(same.map(c => normalize(c.fr)));
    for (const c of pack.cards) {
      if (es.has(normalize(c.es)) || (!isExercise(c.es) && fr.has(normalize(c.fr)))) continue;
      st.cards.push(cardDefaults(clone(c))); es.add(normalize(c.es)); fr.add(normalize(c.fr)); added++;
    }
    st.packs.push(pack.id);
  }
  return added;
}
/* Content corrections: matched by the original French text, never applied to cards you edited yourself. */
function applyFixes(st) {
  let fixed = 0;
  for (const fix of window.CONTENT_FIXES || []) {
    if (st.fixes.includes(fix.id)) continue;
    for (const ch of fix.changes) {
      const key = normalize(ch.match);
      st.cards.filter(c => !c.edited && normalize(c.fr) === key).forEach(c => { Object.assign(c, clone(ch.set)); fixed++; });
    }
    st.fixes.push(fix.id);
  }
  return fixed;
}
function loadState() {
  try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) return normalizeState(JSON.parse(raw)); }
  catch (e) { console.error(e); }
  return initialState();
}
let state = loadState();
const packsAdded = applyPacks(state);
applyFixes(state);
function save(fromSync = false) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (e) { console.error(e); toast('⚠️ No se pudo guardar (almacenamiento lleno)'); }
  if (!fromSync) schedulePush();
}
const touch = c => { c.updated = Date.now(); return c; };
save(true);

const getCard = id => state.cards.find(c => c.id === id);
const langCards = () => state.cards.filter(c => langOf(c) === LANG);
const exists = fr => { const n = normalize(fr); return langCards().some(c => normalize(c.fr) === n); };
function addCard({ es, fr, note = '', topic = '', alt = [], source = 'manual' }) {
  const card = cardDefaults({ es: es.trim(), fr: fr.trim(), note: (note || '').trim(), topic: (topic || '').trim(), alt: [...alt], source, lang: LANG });
  card.next_session = state.session_count ? state.session_count + 1 : 0;
  touch(card); state.cards.push(card); save(); return card;
}
function deleteCard(id) { state.cards = state.cards.filter(c => c.id !== id); state.deleted[id] = Date.now(); save(); }
function setStatus(id, status) {
  const c = getCard(id); if (!c) return;
  c.status = status; c.misses = 0;
  if (status === DIFF) { c.interval = IV.DIFF_WRONG; c.streak = 0; }
  else if (status === LEARNED) c.interval = Math.max(c.interval || 0, IV.LEARNED_BASE);
  else { c.interval = IV.NEW; c.streak = 0; }
  c.next_session = state.session_count + c.interval; touch(c); save();
}
const dueCards = (session = state.session_count) => langCards().filter(c => c.next_session <= session);
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* Session pool by mode: smart = due cards (spaced repetition), random = any card, topics = chosen topics. */
function sessionPool(opts, session = state.session_count + 1) {
  let pool;
  const base = langCards();
  if (opts.mode === 'random') pool = [...base];
  else if (opts.mode === 'topics') { const set = new Set(opts.topics); pool = base.filter(c => set.has(c.topic)); }
  else pool = base.filter(c => c.next_session <= session);
  if (opts.onlyDiff) pool = pool.filter(c => c.status === DIFF);
  if (opts.cefr && opts.cefr !== 'all') pool = pool.filter(c => levelOf(c) === opts.cefr);
  return pool;
}
function startSession(opts) {
  let pool = sessionPool(opts);
  if (!pool.length && opts.mode === 'smart' && opts.reviewAnyway) {
    pool = sessionPool({ mode: 'random', cefr: opts.cefr }).sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.next_session - b.next_session).slice(0, opts.size);
  }
  state.session_count += 1;
  shuffle(pool);
  if (opts.mode === 'smart') pool.sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  else if (opts.mode === 'topics') pool.sort((a, b) => (a.next_session <= state.session_count ? 0 : 1) - (b.next_session <= state.session_count ? 0 : 1));
  save(); return pool.slice(0, opts.size).map(c => c.id);
}
function recordAnswer(id, result) {
  const c = getCard(id); if (!c) return;
  const correct = result === true, almost = result === 'almost';
  c.history.push(Object.assign({ date: todayIso(), session: state.session_count, correct }, almost ? { almost: true } : {}));
  c.last_practiced = todayIso();
  if (almost) {               // half a step towards «Aprendida», but comes back soon to fix the detail
    c.streak += 0.5;
    if (c.status !== LEARNED && c.streak >= STREAK_TO_LEARN) { c.status = LEARNED; c.interval = IV.LEARNED_BASE; }
    else c.interval = c.status === DIFF ? IV.DIFF_WRONG : IV.NEW;
  } else if (correct) {
    c.streak += 1; c.misses = 0;
    if (c.status !== LEARNED && c.streak >= STREAK_TO_LEARN) { c.status = LEARNED; c.interval = IV.LEARNED_BASE; }
    else if (c.status === DIFF) c.interval = IV.DIFF_RIGHT;
    else if (c.status === LEARNED) c.interval = Math.min(IV.MAX, Math.max(IV.LEARNED_BASE, Math.round(c.interval * IV.GROWTH)));
    else c.interval = IV.NEW;
  } else {
    c.streak = 0; c.misses = (c.misses || 0) + 1;
    if (c.status === DIFF || c.misses >= MISSES_TO_DIFF) { c.status = DIFF; c.interval = IV.DIFF_WRONG; }
    else { c.status = NEW; c.interval = IV.NEW; }
  }
  c.next_session = state.session_count + c.interval; touch(c); save();
}
function restoreCard(snap) { const i = state.cards.findIndex(c => c.id === snap.id); if (i >= 0) { state.cards[i] = clone(snap); save(); } }
function stats() {
  const s = { new: 0, difficult: 0, learned: 0 };
  const cs = langCards(); cs.forEach(c => s[c.status]++);
  s.total = cs.length; s.due = dueCards(state.session_count + 1).length; return s;
}

// ------------------------------------------------------------------ topics (grouped for the pickers)
function topicGroups(cards = langCards()) {
  const counts = new Map();
  cards.forEach(c => { if (c.topic) counts.set(c.topic, (counts.get(c.topic) || 0) + 1); });
  if (LANG !== 'fr') {                                   // other languages: one group per level
    const g = [...CEFR.map(l => [`Nivel ${l}`, []]), ['Mis tarjetas', []]];
    for (const [t, n] of counts) { const i = CEFR.indexOf(t.slice(0, 2)); g[i >= 0 && t[2] === ' ' ? i : g.length - 1][1].push([t, n]); }
    return g.filter(x => x[1].length);
  }
  const course = (window.DEFIS || []).map(d => stripDay(d.topic));
  const groups = [['Temas', []], ['Módulos', []], ['Nivel C1', []], ['Mis apuntes', []], ['Frases y banco', []], ['Básico (B1–B2)', []]];
  for (const [t, n] of counts) groups[course.includes(t) ? 0 : /^Módulo · /.test(t) ? 1 : /^C1 · /.test(t) ? 2 : /^apuntes · /.test(t) ? 3 : /^Básico · /.test(t) ? 5 : 4][1].push([t, n]);
  groups[0][1].sort((a, b) => course.indexOf(a[0]) - course.indexOf(b[0]));
  groups[1][1].sort(); groups[2][1].sort(); groups[3][1].sort(); groups[4][1].sort();
  const basic = groups.pop(); groups.unshift(basic);   // easiest first
  return groups.filter(g => g[1].length);
}
const shortTopic = t => t.replace(/^(apuntes|Módulo|C1|Básico|A1|A2|B1|B2) · /, '');

// ------------------------------------------------------------------ daily activity, streaks, goal
// lang = null → all languages (streak, daily goal, friends); lang = 'it' … → only that language (activity grid)
function activityByDay(lang = null) {
  const days = {}, mine = l => !lang || l === lang;
  state.cards.forEach(c => { if (mine(langOf(c))) c.history.forEach(h => { days[h.date] = (days[h.date] || 0) + 1; }); });
  if (mine('fr')) Object.values(state.defis).forEach(list => list.forEach(d => { days[d] = (days[d] || 0) + 1; }));
  Object.entries(state.journal.entries).forEach(([k, e]) => { const l = k.includes(':') ? k.split(':')[0] : 'fr', d = k.split(':').pop(); if (mine(l) && e && !e.deleted && e.text) days[d] = (days[d] || 0) + 1; });
  return days;
}
function streakInfo() {
  const days = activityByDay(), d = new Date();
  if (!days[isoOf(d)]) d.setDate(d.getDate() - 1);
  let current = 0;
  while (days[isoOf(d)]) { current++; d.setDate(d.getDate() - 1); }
  let best = 0, run = 0, prev = null;
  Object.keys(days).sort().forEach(k => {
    const t = new Date(k + 'T12:00:00');
    run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t;
  });
  return { current, best, today: days[todayIso()] || 0, days };
}
function heatmapHtml(days, n = 28) {
  const goal = state.settings.dailyGoal, cells = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = days[isoOf(d)] || 0, lvl = k === 0 ? 0 : k < goal / 2 ? 1 : k < goal ? 2 : 3;
    cells.push(`<span class="hm hm${lvl}" title="${formatDate(isoOf(d))}: ${k}"></span>`);
  }
  return `<div class="heatmap">${cells.join('')}</div><div class="muted small" style="margin-top:4px">Últimas 4 semanas en ${L_().es} · la racha y el objetivo suman todos los idiomas</div>`;
}

// ------------------------------------------------------------------ CSV / Anki import
function decodeFile(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, ''); }
  catch { return new TextDecoder('windows-1252').decode(buf); }
}
function parseCsvLine(line, delim) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"' && cur === '') q = true;
    else if (ch === delim) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur); return out;
}
const cleanCell = t => (t || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const HEADER_WORDS = new Set(['es', 'español', 'espanol', 'spanish', 'fr', 'francés', 'frances', 'french', 'front', 'recto']);
function parseImport(text, defaultTopic = 'importadas') {
  const lines = text.split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#'));
  if (!lines.length) return [];
  const sample = lines.slice(0, 20).join('\n');
  const delim = ['\t', ';', ','].reduce((best, d) => (sample.split(d).length > sample.split(best).length ? d : best), '\t');
  let rows = lines.map(l => parseCsvLine(l, delim));
  if (rows[0] && HEADER_WORDS.has(cleanCell(rows[0][0]).toLowerCase())) rows = rows.slice(1);
  return rows.map(r => r.map(cleanCell)).filter(c => c.length >= 2 && c[0] && c[1]).map(c => ({
    es: c[0], fr: c[1], note: c[2] || '', topic: c[3] || defaultTopic,
    alt: c[4] ? c[4].split('|').map(s => s.trim()).filter(Boolean) : [],
  }));
}

// ------------------------------------------------------------------ card editor (modal)
function openEditor(id, onDone) {
  const c = getCard(id); if (!c) return;
  const topics = [...new Set(langCards().map(x => x.topic).filter(Boolean))].sort();
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `
    <div class="modal-box anim-pop">
      <div style="font-size:1.2rem;font-weight:800;margin-bottom:10px">✏️ Editar tarjeta</div>
      <div class="col">
        <div><label class="lbl">Español (lo que ves)</label><input class="field" id="e-es" value="${esc(c.es)}"></div>
        <div><label class="lbl">${L_().name} (respuesta)</label><input class="field" id="e-fr" lang="${LANG}" autocapitalize="off" value="${esc(c.fr)}"></div>
        <div><label class="lbl">Respuestas alternativas (separadas por ;)</label><input class="field" id="e-alt" lang="${LANG}" autocapitalize="off" value="${esc(c.alt.join('; '))}"></div>
        <div><label class="lbl">Nivel</label><select class="field" id="e-level">${CEFR.map(l => `<option ${levelOf(c) === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div><label class="lbl">Traducción literal (opcional)</label><input class="field" id="e-lit" value="${esc(litOf(c))}"></div>
        <div><label class="lbl">Nota</label><textarea class="field" id="e-note" rows="3">${esc(c.note)}</textarea></div>
        <div><label class="lbl">Tema</label><input class="field" id="e-topic" list="e-topics" value="${esc(c.topic)}">
          <datalist id="e-topics">${topics.map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
      </div>
      <div class="row between" style="margin-top:16px">
        <button class="btn btn-ghost" id="e-cancel">Cancelar</button>
        <button class="btn btn-grad" id="e-save">Guardar</button>
      </div>
    </div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.addEventListener('click', e => { if (e.target === m) close(); });
  $('#e-cancel', m).onclick = close;
  $('#e-save', m).onclick = () => {
    const es = $('#e-es', m).value.trim(), fr = $('#e-fr', m).value.trim();
    if (!es || !fr) return toast('Español y francés son obligatorios');
    Object.assign(c, { es, fr, level: $('#e-level', m).value, lit: $('#e-lit', m).value.trim(), note: $('#e-note', m).value.trim(), topic: $('#e-topic', m).value.trim(),
      alt: $('#e-alt', m).value.split(';').map(s => s.trim()).filter(Boolean), edited: true, updated: Date.now() });
    save(); close(); toast('Tarjeta guardada'); onDone && onDone();
  };
  setTimeout(() => $('#e-fr', m).focus(), 50);
}

let CEFR = LANGS[LANG].levels;
const levelOf = c => c.level || (window.CONTENT_LEVELS || {})[c.id] || 'B2';   // own level → reviewed map → B2
const levelChip = (c, extra = '') => `<span class="chip lvl lvl-${levelOf(c)}" style="${extra}">${levelOf(c)}</span>`;
const litOf = c => (c.lit != null ? c.lit : (window.CONTENT_LIT || {})[c.id]) || '';

// ------------------------------------------------------------------ tabs
let activeTab = 'practice';
const RENDER = {};
function showTab(name) {
  if (activeTab === 'sounds' && name !== 'sounds' && typeof stopSndMedia === 'function') stopSndMedia();
  if (activeTab === 'tcf' && name !== 'tcf' && T.mode === 'sim' && !confirm('Hay un simulacro del TCF en curso. ¿Salir y perderlo?')) return;
  if (activeTab === 'tcf' && name !== 'tcf') { clearInterval(T.timer); if (T.mode === 'sim') T.mode = 'home'; }
  activeTab = name;
  const tabName = name === 'sounds' ? 'oral' : name === 'route' ? 'practice' : name;   // Sonidos vive en Oral; la Ruta, en Practicar
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
  $('#go-settings').classList.toggle('on', name === 'data');
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === `view-${name}`));
  RENDER[name]();
  window.scrollTo({ top: 0 });
}
$('#go-settings').addEventListener('click', () => showTab('data'));
function speakSeg(v, cur) {
  if (LANG !== 'fr') return;
  v.insertAdjacentHTML('afterbegin', `<div class="seg" id="speak-seg" style="margin-bottom:12px">${[['oral', '🎤 Reto oral'], ['sounds', '🗣️ Sonidos']].map(([k, l]) => `<button data-sp="${k}" class="${cur === k ? 'on' : ''}">${l}</button>`).join('')}</div>`);
  $('#speak-seg', v).onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.sp !== activeTab) showTab(b.dataset.sp); };
}
function setLang(l) {
  if (!LANGS[l] || l === LANG) return;
  LANG = l; try { localStorage.setItem(LANG_KEY, l); } catch {}
  CEFR = LANGS[l].levels;
  if (P.running) { P.running = false; P.queue = []; }
  P.topics = []; if (!CEFR.includes(P.cefr)) P.cefr = 'all'; saveSession();
  Object.assign(L, { cefr: 'all', topic: '', q: '', limit: 80 });
  Object.assign(GR, { open: null, lvl: 'all', mode: 'ref', q: '' }); GX.running = false; GX.pick = [];
  J.sel = null; J.month = null; J.editing = false; SG.results = [];
  frVoice = null; pickVoice();
  toast(`${LANGS[l].badge ? LANGS[l].badge + ' ' : ''}Ahora aprendes ${LANGS[l].es}`);
  showTab(activeTab === 'data' ? 'practice' : activeTab);
}
$('#lang-btn').addEventListener('click', () => {
  const m = document.createElement('div'); m.className = 'modal';
  const n = l => state.cards.filter(c => langOf(c) === l).length;
  m.innerHTML = `<div class="modal-box anim-pop"><div style="font-size:1.2rem;font-weight:800;margin-bottom:10px">¿Qué idioma quieres practicar?</div>
    <div class="col">${Object.entries(LANGS).map(([k, x]) => `<button class="lang-opt ${k === LANG ? 'on' : ''}" data-l="${k}"><span class="lang-badge">${flagHtml(k)}</span><span><b>${x.name}</b><br><span class="muted small">${x.levels[0]}–${x.levels[x.levels.length - 1]} · ${n(k)} tarjetas</span></span></button>`).join('')}</div>
    <div class="muted small" style="margin-top:10px">La racha, el objetivo diario y el ranking de Amigos suman todos los idiomas.</div></div>`;
  document.body.appendChild(m);
  m.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { m.remove(); setLang(b.dataset.l); } else if (e.target === m) m.remove(); });
});
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (b) showTab(b.dataset.tab); });
function updateHeader() {
  $('#header-pill').textContent = `${langCards().length} tarjetas · 🔥 ${streakInfo().current}`;
  $('#subtitle').textContent = `Español → ${L_().name} · ${CEFR[0]}–${CEFR[CEFR.length - 1]}`;
  $('#lang-btn').innerHTML = flagHtml(LANG);
  $('#logo').textContent = LANG.toUpperCase();
  document.documentElement.dataset.lang = LANG;
}
const statTile = (label, num, color) =>
  `<div class="stat" style="background:linear-gradient(135deg, ${color}, ${color}cc)"><div class="num">${num}</div><div class="lbl">${label}</div></div>`;

// ------------------------------------------------------------------ PRACTICE
const P = Object.assign({ running: false, queue: [], idx: 0, answered: false, snapshot: null, verdict: null,
  ok: 0, ko: 0, almost: 0, size: 20, streak: 0, best: 0, lastInput: '', mode: 'smart', topics: [], onlyDiff: false, level: 'hard', cefr: 'all' }, (() => {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || {}; } catch { return {}; }
})());
P.topics = (P.topics || []).map(stripDay);
const saveSession = () => { try { localStorage.setItem(SESSION_KEY, JSON.stringify(P)); } catch {} };
function currentCard() {
  while (P.idx < P.queue.length) { const c = getCard(P.queue[P.idx]); if (c) return c; P.idx++; }
  return null;
}
RENDER.practice = function renderPractice() {
  updateHeader();
  const v = $('#view-practice');
  if (!P.running) return renderStart(v);
  const card = currentCard();
  if (!card) return renderSummary(v);
  renderCard(v, card);
};
function streakBlock() {
  const s = streakInfo(), goal = state.settings.dailyGoal, pct = Math.min(100, Math.round(100 * s.today / goal));
  return `<div class="streak-box">
    <div class="row between" style="width:100%">
      <div class="row"><span class="streak">🔥 ${s.current} ${s.current === 1 ? 'día' : 'días'}</span><span class="muted small">récord: ${s.best}</span></div>
      <span class="muted small">Hoy ${s.today}/${goal} ${s.today >= goal ? '🎯' : ''}</span>
    </div>
    <div class="progress" style="margin:8px 0 10px"><div style="width:${pct}%"></div></div>
    ${heatmapHtml(activityByDay(LANG))}
  </div>`;
}
function todoBanner() {
  const today = todayIso(), e = jEntry(today), wrote = e && e.text;
  const s = streakInfo(), goal = state.settings.dailyGoal, left = Math.max(0, goal - s.today);
  if (wrote && !left) return `<div class="todo-banner done">🌟 ¡Hoy ya has hecho el diario y tu objetivo de tarjetas!</div>`;
  return `<div class="todo-banner"><b>Hoy te falta:</b>${wrote ? '' : ' <button class="btn btn-soft small" id="todo-j">✍️ Diario</button>'}${left ? ` <span class="muted small">${left} tarjetas para tu objetivo</span>` : ''}</div>`;
}
function renderStart(v) {
  const s = stats(), available = sessionPool({ mode: P.mode, topics: P.topics, onlyDiff: P.onlyDiff, cefr: P.cefr }).length;
  const modeBtn = (k, l) => `<button data-mode="${k}" class="${P.mode === k ? 'on' : ''}">${l}</button>`;
  v.innerHTML = `
    ${todoBanner()}
    ${routeBanner()}
    <div class="card col anim-in" style="align-items:center;text-align:center">
      <div><div style="font-size:1.8rem;font-weight:800">¿Practicamos?</div><div class="muted">Sesión nº ${state.session_count + 1}</div></div>
      ${streakBlock()}
      <div class="stats">
        ${statTile('Pendientes', s.due, '#6d5dfc')}${statTile('Difíciles', s.difficult, STATUS_COLORS.difficult)}
        ${statTile('Nuevas', s.new, STATUS_COLORS.new)}${statTile('Aprendidas', s.learned, STATUS_COLORS.learned)}
      </div>
      <div class="seg" id="mode-seg">${modeBtn('smart', '🧠 Repaso')}${modeBtn('random', '🎲 Aleatorio')}${modeBtn('topics', '🏷️ Temas')}</div>
      <div class="muted small" style="margin-top:-6px">${{ smart: 'Las tarjetas que tocan hoy según tu progreso.', random: 'Tarjetas al azar de todo el mazo.', topics: 'Solo los temas que elijas (primero las que tocan hoy).' }[P.mode]}</div>
      ${P.mode === 'topics' ? topicPickerHtml() : ''}
      <div class="seg" id="cefr-seg">${[['all', 'Todos los niveles'], ...CEFR.map(l => [l, l])].map(([k, l]) => `<button data-cefr="${k}" class="${(P.cefr || 'all') === k ? 'on' : ''}">${k === 'all' ? '📶 ' : ''}${l}</button>`).join('')}</div>
      <div class="seg" id="level-seg"><button data-level="easy" class="${P.level === 'easy' ? 'on' : ''}">😊 Fácil</button><button data-level="hard" class="${P.level !== 'easy' ? 'on' : ''}">💪 Difícil</button></div>
      <div class="muted small" style="margin-top:-6px">${P.level === 'easy' ? 'Verás huecos con el número de letras de cada palabra y algunas letras de pista.' : 'Sin pistas: escribes la respuesta completa.'}</div>
      <label class="check"><input type="checkbox" id="only-diff" ${P.onlyDiff ? 'checked' : ''}> Solo las difíciles</label>
      <div class="seg" id="size-seg">${[10, 20, 30, 50].map(n => `<button data-size="${n}" class="${P.size === n ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="muted small" style="margin-top:-8px">tarjetas por sesión · ${available} disponibles</div>
      ${available
        ? `<div class="row center"><button class="btn btn-grad btn-lg" id="start">▶ Empezar sesión</button><span class="kbd">Enter</span></div>`
        : P.mode === 'smart' && !P.onlyDiff
          ? `<div class="muted">No hay tarjetas pendientes. ¡Bien hecho!</div><button class="btn btn-soft" id="review">↻ Repasar igualmente</button>`
          : `<div class="muted">${P.mode === 'topics' && !P.topics.length ? 'Elige al menos un tema.' : 'No hay tarjetas con estos filtros.'}</div>`}
    </div>`;
  const tj = $('#todo-j', v); if (tj) tj.onclick = () => showTab('journal');
  const rb = $('#route-go', v); if (rb) rb.onclick = () => { RT.mode = 'map'; showTab('route'); };
  const rc = $('#route-cont', v); if (rc) rc.onclick = () => { RT.mode = 'unit'; RT.unit = routeCurrent().id; showTab('route'); };
  $('#mode-seg', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; P.mode = b.dataset.mode; saveSession(); renderStart(v); };
  $('#cefr-seg', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; P.cefr = b.dataset.cefr; saveSession(); renderStart(v); };
  $('#size-seg', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; P.size = +b.dataset.size; saveSession(); renderStart(v); };
  $('#only-diff', v).onchange = e => { P.onlyDiff = e.target.checked; saveSession(); renderStart(v); };
  $('#level-seg', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; P.level = b.dataset.level; saveSession(); renderStart(v); };
  if ($('#start', v)) $('#start', v).onclick = () => start(false);
  if ($('#review', v)) $('#review', v).onclick = () => start(true);
  const picker = $('#topic-picker', v);
  if (picker) picker.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.t) { const t = b.dataset.t; P.topics = P.topics.includes(t) ? P.topics.filter(x => x !== t) : [...P.topics, t]; }
    else if (b.dataset.group) {
      const g = topicGroups().find(x => x[0] === b.dataset.group)[1].map(x => x[0]);
      const allOn = g.every(t => P.topics.includes(t));
      P.topics = allOn ? P.topics.filter(t => !g.includes(t)) : [...new Set([...P.topics, ...g])];
    } else if (b.dataset.clear) P.topics = [];
    saveSession(); renderStart(v);
  };
}
function topicPickerHtml() {
  return `<div id="topic-picker" class="picker">
    ${topicGroups().map(([g, ts]) => `
      <div class="picker-group">
        <div class="row between"><b>${esc(g)}</b><button class="btn btn-ghost small" data-group="${esc(g)}">${ts.every(([t]) => P.topics.includes(t)) ? 'Quitar todos' : 'Todos'}</button></div>
        <div class="topic-chips">${ts.map(([t, n]) => { const [bg, ink] = topicColors(t); return `<button data-t="${esc(t)}" class="${P.topics.includes(t) ? 'on' : ''}" style="background:${bg};color:${ink}">${esc(shortTopic(t))} <span style="opacity:.7">${n}</span></button>`; }).join('')}</div>
      </div>`).join('')}
    ${P.topics.length ? `<button class="btn btn-ghost small" data-clear="1">Quitar selección (${P.topics.length})</button>` : ''}
  </div>`;
}
function start(reviewAnyway) {
  const queue = startSession({ mode: P.mode, topics: P.topics, onlyDiff: P.onlyDiff, cefr: P.cefr, size: P.size, reviewAnyway });
  Object.assign(P, { queue, idx: 0, ok: 0, ko: 0, almost: 0, running: true, answered: false, snapshot: null, verdict: null, streak: 0, best: 0, lastInput: '' });
  saveSession(); RENDER.practice();
}
function renderSummary(v) {
  const total = P.ok + P.ko + P.almost, pct = total ? Math.round(100 * (P.ok + P.almost / 2) / total) : 0;
  const msg = pct >= 90 ? '¡Increíble!' : pct >= 70 ? '¡Muy bien!' : pct >= 40 ? '¡Sigue así!' : 'Cada sesión cuenta';
  v.innerHTML = `
    <div class="card col anim-pop" style="align-items:center;text-align:center">
      <div style="font-size:3rem">🏆</div>
      <div style="font-size:1.8rem;font-weight:800">${msg}</div>
      <div class="ring" style="background:conic-gradient(var(--ok) ${pct * 3.6}deg, #ece9f8 0)"><div>${pct}%</div></div>
      <div class="stats">${statTile('Puntos', `${fmtN(P.ok + P.almost / 2)} / ${total}`, '#6d5dfc')}${statTile('Correctas', P.ok, '#1fb37a')}${P.almost ? statTile('Casi (½ punto)', P.almost, '#e5a00d') : ''}${statTile('Incorrectas', P.ko, '#f0506e')}${statTile('Mejor racha', P.best, '#ff9a4d')}</div>
      ${streakBlock()}
      <div class="row center">${P.route ? '<button class="btn btn-grad" id="to-route">🗺️ Volver a la unidad</button>' : ''}<button class="btn ${P.route ? 'btn-soft' : 'btn-grad'}" id="home">🏠 Volver al inicio</button><span class="kbd">Enter</span></div>
    </div>`;
  $('#home', v).onclick = backHome;
  const tr = $('#to-route', v); if (tr) tr.onclick = () => { const u = P.route; backHome(); RT.mode = 'unit'; RT.unit = u; showTab('route'); };
  syncNow(true); // session finished: good moment to sync
}
function backHome() { P.running = false; P.queue = []; P.route = null; saveSession(); RENDER.practice(); }

function renderCard(v, card) {
  const n = P.idx + 1, total = P.queue.length, [bg] = topicColors(card.topic);
  v.innerHTML = `
    <div class="row between">
      <span class="row"><span class="pill">Tarjeta ${n} de ${total}</span><button class="btn btn-ghost small" id="quit">✕ Salir</button></span>
      <span class="row"><span class="streak ${P.streak >= 2 ? '' : 'hidden'}" id="streak">🔥 ${P.streak}</span><span class="pill" id="score">${scoreText()}</span></span>
    </div>
    <div class="progress"><div style="width:${(100 * (n - 1) / total).toFixed(1)}%"></div></div>
    <div class="card anim-in" style="border-top:8px solid ${bg}">
      <div class="row between"><span class="row" style="gap:6px">${levelChip(card)}${topicChip(card.topic)}</span><span id="status-chip">${statusChip(card.status)}</span></div>
      <div class="prompt">${esc(card.es)}</div>
      <div class="row between" style="margin:-2px 0 8px">
        <div class="hint ${P.level === 'easy' ? '' : 'hidden'}" id="hint">${hintHtml(card.fr, card.id + card.fr)}</div>
        <button class="btn btn-ghost small" id="lvl">${P.level === 'easy' ? '💪 Quitar pistas' : '💡 Pistas'}</button>
      </div>
      <input id="answer" class="answer" placeholder="Escribe la traducción en francés…" autocomplete="off" autocorrect="off"
             autocapitalize="off" spellcheck="false" enterkeyhint="done" lang="${LANG}">
      <div id="feedback"></div>
      <div id="actions" class="row between actions"></div>
    </div>`;
  $('#lvl', v).onclick = () => { P.level = P.level === 'easy' ? 'hard' : 'easy'; saveSession();
    $('#hint').classList.toggle('hidden', P.level !== 'easy'); $('#lvl').textContent = P.level === 'easy' ? '💪 Quitar pistas' : '💡 Pistas'; $('#answer').focus(); };
  $('#quit', v).onclick = () => { if (confirm('¿Terminar la sesión ahora? Lo que has respondido ya está guardado.')) backHome(); };
  const inp = $('#answer', v);
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); P.answered ? nextCard() : check(); }
    else if ((e.key === 'Tab' || e.key === 'ArrowRight') && P.answered) { e.preventDefault(); nextCard(); }
    else if (e.key === 'Tab') e.preventDefault();
  });
  if (P.answered) { // restored after reload/app switch
    inp.value = P.lastInput || ''; inp.readOnly = true;
    showFeedback(card, { verdict: P.verdict, matched: card.fr }, false, true);
  } else renderActions(card);
  setTimeout(() => inp.focus({ preventScroll: true }), 0);
}
function renderActions(card) {
  const a = $('#actions'); if (!a) return;
  if (!P.answered) {
    a.innerHTML = `<span></span><span class="row"><span class="kbd">Enter</span><button class="btn btn-grad" id="check">✓ Comprobar</button></span>`;
    $('#check').onclick = check; return;
  }
  const left = [
    card.status === DIFF ? `<button class="btn btn-soft" data-mark="new">⚑ Quitar de difíciles</button>`
                         : `<button class="btn btn-diff" data-mark="difficult">⚑ Difícil</button>`,
    card.status !== LEARNED ? `<button class="btn btn-learned" data-mark="learned">✔ Ya me la sé</button>` : '',
  ].join('');
  a.innerHTML = `<span class="row">${left}</span><span class="row"><span class="kbd">Enter</span><span class="kbd">→</span><button class="btn btn-grad" id="next">Siguiente →</button></span>`;
  $('#next').onclick = nextCard;
  a.querySelectorAll('[data-mark]').forEach(b => b.onclick = () => mark(b.dataset.mark));
}
function bumpStreak(correct) {
  P.streak = correct ? P.streak + 1 : 0; P.best = Math.max(P.best, P.streak);
  if ([5, 10, 20, 30].includes(P.streak)) toast(`🔥 ¡${P.streak} seguidas!`);
  const s = $('#streak'); if (s) { s.textContent = `🔥 ${P.streak}`; s.classList.toggle('hidden', P.streak < 2); }
}
const scoreText = () => `✓ ${P.ok}${P.almost ? ` &nbsp; ≈ ${P.almost}` : ''} &nbsp; ✗ ${P.ko}${P.almost ? ` &nbsp;·&nbsp; <b>${fmtN(P.ok + P.almost / 2)} pts</b>` : ''}`;
function updateScore() { const s = $('#score'); if (s) s.innerHTML = scoreText(); }
function check() {
  const card = currentCard(), inp = $('#answer'); if (!card || P.answered || !inp) return;
  const text = inp.value || '';
  if (!text.trim()) { toast('Escribe una respuesta primero'); inp.focus(); return; }
  const before = streakInfo().today;
  const res = checkAnswer(text, card), correct = res.verdict === 'correct', almost = res.verdict === 'accents' || res.verdict === 'close';
  P.snapshot = clone(card); recordAnswer(card.id, correct ? true : almost ? 'almost' : false);
  if (correct) { P.ok++; bumpStreak(true); } else if (almost) P.almost++; else { P.ko++; bumpStreak(false); }
  Object.assign(P, { answered: true, verdict: res.verdict, lastInput: text }); saveSession();
  inp.readOnly = true; updateScore(); updateHeader();
  const now = getCard(card.id);
  if (now && now.status !== P.snapshot.status && now.status !== NEW) setTimeout(() => toast(now.status === LEARNED ? '🎉 ¡Pasa a aprendidas!' : now.status === DIFF ? '⚑ Pasa a difíciles: saldrá más a menudo' : ''), 400);
  const goal = state.settings.dailyGoal;
  if (before < goal && before + 1 >= goal) setTimeout(() => toast('🎯 ¡Objetivo diario cumplido!'), 900);
  const c = getCard(card.id);
  showFeedback(c, res);
  if (state.settings.autoSpeak) speak(isExercise(c.es) && c.note ? c.note : c.fr);
}
function showFeedback(card, res, overridden = false, quiet = false) {
  const map = {
    correct: ['fb-ok', overridden ? 'Contada como correcta' : '🎉 ¡Correcto!', 'anim-pop'],
    accents: ['fb-warn', '🟡 ¡Casi! Solo falla una tilde · ½ punto', 'anim-pop'],
    close: ['fb-warn', '🟡 ¡Casi! Hay una pequeña diferencia · ½ punto', 'anim-pop'],
    wrong: ['fb-ko', '😕 No es correcto', 'anim-shake'],
  };
  const [cls, title, anim] = map[res.verdict] || map.wrong;
  const others = (card.alt || []).filter(a => a !== card.fr);
  const sayText = isExercise(card.es) && card.note ? card.note : card.fr;
  $('#feedback').innerHTML = `
    <div class="fb ${cls} ${quiet ? '' : anim}">
      <div class="row between"><div class="t">${title}</div>${speakBtn(sayText, 'icon-btn icon-light')}</div>
      ${(() => {
        const dp = res.verdict !== 'correct' && P.lastInput ? diffPair(P.lastInput, res.matched || card.fr) : null;
        return dp ? `<div class="a">${dp.target}</div><div class="small" style="margin-top:4px">Tu respuesta: <span class="yours">${dp.user}</span></div>`
                  : `<div class="a">${esc(card.fr)}</div>${res.verdict !== 'correct' && P.lastInput ? `<div class="small" style="margin-top:4px;opacity:.85">Tu respuesta: <span class="yours">${esc(P.lastInput)}</span></div>` : ''}`;
      })()}
      ${others.length ? `<div class="small" style="opacity:.8;margin-top:4px">También válido: ${others.map(esc).join(' · ')}</div>` : ''}
      <div class="row" style="margin-top:6px;gap:4px">
        ${res.verdict !== 'correct' ? `<button class="btn btn-ghost" id="override" style="padding-left:0">👍 Mi respuesta era válida</button>` : ''}
        <button class="btn btn-ghost" id="edit-card" style="padding-left:0">✏️ Editar</button>
      </div>
    </div>
    ${litOf(card) ? `<div class="note lit-note anim-in"><span>🔤</span><span><b>Literal:</b> ${esc(litOf(card))}</span></div>` : ''}
    ${card.note ? `<div class="note anim-in"><span>💡</span><span>${esc(card.note)}</span></div>` : ''}`;
  const o = $('#override'); if (o) o.onclick = overrideCorrect;
  $('#edit-card').onclick = () => openEditor(card.id, () => showFeedback(getCard(card.id), { verdict: P.verdict }, false, true));
  const chip = $('#status-chip'); if (chip) chip.innerHTML = statusChip(card.status);
  renderActions(card);
}
function overrideCorrect() {
  const card = currentCard(); if (!card || !P.snapshot || P.verdict === 'correct') return;
  restoreCard(P.snapshot); recordAnswer(card.id, true);
  const c = getCard(card.id), user = (P.lastInput || '').trim();
  if (user && ![c.fr, ...c.alt].some(a => normalize(a) === normalize(user))) { c.alt.push(user); touch(c); save(); }
  if (P.verdict === 'accents' || P.verdict === 'close') P.almost--; else P.ko--;
  P.ok++; bumpStreak(true); P.verdict = 'correct'; saveSession(); updateScore();
  showFeedback(c, { verdict: 'correct', matched: c.fr }, true);
  $('#answer')?.focus({ preventScroll: true });
}
function mark(status) {
  const card = currentCard(); if (!card) return;
  setStatus(card.id, status); toast(`Marcada como ${LABELS[status].toLowerCase()}`);
  const c = getCard(card.id); $('#status-chip').innerHTML = statusChip(c.status); renderActions(c);
  $('#answer')?.focus({ preventScroll: true });
}
function nextCard() {
  if (!P.answered) return;
  Object.assign(P, { idx: P.idx + 1, answered: false, snapshot: null, verdict: null, lastInput: '' });
  saveSession(); RENDER.practice();
}
document.addEventListener('keydown', e => {
  if (activeTab !== 'practice' || e.repeat || document.querySelector('.modal')) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.key !== 'Enter' && e.key !== 'ArrowRight') return;
  if (e.target.tagName === 'BUTTON' && e.key === 'Enter') return; // the button handles it
  if (!P.running) { if (e.key === 'Enter' && $('#start')) { e.preventDefault(); start(false); } return; }
  if (!currentCard()) { if (e.key === 'Enter') { e.preventDefault(); backHome(); } return; }
  if (P.answered) { e.preventDefault(); nextCard(); } else if (e.key === 'Enter') $('#answer')?.focus();
});

// ------------------------------------------------------------------ LIST
const L = { q: '', status: 'all', topic: '', cefr: 'all', limit: 80, open: null };
RENDER.list = function renderList() {
  updateHeader();
  const s = stats(), v = $('#view-list');
  v.innerHTML = `
    <div class="stats">
      ${statTile('Total', s.total, '#b06ef5')}${statTile('Nuevas', s.new, STATUS_COLORS.new)}${statTile('Difíciles', s.difficult, STATUS_COLORS.difficult)}
      ${statTile('Aprendidas', s.learned, STATUS_COLORS.learned)}${statTile('Pendientes', s.due, '#6d5dfc')}
    </div>
    <div class="row" style="margin:4px 0 10px"><button class="btn btn-soft small" id="go-suggest">✨ Sugerir frases nuevas</button></div>
    <div class="toolbar">
      <input class="search" id="q" type="search" placeholder="Buscar en español, francés o tema…" value="${esc(L.q)}">
      <select class="search" id="topic-sel" style="flex:0 1 240px">
        <option value="">Todos los temas</option>
        ${topicGroups().map(([g, ts]) => `<optgroup label="${esc(g)}">${ts.map(([t, n]) => `<option value="${esc(t)}" ${L.topic === t ? 'selected' : ''}>${esc(shortTopic(t))} (${n})</option>`).join('')}</optgroup>`).join('')}
      </select>
      <div class="filters" id="filters">
        ${[['all', 'Todas'], [NEW, 'Nuevas'], [DIFF, 'Difíciles'], [LEARNED, 'Aprendidas']].map(([k, l]) => `<button data-f="${k}" class="${L.status === k ? 'on' : ''}">${l}</button>`).join('')}
        <span class="fsep"></span>${[['all', 'Todos'], ...CEFR.map(l => [l, l])].map(([k, l]) => `<button data-cefr="${k}" class="${L.cefr === k ? 'on' : ''}">${l}</button>`).join('')}
      </div>
    </div>
    <div class="muted small" id="count" style="margin:-4px 0 8px"></div>
    <div class="items" id="items"></div>
    <div class="row center" style="margin-top:12px"><button class="btn btn-soft hidden" id="more">Mostrar más</button></div>
    <details class="card" style="margin-top:16px" id="add-box">
      <summary>➕ Añadir frase manualmente</summary>
      <div class="col" style="margin-top:14px">
        <div><label class="lbl">Español</label><input class="field" id="a-es"></div>
        <div><label class="lbl">${L_().name}</label><input class="field" id="a-fr" lang="${LANG}" autocapitalize="off"></div>
        <div><label class="lbl">Alternativas (separadas por ;)</label><input class="field" id="a-alt" lang="${LANG}" autocapitalize="off"></div>
        <div><label class="lbl">Nota (opcional)</label><input class="field" id="a-note"></div>
        <div><label class="lbl">Tema (opcional)</label><input class="field" id="a-topic"></div>
        <div><button class="btn btn-grad" id="a-add">Añadir</button></div>
      </div>
    </details>`;
  $('#q', v).addEventListener('input', e => { L.q = e.target.value; L.limit = 80; renderItems(); });
  $('#topic-sel', v).onchange = e => { L.topic = e.target.value; L.limit = 80; renderItems(); };
  $('#go-suggest', v).onclick = () => showTab('suggest');
  $('#filters', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.cefr) L.cefr = b.dataset.cefr; else L.status = b.dataset.f; L.limit = 80; RENDER.list(); };
  $('#more', v).onclick = () => { L.limit += 80; renderItems(); };
  $('#a-add', v).onclick = () => {
    const es = $('#a-es').value.trim(), fr = $('#a-fr').value.trim();
    if (!es || !fr) return toast('Español y francés son obligatorios');
    if (exists(fr)) return toast('Esa frase ya está en el mazo');
    addCard({ es, fr, note: $('#a-note').value, topic: $('#a-topic').value, alt: $('#a-alt').value.split(';').map(s => s.trim()).filter(Boolean) });
    toast('Frase añadida'); RENDER.list(); $('#add-box').open = true;
  };
  $('#items', v).onclick = onItemClick;
  renderItems();
};
function filteredCards() {
  const q = normalize(L.q);
  return langCards().filter(c => (L.status === 'all' || c.status === L.status) && (!L.topic || c.topic === L.topic) && (L.cefr === 'all' || levelOf(c) === L.cefr) &&
    (!q || normalize(`${c.es} ${c.fr} ${c.topic} ${(c.alt || []).join(' ')}`).includes(q)))
    .sort((a, b) => (b.last_practiced || '').localeCompare(a.last_practiced || ''));
}
function renderItems() {
  const list = filteredCards(), shown = list.slice(0, L.limit);
  $('#count').textContent = `${list.length} ${list.length === 1 ? 'tarjeta' : 'tarjetas'}`;
  $('#items').innerHTML = shown.length ? shown.map(c => {
    const ok = fmtN(c.history.reduce((a, h) => a + pointsOf(h), 0));
    return `<div class="item" data-id="${c.id}">
      <div class="item-main" data-act="toggle">
        <div class="es">${esc(c.es)}</div><div class="fr">${esc(c.fr)}</div>${litOf(c) ? `<div class="lit">🔤 ${esc(litOf(c))}</div>` : ''}
        <div class="meta">${levelChip(c, 'font-size:.68rem;padding:2px 8px')}${topicChip(c.topic, 'font-size:.68rem;padding:2px 8px')}${statusChip(c.status, 'font-size:.68rem;padding:2px 8px')}
          <span>· ${formatDate(c.last_practiced)}</span>${c.history.length ? `<span>· ${ok}/${c.history.length} aciertos</span>` : ''}${c.note ? '<span>· 💡</span>' : ''}${c.edited ? '<span>· ✏️</span>' : ''}</div>
        ${L.open === c.id ? `<div class="xnote">${c.alt.length ? `<div><b>También:</b> ${c.alt.map(esc).join(' · ')}</div>` : ''}${c.note ? `<div>💡 ${esc(c.note)}</div>` : ''}${!c.alt.length && !c.note ? '<div class="muted">Sin notas</div>' : ''}</div>` : ''}
      </div>
      <div class="item-actions">
        ${speakBtn(isExercise(c.es) && c.note ? c.note : c.fr)}
        <button class="icon-btn" title="Editar" data-act="edit">✏️</button>
        <button class="icon-btn" title="Nueva" data-act="new">🆕</button>
        <button class="icon-btn ${c.status === DIFF ? 'flag-on' : ''}" title="${c.status === DIFF ? 'Quitar de difíciles' : 'Marcar como difícil'}" data-act="difficult">⚑</button>
        <button class="icon-btn" title="Aprendida" data-act="learned">✔</button>
        <button class="icon-btn" title="Eliminar" data-act="del">🗑</button>
      </div></div>`;
  }).join('') : '<div class="card muted" style="text-align:center">No hay frases con ese filtro.</div>';
  $('#more').classList.toggle('hidden', list.length <= L.limit);
}
function onItemClick(e) {
  const btn = e.target.closest('[data-act]'), item = e.target.closest('.item'); if (!btn || !item) return;
  const id = item.dataset.id, act = btn.dataset.act;
  if (act === 'toggle') { L.open = L.open === id ? null : id; return renderItems(); }
  if (act === 'edit') return openEditor(id, renderItems);
  if (act === 'del') { const c = getCard(id); if (c && confirm(`¿Eliminar «${c.es}»?`)) { deleteCard(id); toast('Eliminada'); RENDER.list(); } return; }
  const cur = getCard(id);
  if (act === DIFF && cur && cur.status === DIFF) { setStatus(id, NEW); toast('Quitada de difíciles'); return RENDER.list(); }
  setStatus(id, act); toast(`Marcada como ${LABELS[act].toLowerCase()}`); RENDER.list();
}

// ------------------------------------------------------------------ SUGGEST
const SG = { topics: new Set(), count: 10, results: [], title: '' };
const BANK = window.PHRASE_BANK || [];
const bankTopics = [...new Set(BANK.map(b => b.topic).filter(Boolean))].sort();
const bankRemaining = () => { const have = new Set(state.cards.map(c => normalize(c.fr))); return BANK.filter(b => !have.has(normalize(b.fr)) && (!SG.topics.size || SG.topics.has(b.topic))); };
RENDER.suggest = function renderSuggest() {
  updateHeader();
  const v = $('#view-suggest');
  if (LANG !== 'fr') {                                   // no phrase bank yet for other languages: only file import
    v.innerHTML = `<div class="card col"><div style="font-size:1.4rem;font-weight:800">📄 Importar frases (${esc(L_().name)})</div>
        <div class="muted small">Una frase por línea: <b>español ; ${esc(L_().es)} ; nota ; tema ; alternativas separadas por |</b>. Solo las dos primeras columnas son obligatorias.</div>
        <label class="btn btn-soft file-btn" style="width:fit-content">📂 Elegir archivo<input type="file" id="imp-file" accept=".txt,.csv,.tsv,text/plain,text/csv"></label></div>
      <div class="row between" style="margin:18px 0 10px" id="res-head"></div><div class="col" id="results"></div>`;
    $('#imp-file', v).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const items = parseImport(decodeFile(await f.arrayBuffer())); if (!items.length) toast(`No se encontraron frases en ${f.name}`);
        SG.results = items.map(i => ({ ...i, source: 'import' })); SG.title = `frases en ${f.name}`; renderResults(); }
      catch (err) { console.error(err); toast('No se pudo leer el archivo'); }
      e.target.value = '';
    };
    renderResults(); return;
  }
  v.innerHTML = `
    <div class="card col">
      <div style="font-size:1.4rem;font-weight:800">✨ Frases nuevas del banco</div>
      <div class="muted small" id="remaining"></div>
      <div class="topic-chips" id="topics">${bankTopics.map(t => { const [bg, ink] = topicColors(t); return `<button data-t="${esc(t)}" class="${SG.topics.has(t) ? 'on' : ''}" style="background:${bg};color:${ink}">${esc(t)}</button>`; }).join('')}</div>
      <div class="muted small">Toca los temas que quieras (ninguno = todos).</div>
      <div class="row">
        <div class="seg" id="count-seg">${[5, 10, 15, 20].map(n => `<button data-n="${n}" class="${SG.count === n ? 'on' : ''}">${n}</button>`).join('')}</div>
        <button class="btn btn-grad" id="suggest">🔀 Sugerir</button>
      </div>
    </div>
    <details class="card" style="margin-top:14px">
      <summary>📄 Importar desde archivo (CSV / TXT / Anki)</summary>
      <div class="col" style="margin-top:12px">
        <div class="muted small">Una frase por línea: <b>español ; francés ; nota ; tema ; alternativas separadas por |</b>. Solo las dos primeras columnas son obligatorias. Separador <code>;</code>, <code>,</code> o tabulador.</div>
        <label class="btn btn-soft file-btn" style="width:fit-content">📂 Elegir archivo<input type="file" id="imp-file" accept=".txt,.csv,.tsv,text/plain,text/csv"></label>
      </div>
    </details>
    <div class="row between" style="margin:18px 0 10px" id="res-head"></div>
    <div class="col" id="results"></div>`;
  $('#topics', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; const t = b.dataset.t; SG.topics.has(t) ? SG.topics.delete(t) : SG.topics.add(t); b.classList.toggle('on'); updateRemaining(); };
  $('#count-seg', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; SG.count = +b.dataset.n; v.querySelectorAll('#count-seg button').forEach(x => x.classList.toggle('on', x === b)); };
  $('#suggest', v).onclick = () => {
    const pool = shuffle(bankRemaining()).slice(0, SG.count);
    if (!pool.length) toast('Ya has añadido todas las frases de esos temas');
    SG.results = pool.map(p => ({ ...p, source: 'bank' })); SG.title = 'sugerencias del banco'; renderResults();
  };
  $('#imp-file', v).onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const items = parseImport(decodeFile(await f.arrayBuffer()));
      if (!items.length) toast(`No se encontraron frases en ${f.name}`);
      SG.results = items.map(i => ({ ...i, source: 'import' })); SG.title = `frases en ${f.name}`; renderResults();
    } catch (err) { console.error(err); toast('No se pudo leer el archivo'); }
    e.target.value = '';
  };
  updateRemaining(); renderResults();
};
function updateRemaining() {
  const el = $('#remaining'); if (!el) return;
  el.textContent = `${BANK.length} frases B2 sin conexión · te quedan ${bankRemaining().length} por añadir ${SG.topics.size ? 'en los temas elegidos' : 'en total'}`;
}
function renderResults() {
  const head = $('#res-head'), box = $('#results'); if (!head) return;
  if (!SG.results.length) { head.innerHTML = ''; box.innerHTML = ''; return; }
  head.innerHTML = `<div style="font-weight:800;font-size:1.1rem">${SG.results.length} ${esc(SG.title)}</div><button class="btn btn-soft" id="add-all">＋ Añadir todas</button>`;
  box.innerHTML = SG.results.map((it, i) => {
    const [bg] = topicColors(it.topic), have = exists(it.fr);
    return `<div class="sugg" style="border-left:8px solid ${bg}">
      <div style="min-width:0">
        <div class="es">${esc(it.es)}</div><div class="fr">${esc(it.fr)} ${speakBtn(it.fr, 'icon-btn icon-inline')}</div>
        ${it.alt?.length ? `<div class="alt">También: ${it.alt.map(esc).join(' · ')}</div>` : ''}
        ${it.note ? `<div class="n">${esc(it.note)}</div>` : ''}
        <div style="margin-top:6px">${topicChip(it.topic)}</div>
      </div>
      <button class="btn ${have ? 'btn-soft' : 'btn-grad'}" data-i="${i}" ${have ? 'disabled' : ''}>${have ? '✓ En el mazo' : '＋ Añadir'}</button>
    </div>`;
  }).join('');
  box.onclick = e => { const b = e.target.closest('button[data-i]'); if (b && !b.disabled) addResult(+b.dataset.i, b); };
  $('#add-all').onclick = () => {
    let n = 0; box.querySelectorAll('button[data-i]').forEach(b => { if (!b.disabled) { addResult(+b.dataset.i, b, true); n++; } });
    toast(n ? `${n} frases añadidas` : 'No había frases nuevas');
  };
}
function addResult(i, btn, quiet = false) {
  const it = SG.results[i];
  if (!exists(it.fr)) addCard(it); else if (!quiet) toast('Ya estaba en el mazo');
  btn.disabled = true; btn.className = 'btn btn-soft'; btn.textContent = '✓ Añadida';
  updateRemaining(); updateHeader();
}

// ------------------------------------------------------------------ ORAL (défi oral: prompt + questions + timer + recorder)
const DEFIS = window.DEFIS || [];
const O = { day: null, seconds: 180, left: 180, timer: null, running: false, recorder: null, chunks: [], audioUrl: null, words: null };
const onlyFrench = (v, what) => { v.innerHTML = `<div class="card col" style="align-items:center;text-align:center"><div style="font-size:2.2rem">🇫🇷</div><b>${what} está disponible solo en francés por ahora.</b><div class="muted small">Cambia de idioma con el botón de la bandera, arriba.</div></div>`; };
RENDER.oral = function renderOral() {
  updateHeader();
  const v = $('#view-oral');
  if (LANG !== 'fr') return onlyFrench(v, 'El reto oral');
  if (O.day == null) O.day = (DEFIS.find(d => !(state.defis[d.day] || []).length) || DEFIS[0] || {}).day;
  const d = DEFIS.find(x => x.day === O.day);
  if (!d) { v.innerHTML = '<div class="card muted">No hay retos orales todavía.</div>'; return; }
  if (!O.words || O.words.day !== d.day) O.words = { day: d.day, list: pickWords(d.topic) };
  const done = state.defis[d.day] || [];
  v.innerHTML = `
    <div class="card col">
      <div style="font-size:1.4rem;font-weight:800">🎤 Défi oral</div>
      <select class="search" id="day-sel">${DEFIS.map(x => `<option value="${x.day}" ${x.day === d.day ? 'selected' : ''}>${esc(x.title)}${(state.defis[x.day] || []).length ? ' ✓' : ''}</option>`).join('')}</select>
      <div class="prompt" style="font-size:1.35rem">${esc(d.prompt)} ${speakBtn(d.prompt, 'icon-btn icon-inline')}</div>
      <ul class="questions">${d.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ul>
      <div class="note"><span>💡</span><span>${esc(d.tip)} Habla 2–3 minutos.</span></div>
      <div>
        <div class="row between"><b>Intenta usar:</b><button class="btn btn-ghost small" id="reroll">🔀 Otras</button></div>
        <div class="word-chips">${O.words.list.map(c => `<button class="wchip" data-speak="${esc(c.fr)}" title="${esc(c.es)}">${esc(c.fr)}</button>`).join('')}</div>
        <div class="muted small">Toca una palabra para oírla.</div>
      </div>
    </div>
    <div class="card col" style="margin-top:14px;align-items:center;text-align:center">
      <div class="seg" id="dur-seg">${[120, 180].map(s => `<button data-s="${s}" class="${O.seconds === s ? 'on' : ''}">${s / 60} min</button>`).join('')}</div>
      <div class="timer" id="timer">${fmtTime(O.left)}</div>
      <div class="row center">
        <button class="btn btn-grad" id="t-start">${O.running ? '⏸ Pausa' : '▶ Empezar'}</button>
        <button class="btn btn-soft" id="t-reset">↺ Reiniciar</button>
      </div>
      <div class="row center" style="margin-top:6px">
        ${window.MediaRecorder ? `<button class="btn ${O.recorder ? 'btn-diff' : 'btn-soft'}" id="rec">${O.recorder ? '⏹ Parar grabación' : '🎙 Grabarme'}</button>` : '<span class="muted small">Tu navegador no permite grabar audio.</span>'}
      </div>
      ${O.audioUrl ? `<audio controls src="${O.audioUrl}" style="width:100%;margin-top:6px"></audio><div class="muted small">La grabación no se guarda: escúchala ahora.</div>` : ''}
      <button class="btn btn-learned" id="done" style="margin-top:8px">✔ Marcar como hecho${done.length ? ` (${done.length})` : ''}</button>
      ${done.length ? `<div class="muted small">Última vez: ${formatDate(done[done.length - 1])}</div>` : ''}
    </div>`;
  $('#day-sel', v).onchange = e => { O.day = +e.target.value; O.words = null; resetTimer(); RENDER.oral(); };
  $('#reroll', v).onclick = () => { O.words = null; RENDER.oral(); };
  $('#dur-seg', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; O.seconds = +b.dataset.s; resetTimer(); RENDER.oral(); };
  $('#t-start', v).onclick = toggleTimer;
  $('#t-reset', v).onclick = () => { resetTimer(); RENDER.oral(); };
  if ($('#rec', v)) $('#rec', v).onclick = toggleRecording;
  $('#done', v).onclick = () => {
    (state.defis[d.day] = state.defis[d.day] || []).push(todayIso()); save();
    toast('🎤 ¡Reto oral completado!'); RENDER.oral();
  };
};
function pickWords(topic) {
  const cards = state.cards.filter(c => c.topic === topic && !isExercise(c.es) && !/^(Otro )?[Ss]inónimo/.test(c.es));
  const words = shuffle(cards.filter(c => c.fr.split(' ').length <= 3 && !/[.!?…]$/.test(c.fr))).slice(0, 8);
  const expr = shuffle(cards.filter(c => c.fr.split(' ').length >= 4 && c.fr.split(' ').length <= 7 && !/[.!?…]$/.test(c.fr) && !words.includes(c))).slice(0, 3);
  return [...words, ...expr];
}
const fmtTime = s => `${Math.floor(s / 60)}:${pad(s % 60)}`;
function resetTimer() { clearInterval(O.timer); O.timer = null; O.running = false; O.left = O.seconds; }
function toggleTimer() {
  if (O.running) { clearInterval(O.timer); O.running = false; RENDER.oral(); return; }
  if (O.left <= 0) O.left = O.seconds;
  O.running = true;
  O.timer = setInterval(() => {
    O.left--; const t = $('#timer'); if (t) t.textContent = fmtTime(Math.max(0, O.left));
    if (O.left <= 0) { clearInterval(O.timer); O.running = false; navigator.vibrate?.(300); toast('⏰ ¡Tiempo!'); if (activeTab === 'oral') RENDER.oral(); }
  }, 1000);
  RENDER.oral();
}
async function toggleRecording() {
  if (O.recorder) { O.recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream); O.chunks = [];
    rec.ondataavailable = e => e.data.size && O.chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      if (O.audioUrl) URL.revokeObjectURL(O.audioUrl);
      O.audioUrl = URL.createObjectURL(new Blob(O.chunks, { type: rec.mimeType || 'audio/webm' }));
      O.recorder = null; if (activeTab === 'oral') RENDER.oral();
    };
    rec.start(); O.recorder = rec; if (!O.running) toggleTimer(); else RENDER.oral();
  } catch (e) { console.error(e); toast('No se pudo acceder al micrófono'); }
}

// ------------------------------------------------------------------ SOUNDS (pronunciation: tips + minimal pairs + speech recognition + record & compare)
const SOUNDS = window.SOUNDS || [], HOMO = window.SOUND_HOMOPHONES || {};
const SND_KEY = 'ft_sounds_v1';                       // listening-quiz stats, per device (not synced)
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const SN = { id: (SOUNDS[0] || {}).id, mode: 'listen', q: null, picked: null, round: 0, ok: 0, idx: 0,
  listening: false, heard: null, recObj: null, recorder: null, chunks: [], audioUrl: null, recTimer: null };
let sndStats = (() => { try { return JSON.parse(localStorage.getItem(SND_KEY)) || {}; } catch { return {}; } })();
const saveSnd = () => { try { localStorage.setItem(SND_KEY, JSON.stringify(sndStats)); } catch {} };
const ROUND = 10;
function sndItems(s) {
  const seen = new Set(), out = [];
  s.pairs.forEach(p => { [[p[0], p[1], p[2], p[3]], [p[2], p[3], p[0], p[1]]].forEach(([fr, es, other, otherEs]) => { if (!seen.has(fr)) { seen.add(fr); out.push({ fr, es, other, otherEs }); } }); });
  s.words.forEach(fr => { if (!seen.has(fr)) { seen.add(fr); out.push({ fr }); } });
  s.phrases.forEach(fr => out.push({ fr, phrase: true }));
  return out;
}
const sndNorm = t => normalize(t).replace(/-/g, ' ');
const sndForms = w => [w, ...(HOMO[w] || [])].map(sndNorm);
function newListenQ(s) {
  const p = s.pairs[Math.floor(Math.random() * s.pairs.length)], a = Math.random() < .5 ? 0 : 1;
  SN.q = { pair: p, answer: a }; SN.picked = null;
  speak(a ? p[2] : p[0], .85);
}
function stopSndMedia() {
  try { SN.recObj && SN.recObj.abort(); } catch {} SN.recObj = null; SN.listening = false;
  if (SN.recorder) { try { SN.recorder.stop(); } catch {} }
  clearTimeout(SN.recTimer);
}
function judgeHeard(item, alts) {
  // alts: transcripts from the recognizer, best first
  const norm = alts.map(sndNorm);
  if (item.phrase) {
    const target = sndNorm(item.fr).split(' '), said = norm[0].split(' ');
    const marks = target.map(w => said.some(x => x === w || similarity(stripAccents(x), stripAccents(w)) >= .8) ? `<mark class="ok">${esc(w)}</mark>` : `<mark class="ko">${esc(w)}</mark>`);
    const hits = marks.filter(m => m.includes('"ok"')).length;
    return { kind: hits === target.length ? 'ok' : hits >= target.length * .6 ? 'close' : 'ko', text: alts[0], detail: marks.join(' ') };
  }
  const mine = sndForms(item.fr), other = item.other ? sndForms(item.other) : [];
  const has = (forms, t) => forms.some(f => t === f || t.split(' ').includes(f));
  if (has(mine, norm[0])) return { kind: 'ok', text: alts[0] };
  if (other.length && has(other, norm[0])) return { kind: 'other', text: alts[0] };
  if (norm.slice(1).some(t => has(mine, t))) return { kind: 'close', text: alts[0] };
  return { kind: 'ko', text: alts[0] };
}
function startListening(item) {
  if (!SpeechRec) return;
  stopSndMedia();
  const r = new SpeechRec(); r.lang = 'fr-FR'; r.interimResults = false; r.maxAlternatives = 5; r.continuous = false;
  SN.recObj = r; SN.listening = true; SN.heard = null;
  r.onresult = e => {
    const res = e.results[0], alts = [...res].map(a => a.transcript.trim()).filter(Boolean);
    SN.heard = alts.length ? judgeHeard(item, alts) : { kind: 'none' };
  };
  r.onerror = e => { SN.heard = { kind: 'error', text: e.error }; };
  r.onend = () => { SN.listening = false; SN.recObj = null; if (!SN.heard) SN.heard = { kind: 'none' }; if (activeTab === 'sounds') RENDER.sounds(); };
  try { r.start(); } catch (e) { SN.listening = false; SN.heard = { kind: 'error', text: e.message }; }
  RENDER.sounds();
}
async function toggleSndRecording() {
  if (SN.recorder) { SN.recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream); SN.chunks = [];
    rec.ondataavailable = e => e.data.size && SN.chunks.push(e.data);
    rec.onstop = () => {
      clearTimeout(SN.recTimer); stream.getTracks().forEach(t => t.stop());
      if (SN.audioUrl) URL.revokeObjectURL(SN.audioUrl);
      SN.audioUrl = URL.createObjectURL(new Blob(SN.chunks, { type: rec.mimeType || 'audio/webm' }));
      SN.recorder = null; if (activeTab === 'sounds') RENDER.sounds();
    };
    rec.start(); SN.recorder = rec; SN.recTimer = setTimeout(() => rec.state === 'recording' && rec.stop(), 8000);
    RENDER.sounds();
  } catch (e) { console.error(e); toast('No se pudo acceder al micrófono'); }
}
function playModelThenMe(text) {
  if (!SN.audioUrl) return;
  const me = () => { const a = new Audio(SN.audioUrl); a.play().catch(() => {}); };
  if (!canSpeak) return me();
  let done = false; const go = () => { if (!done) { done = true; setTimeout(me, 350); } };
  speak(text, .92, go);
  setTimeout(go, 1200 + text.length * 110);              // some browsers never fire onend
}
RENDER.sounds = function renderSounds() {
  updateHeader();
  const v = $('#view-sounds');
  if (LANG !== 'fr') return onlyFrench(v, 'La sección de sonidos');
  const s = SOUNDS.find(x => x.id === SN.id) || SOUNDS[0];
  if (!s) { v.innerHTML = '<div class="card muted">No hay contenido de sonidos.</div>'; return; }
  if (SN.mode === 'listen' && !s.pairs.length) SN.mode = 'repeat';
  const items = sndItems(s); SN.idx = Math.min(SN.idx, items.length - 1);
  const item = items[SN.idx];
  const pct = id => { const t = sndStats[id]; return t && t.n ? Math.round(100 * t.ok / t.n) : null; };
  const chip = x => { const p = pct(x.id); return `<button data-s="${x.id}" class="${x.id === s.id ? 'on' : ''}">${esc(x.title)}${p != null ? ` <small>${p}%</small>` : ''}</button>`; };
  const modes = [['listen', '👂 Escucha'], ['repeat', '🗣️ Repite'], ['record', '🎙 Grábate']].filter(([m]) => m !== 'listen' || s.pairs.length);
  let body = '';
  if (SN.mode === 'listen') {
    if (SN.round >= ROUND) {
      body = `<div class="col" style="align-items:center;text-align:center">
        <div style="font-size:2.6rem">${SN.ok >= 8 ? '🏆' : SN.ok >= 6 ? '👍' : '💪'}</div>
        <div style="font-size:1.3rem;font-weight:800">${SN.ok} / ${ROUND}</div>
        <div class="muted">${SN.ok >= 8 ? '¡Ya distingues bien este sonido!' : 'Repasa el truco de arriba y vuelve a intentarlo: oír la diferencia es el primer paso.'}</div>
        <button class="btn btn-grad" id="l-again">🔁 Otra ronda</button></div>`;
    } else if (!SN.q) {
      body = `<div class="col" style="align-items:center;text-align:center">
        <div class="muted">Oirás una palabra. Elige cuál de las dos es. Rondas de ${ROUND}.</div>
        <button class="btn btn-grad" id="l-start">▶ Empezar</button></div>`;
    } else {
      const p = SN.q.pair, opts = [[p[0], p[1]], [p[2], p[3]]];
      body = `<div class="col" style="align-items:center;text-align:center">
        <div class="muted small">Pregunta ${SN.round + 1} de ${ROUND} · ✓ ${SN.ok}</div>
        <div class="row center"><button class="btn btn-soft" id="l-play">🔊 Otra vez</button><button class="btn btn-ghost" id="l-slow">🐢 Lento</button></div>
        <div class="snd-opts">${opts.map(([fr, es], i) => {
          const cls = SN.picked == null ? '' : i === SN.q.answer ? 'right' : i === SN.picked ? 'wrong' : 'dim';
          return `<button class="snd-opt ${cls}" data-o="${i}" ${SN.picked != null ? 'disabled' : ''}><b>${esc(fr)}</b><span>${esc(es)}</span></button>`; }).join('')}</div>
        ${SN.picked != null ? `
          <div class="fb ${SN.picked === SN.q.answer ? 'fb-ok' : 'fb-ko'}" style="width:100%">${SN.picked === SN.q.answer ? '✓ ¡Bien!' : `✗ Era <b>${esc(opts[SN.q.answer][0])}</b>`}</div>
          <div class="row center">${opts.map(([fr]) => `<button class="btn btn-soft small" data-speak="${esc(fr)}">🔊 ${esc(fr)}</button>`).join('')}</div>
          <div class="muted small">Escucha las dos seguidas para notar la diferencia.</div>
          <button class="btn btn-grad" id="l-next">Siguiente →</button>` : ''}
      </div>`;
    }
  } else {
    const nav = `<div class="row between"><button class="btn btn-ghost small" id="i-prev">←</button>
      <span class="muted small">${SN.idx + 1} / ${items.length}</span><button class="btn btn-ghost small" id="i-next">→</button></div>`;
    const head = `<div class="snd-word ${item.phrase ? 'phrase' : ''}">${esc(item.fr)}</div>${item.es ? `<div class="muted">${esc(item.es)}</div>` : ''}
      <div class="row center"><button class="btn btn-soft" data-speak="${esc(item.fr)}">🔊 Escuchar</button><button class="btn btn-ghost" id="i-slow">🐢 Lento</button></div>`;
    if (SN.mode === 'repeat') {
      let fb = '';
      const h = SN.heard;
      if (h) {
        if (h.kind === 'ok') fb = `<div class="fb fb-ok">✓ Se ha entendido «${esc(h.text)}»</div>${h.detail ? `<div class="snd-detail">${h.detail}</div>` : ''}`;
        else if (h.kind === 'other') fb = `<div class="fb fb-warn">Se ha entendido «<b>${esc(h.text)}</b>» (${esc(item.otherEs)}), no «${esc(item.fr)}». Repasa el truco de arriba.</div>`;
        else if (h.kind === 'close') fb = `<div class="fb fb-warn">≈ Casi: se ha entendido «${esc(h.text)}»</div>${h.detail ? `<div class="snd-detail">${h.detail}</div>` : ''}`;
        else if (h.kind === 'ko') fb = `<div class="fb fb-ko">Se ha entendido «${esc(h.text)}»</div>${h.detail ? `<div class="snd-detail">${h.detail}</div>` : ''}`;
        else if (h.kind === 'error' && /not-allowed|service-not-allowed/.test(h.text)) fb = `<div class="fb fb-ko">El navegador no ha dado permiso al micrófono o al reconocimiento de voz.</div>`;
        else if (h.kind === 'error' && /network/.test(h.text)) fb = `<div class="fb fb-ko">El reconocimiento de voz necesita conexión a internet.</div>`;
        else fb = `<div class="fb fb-warn">No se ha oído nada. Toca 🎤 y habla justo después.</div>`;
      }
      body = `${nav}<div class="col" style="align-items:center;text-align:center">${head}
        ${SpeechRec ? `<button class="btn ${SN.listening ? 'btn-diff' : 'btn-grad'} big-mic" id="i-say" ${SN.listening ? 'disabled' : ''}>${SN.listening ? '👂 Escuchando…' : '🎤 Dilo'}</button>`
          : '<div class="note"><span>ℹ️</span><span>Este navegador no tiene reconocimiento de voz. Prueba en Chrome, o usa «🎙 Grábate».</span></div>'}
        ${fb}
        </div>
        <div class="muted small" style="margin-top:10px">El reconocimiento dice qué palabra ha entendido; no puntúa tu acento. Si se equivoca con algo que te sonó bien, no te preocupes: repite 2–3 veces y fíjate en la tendencia.</div>`;
    } else {
      body = `${nav}<div class="col" style="align-items:center;text-align:center">${head}
        ${window.MediaRecorder ? `<button class="btn ${SN.recorder ? 'btn-diff' : 'btn-grad'} big-mic" id="i-rec">${SN.recorder ? '⏹ Parar' : '🎙 Grabarme'}</button>` : '<span class="muted small">Tu navegador no permite grabar audio.</span>'}
        ${SN.audioUrl && !SN.recorder ? `<div class="row center"><button class="btn btn-learned" id="i-cmp">▶ Modelo y después yo</button><button class="btn btn-soft" id="i-me">▶ Solo yo</button></div>
          <div class="muted small">Fíjate sobre todo en el sonido de esta sección. La grabación no se guarda.</div>` : ''}
      </div>`;
    }
  }
  v.innerHTML = `
    <div class="card col">
      <div style="font-size:1.4rem;font-weight:800">🗣️ Sonidos</div>
      <div class="day-chips snd-chips" id="snd-chips">${SOUNDS.map(chip).join('')}</div>
    </div>
    <details class="card gram" id="snd-tip" ${SN.tipOpen !== false ? 'open' : ''} style="margin-top:14px">
      <summary>${esc(s.title)} <span class="muted small">· ${esc(s.sub)}</span></summary>
      <div class="gram-body">${s.tip}
        ${s.pairs.length ? `<div class="snd-pairs">${s.pairs.map(p => `<span class="snd-pair"><button class="wchip" data-speak="${esc(p[0])}">${esc(p[0])}</button><span class="muted">≠</span><button class="wchip" data-speak="${esc(p[2])}">${esc(p[2])}</button></span>`).join('')}</div>
          <div class="muted small">Toca para oír cada palabra.</div>` : ''}
      </div>
    </details>
    <div class="card col" style="margin-top:14px">
      <div class="seg" id="snd-mode" style="align-self:center">${modes.map(([m, l]) => `<button data-m="${m}" class="${SN.mode === m ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${body}
    </div>`;

  $('#snd-chips', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; stopSndMedia();
    Object.assign(SN, { id: b.dataset.s, q: null, picked: null, round: 0, ok: 0, idx: 0, heard: null, audioUrl: null }); RENDER.sounds(); };
  $('#snd-tip', v).addEventListener('toggle', e => { SN.tipOpen = e.target.open; });
  $('#snd-mode', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; stopSndMedia();
    Object.assign(SN, { mode: b.dataset.m, heard: null, audioUrl: null }); RENDER.sounds(); };
  const on = (sel, fn) => { const el = $(sel, v); if (el) el.onclick = fn; };
  on('#l-start', () => { SN.round = 0; SN.ok = 0; newListenQ(s); RENDER.sounds(); });
  on('#l-again', () => { SN.round = 0; SN.ok = 0; newListenQ(s); RENDER.sounds(); });
  on('#l-play', () => speak(SN.q.answer ? SN.q.pair[2] : SN.q.pair[0], .85));
  on('#l-slow', () => speak(SN.q.answer ? SN.q.pair[2] : SN.q.pair[0], .6));
  on('#l-next', () => { SN.round++; if (SN.round < ROUND) newListenQ(s); else SN.q = null; RENDER.sounds(); });
  const opts = $('.snd-opts', v);
  if (opts) opts.onclick = e => {
    const b = e.target.closest('button[data-o]'); if (!b || SN.picked != null) return;
    SN.picked = +b.dataset.o; const right = SN.picked === SN.q.answer;
    if (right) SN.ok++;
    const t = sndStats[s.id] = sndStats[s.id] || { n: 0, ok: 0 }; t.n++; if (right) t.ok++; saveSnd();
    navigator.vibrate?.(right ? 30 : [60, 40, 60]);
    RENDER.sounds();
  };
  on('#i-prev', () => { stopSndMedia(); SN.idx = (SN.idx - 1 + items.length) % items.length; SN.heard = null; SN.audioUrl = null; RENDER.sounds(); });
  on('#i-next', () => { stopSndMedia(); SN.idx = (SN.idx + 1) % items.length; SN.heard = null; SN.audioUrl = null; RENDER.sounds(); });
  on('#i-slow', () => speak(item.fr, .6));
  on('#i-say', () => startListening(item));
  on('#i-rec', toggleSndRecording);
  on('#i-cmp', () => playModelThenMe(item.fr));
  on('#i-me', () => { if (SN.audioUrl) new Audio(SN.audioUrl).play().catch(() => {}); });
};

// ------------------------------------------------------------------ DIARY (write → copy prompt to an AI → paste the correction back → recurring mistakes)
const J_TYPES = [
  ['tildes', 'Tildes y acentos', /tilde|acento|accent/],
  ['ortografia', 'Ortografía', /ortograf|orthograph|spelling/],
  ['concordancia', 'Concordancia (género / número)', /concord|accord|genero|numero|agreement/],
  ['verbos', 'Verbos y tiempos', /verb|tiempo|conjug|temps|modo|subjun|particip/],
  ['preposiciones', 'Preposiciones', /preposic|prepos/],
  ['articulos', 'Artículos y partitivos', /articul|partitiv|article/],
  ['pronombres', 'Pronombres', /pronom/],
  ['vocabulario', 'Vocabulario', /vocab|palabra|lexic|falso amigo|faux ami/],
  ['natural', 'Expresión poco natural', /natural|expresion|idiom|estilo|registro|calco/],
  ['orden', 'Orden de palabras', /orden|ordre|order/],
  ['puntuacion', 'Puntuación', /puntuac|ponctu/],
  ['otros', 'Otros', /.*/],
];
const jTypeKey = raw => { const t = stripAccents(normalize(raw || '')); return (J_TYPES.find(([, , re]) => re.test(t)) || J_TYPES[J_TYPES.length - 1])[0]; };
const jTypeLabel = k => (J_TYPES.find(x => x[0] === k) || J_TYPES[J_TYPES.length - 1])[1];
const J = { month: null, sel: null, editing: false, pasteOpen: false, recOpen: null, reroll: {}, mood: null };
const jEntries = () => state.journal.entries;
const jKey = d => LANG === 'fr' ? d : `${LANG}:${d}`;          // French keeps the old keys (plain dates)
const jMine = k => LANG === 'fr' ? !k.includes(':') : k.startsWith(LANG + ':');
const jEntry = d => { const e = jEntries()[jKey(d)]; return e && !e.deleted ? e : null; };
const dayBefore = iso => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - 1); return isoOf(d); };
const longDate = iso => { const d = new Date(iso + 'T12:00:00'); return `${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][d.getDay()]} ${d.getDate()} de ${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][d.getMonth()]}`; };
const wordCount = t => (t.trim().match(/[\p{L}\p{N}'’-]+/gu) || []).length;
function jSave(d, patch) { const k = jKey(d), e = Object.assign({}, jEntries()[k] || {}, patch, { updated: Date.now() }); delete e.deleted; jEntries()[k] = e; save(); }
function jPrompt(text, words = []) {
  return `Soy hispanohablante y estoy aprendiendo ${L_().es} (nivel ${CEFR[0]}–${CEFR[CEFR.length - 1]}). Corrige este texto de mi diario, escrito en ${L_().es}.

Responde EXACTAMENTE con este formato, sin nada antes ni después:

=== CORREGIDO ===
(el texto completo corregido, que suene natural en ${L_().es})

=== FALLOS ===
(una línea por fallo, con este formato: original | corrección | tipo | explicación breve en español)
(tipo debe ser uno de: tildes, ortografía, concordancia, verbos, preposiciones, artículos, pronombres, vocabulario, expresión natural, orden, puntuación, otros)
(en "original" pon solo el fragmento que está mal, copiado tal cual de mi texto)

=== COMENTARIO ===
(dos o tres frases en español: qué hago bien y en qué debería fijarme)

${words.length ? `He intentado usar estas palabras: ${words.join(', ')}. Si alguna está mal usada, inclúyela en los fallos.

` : ''}Mi texto:
"""
${text.trim()}
"""`;
}
// Word-level diff between my text and the corrected one → list of {o, c} changes (used when the AI ignores the format).
function jDiff(a, b) {
  const tok = t => t.match(/[\p{L}\p{N}'’-]+|[^\s\p{L}\p{N}]/gu) || [];
  const A = tok(a), B = tok(b), n = A.length, m = B.length;
  if (!n || !m || n * m > 400000) return [];
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0, cur = null;
  const flush = () => {
    if (!cur) return;
    cur.after = A[i] || '';
    if (cur.o.length === cur.c.length && cur.o.length > 1) cur.o.forEach((w, k) => out.push({ o: [w], c: [cur.c[k]], before: k ? cur.o[k - 1] : cur.before, after: cur.o[k + 1] || cur.after }));
    else out.push(cur);
    cur = null;
  };
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { flush(); i++; j++; continue; }
    cur = cur || { o: [], c: [], before: A[i - 1] || '' };
    if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) cur.c.push(B[j++]); else cur.o.push(A[i++]);
  }
  flush();
  const join = t => t.join(' ').replace(/\s+([,.;:!?)»])/g, '$1').replace(/([(«'’])\s+/g, '$1');
  return out.map(d => {
    let o = join(d.o), c = join(d.c);
    if (!o || !c) { o = join([d.before, ...d.o].filter(Boolean)); c = join([d.before, ...d.c].filter(Boolean)); }   // pure insertion/deletion: add the previous word as context
    else if (o.length <= 3 && c.length <= 3 && /^[\p{L}]/u.test(d.after || '')) { o += ' ' + d.after; c += ' ' + d.after; }   // «la → le» says little: «la front → le front»
    return { o, c };
  }).filter(x => x.o !== x.c);
}
function jGuessType(o, c, hint) {
  if (hint) { const k = jTypeKey(hint); if (k !== 'otros') return k; }
  if (stripAccents(o.toLowerCase()) === stripAccents(c.toLowerCase())) return 'tildes';
  if (/^[\p{P}\s]+$/u.test(o + c)) return 'puntuacion';
  const strip = t => t.toLowerCase().replace(/(e|s|es|x)$/,'');
  if (o.split(' ').length === c.split(' ').length && o.split(' ').every((w, i) => strip(w) === strip(c.split(' ')[i]))) return 'concordancia';
  return 'otros';
}
function jParse(reply, original = '') {
  const loose = jParseLoose(reply, original), strict = jParseStrict(reply);
  if (!strict.ok) return loose;
  if (!strict.errors.length && strict.corrected && original) strict.errors = loose.diffErrors(strict.corrected);
  return strict;
}
function jParseLoose(reply, original) {
  // the AI answered freely: first paragraph = corrected text, bullet points = explanations
  const lines = reply.replace(/\r/g, '').split('\n').map(l => l.trim());
  const isBullet = l => /^([-*•·]|\d+[.)])\s+/.test(l);
  const bullets = lines.filter(isBullet).map(l => l.replace(/^([-*•·]|\d+[.)])\s+/, '').replace(/\*\*/g, ''));
  const paras = reply.replace(/\r/g, '').split(/\n\s*\n/).map(p => p.trim()).filter(p => p && !p.split('\n').every(isBullet));
  const corrected = (paras[0] || '').split('\n').filter(l => !isBullet(l)).join('\n').replace(/^[«"“]+|[»"”]+$/g, '').replace(/\*\*/g, '').trim();
  const diffErrors = corr => jDiff(original, corr).map(x => {
    const words = [...x.o.split(' '), ...x.c.split(' ')].filter(w => w.length > 2).map(w => w.toLowerCase());
    const b = bullets.find(t => words.some(w => t.toLowerCase().includes(w))) || '';
    const [title, ...rest] = b.split(':');
    return { o: x.o, c: x.c, t: jGuessType(x.o, x.c, rest.length ? title : ''), e: b ? (rest.length ? rest.join(':').trim() : b) : '' };
  });
  const errors = original && corrected ? diffErrors(corrected) : [];
  const comment = bullets.length ? bullets.join('\n') : paras.slice(1).join('\n\n');
  return { corrected, comment, errors, ok: !!corrected, diffErrors };
}
function jParseStrict(reply) {
  const txt = reply.replace(/\r/g, '');
  const sec = name => {
    const re = new RegExp(`^[\\s>#*=_-]*${name}[\\s*=_:#-]*$`, 'im'), m = re.exec(txt); if (!m) return null;
    const rest = txt.slice(m.index + m[0].length), next = /^[\s>#*=_-]*(CORREGIDO|FALLOS|COMENTARIO)[\s*=_:#-]*$/im.exec(rest);
    return (next ? rest.slice(0, next.index) : rest).trim();
  };
  const corrected = sec('CORREGIDO'), fallos = sec('FALLOS'), comment = sec('COMENTARIO');
  const errors = [];
  (fallos || '').split('\n').forEach(line => {
    let l = line.trim().replace(/^[-*•\d.)\s]+/, '').replace(/^\||\|$/g, '').trim();
    if (!l.includes('|') || /^[\s|:-]+$/.test(l)) return;
    const parts = l.split('|').map(x => x.trim()), unq = x => (x || '').replace(/^[«"“*]+|[»"”*]+$/g, '').trim();
    const o = unq(parts[0]), c = unq(parts[1]), t = parts[2], e = parts.slice(3).map(x => x.replace(/^\*+|\*+$/g, ''));
    if (!o || /^original$/i.test(o)) return;
    errors.push({ o, c: c || '', t: jTypeKey(t), e: e.join(' | ') });
  });
  return { corrected, comment, errors, ok: !!(corrected || errors.length) };
}
function jHighlight(text, errors) {
  // mark each "original" fragment once, in order, without overlapping
  const spans = [];
  errors.filter(x => !x.ignored && x.o).forEach(x => {
    let from = 0, i;
    while ((i = text.toLowerCase().indexOf(x.o.toLowerCase(), from)) >= 0) {
      if (!spans.some(s => i < s.end && i + x.o.length > s.start)) { spans.push({ start: i, end: i + x.o.length }); break; }
      from = i + 1;
    }
  });
  spans.sort((a, b) => a.start - b.start);
  let out = '', pos = 0;
  spans.forEach(s => { out += esc(text.slice(pos, s.start)) + `<mark class="ko">${esc(text.slice(s.start, s.end))}</mark>`; pos = s.end; });
  return (out + esc(text.slice(pos))).replace(/\n/g, '<br>');
}
function jRecurring() {
  const by = {};
  Object.entries(jEntries()).forEach(([k, e]) => {
    if (!e || e.deleted || !jMine(k)) return;
    const d = k.split(':').pop();
    (e.errors || []).forEach((x, i) => {
      if (x.ignored) return;
      const g = by[x.t] = by[x.t] || { n: 0, items: {} }; g.n++;
      const key2 = normalize(x.o) + '→' + normalize(x.c); const it = g.items[key2] = g.items[key2] || { o: x.o, c: x.c, e: x.e, n: 0, dates: [], ref: [k, i] }; it.n++; it.dates.push(d);
    });
  });
  return Object.entries(by).map(([t, g]) => ({ t, n: g.n, items: Object.values(g.items).sort((a, b) => b.n - a.n || b.dates[b.dates.length - 1].localeCompare(a.dates[a.dates.length - 1])) })).sort((a, b) => b.n - a.n);
}
function jMakeCard(x, text, all = []) {
  // use the whole sentence as context when we can find it: «Corrige: …» → corrected sentence
  const sent = (text || '').split(/(?<=[.!?…])\s+|\n+/).find(t => t.toLowerCase().includes(x.o.toLowerCase()));
  let es = `Corrige: « ${x.o} »`, fr = x.c;
  if (sent && sent.length <= 220) {
    // apply every correction of this entry that falls in the sentence, so the answer has no leftover mistakes
    fr = sent;
    [x, ...all.filter(y => y !== x && !y.ignored && y.o && y.c)].forEach(y => { const i = fr.toLowerCase().indexOf(y.o.toLowerCase()); if (i >= 0) fr = fr.slice(0, i) + y.c + fr.slice(i + y.o.length); });
    es = `Corrige: « ${sent.trim()} »`; fr = fr.trim();
  }
  if (state.cards.some(c => c.es === es)) return toast('Esa tarjeta ya existe');
  addCard({ es, fr, note: x.e ? `${x.o} → ${x.c}: ${x.e}` : `${x.o} → ${x.c}`, topic: 'Diario · mis fallos', source: 'diary' });
  toast('➕ Tarjeta creada en «Diario · mis fallos»');
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok; }
}
function jStreak() { const d = new Date(); if (!jEntry(isoOf(d))) d.setDate(d.getDate() - 1); let n = 0; while (jEntry(isoOf(d))) { n++; d.setDate(d.getDate() - 1); } return n; }
function calendarHtml() {
  const [y, m] = J.month.split('-').map(Number), first = new Date(y, m - 1, 1, 12), today = todayIso();
  const lead = (first.getDay() + 6) % 7, days = new Date(y, m, 0).getDate(), cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let d = 1; d <= days; d++) {
    const iso = `${y}-${pad(m)}-${pad(d)}`, e = jEntry(iso);
    const md = e && e.mood ? moodOf(e.mood) : null, hasText = e && e.text;
    const cls = [hasText ? (e.corrected || (e.errors || []).length ? 'done' : 'draft') : '', md ? 'mood' : '', iso === today ? 'today' : '', iso === J.sel ? 'sel' : '', iso > today ? 'future' : ''].join(' ');
    cells.push(`<button class="cal-d ${cls}" data-d="${iso}" ${iso > today ? 'disabled' : ''} ${md ? `style="background:${md[3]}"` : ''} title="${md ? md[2] : ''}">${md ? `<span class="cal-e">${md[1]}</span>` : ''}${d}</button>`);
  }
  return `<div class="cal">
    <div class="row between"><button class="btn btn-ghost small" data-mo="-1">‹</button><b>${['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][m - 1]} ${y}</b><button class="btn btn-ghost small" data-mo="1">›</button></div>
    <div class="cal-grid">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<span class="cal-h">${x}</span>`).join('')}${cells.join('')}</div>
    <div class="muted small row" style="gap:12px;flex-wrap:wrap"><span>El color es tu ánimo del día</span><span><i class="dot done"></i> corregida</span><span><i class="dot draft"></i> sin corregir</span></div>
  </div>`;
}

const MOODS = [[1, '😢', 'Muy triste', '#d9c6fb'], [2, '😕', 'Triste', '#c4d4fd'], [3, '😐', 'Normal', '#c6ebf2'], [4, '🙂', 'Contenta', '#cdeec4'], [5, '😄', 'Muy feliz', '#93dfa6']];   // purple → blue → teal → green
const moodOf = n => MOODS.find(m => m[0] === n);
function seededShuffle(arr, seed) {           // deterministic shuffle so the 3 words of a day don't change on every render
  let x = crc32(String(seed)) || 1; const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; const j = Math.abs(x) % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function jWordPool() {
  const ok = c => !isExercise(c.es) && !/^(Otro )?[Ss]inónimo/.test(c.es) && c.fr.split(' ').length <= 4 && !/[.!?…]$/.test(c.fr) && levelOf(c) !== 'C1' && c.source !== 'diary';
  const all = langCards().filter(ok);
  const learning = all.filter(c => c.status !== LEARNED && c.history.length);   // seen but not mastered yet
  return learning.length >= 9 ? learning : all;
}
function jWords(date) {
  const e = jEntries()[jKey(date)];
  if (e && Array.isArray(e.words) && e.words.length) return e.words.map(getCard).filter(Boolean);
  const pool = jWordPool(); return seededShuffle(pool, date + '|' + (J.reroll[date] || 0)).slice(0, 3);
}
function jWordUsed(card, text) {
  const t = stripAccents(normalize(text || '')); if (!t) return false;
  const words = stripAccents(normalize(card.fr)).replace(/^(le|la|les|l'|un|une|des|se|s')\s*/, '').split(/[\s']+/).filter(w => w.length > 2);
  const key = words.sort((a, b) => b.length - a.length)[0]; if (!key) return false;
  return t.includes(key.length > 5 ? key.slice(0, key.length - 2) : key);   // tolerant to conjugation / agreement endings
}
function icsReminder(time) {
  const [h, m] = time.split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1);
  const p2 = n => String(n).padStart(2, '0'), local = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(h)}${p2(m)}00`;
  const url = location.href.split('#')[0];
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//French Trainer//ES', 'BEGIN:VEVENT', `UID:french-trainer-${Date.now()}@local`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART:${local}`, 'DURATION:PT10M', 'RRULE:FREQ=DAILY',
    'SUMMARY:La Parlotte: diario y tarjetas', `DESCRIPTION:Escribe tu diario (con tus 3 palabras del día) y repasa tus tarjetas. ${url}`, `URL:${url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:La Parlotte: diario y tarjetas', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
RENDER.journal = function renderJournal() {
  updateHeader();
  const v = $('#view-journal'), today = todayIso();
  if (!J.sel) J.sel = today;
  if (!J.month) J.month = J.sel.slice(0, 7);
  const e = jEntry(J.sel), editing = J.editing || !e || !e.text;
  const curMood = (jEntry(J.sel) || {}).mood || 0;
  const words = jWords(J.sel), wtext = editing ? null : (e ? e.text : '');
  const moodHtml = `<div class="mood-row" id="j-mood">${MOODS.map(([n, em, lbl]) => `<button data-mood="${n}" class="${curMood === n ? 'on' : ''}" title="${lbl}">${em}</button>`).join('')}</div>
    <div class="muted small" style="text-align:center;margin-top:-4px">${curMood ? moodOf(curMood)[2] : '¿Cómo fue tu día?'}</div>`;
  const wordsHtml = words.length ? `<div class="j-words"><div class="row between"><b>🎯 Tus 3 palabras del día</b>${!e || !e.text ? '<button class="btn btn-ghost small" id="j-reroll">🔀 Otras</button>' : ''}</div>
    <div class="word-chips">${words.map(c => { const used = jWordUsed(c, wtext != null ? wtext : ((e && e.text) || '')); return `<button class="wchip ${used ? 'used' : ''}" data-speak="${esc(c.fr)}" title="${esc(c.es)}">${used ? '✓ ' : ''}${esc(c.fr)}</button>`; }).join('')}</div>
    <div class="muted small">${words.map(c => esc(c.es)).join(' · ')}</div></div>` : '';
  const written = Object.entries(jEntries()).filter(([k, x]) => x && !x.deleted && x.text && jMine(k)).length;
  const stale = e && e.correctedFor && e.correctedFor !== e.text;
  const errs = e ? (e.errors || []) : [];
  const rec = jRecurring();
  let entryHtml;
  if (editing) {
    entryHtml = `
      <div style="font-weight:800">${J.sel === today ? 'Hoy' : esc(longDate(J.sel))} · ¿Qué hiciste ${J.sel === today ? 'ayer' : `el ${esc(longDate(dayBefore(J.sel)))}`}?</div>
      ${moodHtml}${wordsHtml}
      <textarea class="field j-text" id="j-text" rows="9" lang="${LANG}" spellcheck="true" autocorrect="off" autocapitalize="sentences" placeholder="${esc(L_().ph)}">${esc((e && e.text) || '')}</textarea>
      <div class="accent-keys">${[...L_().keys, ...(LANG === 'fr' ? ['«', '»'] : [])].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>
      <div class="row between"><span class="muted small" id="j-wc">${wordCount((e && e.text) || '')} palabras</span>
        <span class="row">${e && e.text ? '<button class="btn btn-ghost" id="j-cancel">Cancelar</button>' : ''}<button class="btn btn-grad" id="j-save">💾 Guardar</button></span></div>
      <div class="muted small">💡 Pon el teclado en francés para que el corrector ortográfico del móvil subraye las faltas.</div>`;
  } else {
    entryHtml = `
      <div class="row between"><div style="font-weight:800">${esc(longDate(J.sel))}</div><span class="muted small">${wordCount(e.text)} palabras</span></div>
      ${moodHtml}${wordsHtml}
      <div class="j-read">${jHighlight(e.text, errs)}</div>
      <div class="row"><button class="btn btn-soft small" id="j-edit">✏️ Editar</button><button class="btn btn-ghost small" id="j-del">🗑 Borrar</button></div>
      ${stale ? '<div class="fb fb-warn">Has editado el texto después de corregirlo: vuelve a copiarlo para corregir la versión nueva.</div>' : ''}
      ${e.corrected || errs.length ? `<details class="voice-help" ${stale ? 'open' : ''}><summary>🔄 Volver a corregir</summary>` : ''}
      <div class="j-step"><b>1.</b> Copia el texto con las instrucciones y pégalo en Claude (u otra IA).
        <div class="row" style="margin-top:6px"><button class="btn btn-grad" id="j-copy">📋 Copiar para corregir</button></div>
        <details class="voice-help"><summary class="small">Ver lo que se copia</summary><textarea class="field" rows="6" readonly id="j-prompt">${esc(jPrompt(e.text, words.map(c => c.fr)))}</textarea></details></div>
      <div class="j-step"><b>2.</b> Copia la respuesta completa de la IA y pégala aquí.
        <textarea class="field" id="j-reply" rows="5" placeholder="=== CORREGIDO === …"></textarea>
        <div class="row"><button class="btn btn-soft small" id="j-paste">📥 Pegar del portapapeles</button><button class="btn btn-grad" id="j-apply">✅ Guardar corrección</button></div></div>
      ${e.corrected || errs.length ? '</details>' : ''}
      ${e.corrected || errs.length ? `
        <div class="j-corrected"><div style="font-weight:800">✅ Corregido</div>
          ${e.corrected ? `<div class="j-read ok">${esc(e.corrected).replace(/\n/g, '<br>')}</div>` : ''}
          ${e.comment ? `<div class="note"><span>💬</span><span>${esc(e.comment).replace(/\n/g, '<br>')}</span></div>` : ''}
          <div style="font-weight:800;margin-top:8px">Fallos (${errs.filter(x => !x.ignored).length})</div>
          ${errs.length ? errs.map((x, i) => `<div class="j-err ${x.ignored ? 'ign' : ''}">
              <div><mark class="ko">${esc(x.o)}</mark> → <mark class="ok">${esc(x.c)}</mark> <span class="chip j-type">${esc(jTypeLabel(x.t))}</span></div>
              ${x.e ? `<div class="small">${esc(x.e)}</div>` : ''}
              <div class="row" style="gap:6px">${x.c ? `<button class="btn btn-ghost small" data-jcard="${i}">➕ Tarjeta</button>` : ''}<button class="btn btn-ghost small" data-jign="${i}">${x.ignored ? '↩ Contar' : '🙈 Ignorar'}</button></div>
            </div>`).join('') : '<div class="muted small">¡Sin fallos! 🎉</div>'}
        </div>` : ''}`;
  }
  v.innerHTML = `
    <div class="card col">
      <div class="row between"><div style="font-size:1.4rem;font-weight:800">📓 Diario</div><span class="pill">✍️ ${jStreak()} ${jStreak() === 1 ? 'día seguido' : 'días seguidos'} · ${written} ${written === 1 ? 'entrada' : 'entradas'}</span></div>
      ${calendarHtml()}
      ${J.sel !== today ? '<button class="btn btn-soft small" id="j-today" style="align-self:flex-start">✍️ Ir a hoy</button>' : ''}
    </div>
    <div class="card col" style="margin-top:14px">${entryHtml}</div>
    <div class="card col" style="margin-top:14px">
      <div style="font-weight:800;font-size:1.1rem">📌 Fallos recurrentes</div>
      ${rec.length ? `<div class="muted small">De todas tus entradas corregidas. Toca un tipo para ver tus fallos concretos.</div>
        ${rec.map(g => `<details class="j-rec" ${J.recOpen === g.t ? 'open' : ''} data-rt="${g.t}"><summary><span>${esc(jTypeLabel(g.t))}</span><span class="rank-bar"><span style="width:${Math.round(100 * g.n / rec[0].n)}%"></span></span><b>${g.n}</b></summary>
          ${g.items.slice(0, 15).map(it => `<div class="j-err"><div><mark class="ko">${esc(it.o)}</mark> → <mark class="ok">${esc(it.c)}</mark> ${it.n > 1 ? `<b>×${it.n}</b>` : ''} <span class="muted small">${formatDate(it.dates[it.dates.length - 1])}</span></div>
            ${it.e ? `<div class="small">${esc(it.e)}</div>` : ''}${it.c ? `<button class="btn btn-ghost small" data-rcard="${esc(it.ref.join('|'))}">➕ Tarjeta</button>` : ''}</div>`).join('')}
        </details>`).join('')}` : '<div class="muted small">Aquí aparecerán tus fallos más repetidos cuando corrijas tus primeras entradas.</div>'}
    </div>`;

  v.querySelectorAll('[data-mo]').forEach(b => b.onclick = () => { const [y, m] = J.month.split('-').map(Number), d = new Date(y, m - 1 + +b.dataset.mo, 1, 12); J.month = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; RENDER.journal(); });
  v.querySelectorAll('.cal-d[data-d]').forEach(b => b.onclick = () => { J.sel = b.dataset.d; J.editing = false; J.mood = null; RENDER.journal(); });
  const tb = $('#j-today', v); if (tb) tb.onclick = () => { J.sel = today; J.month = today.slice(0, 7); J.editing = false; RENDER.journal(); };
  v.querySelectorAll('[data-mood]').forEach(b => b.onclick = () => {
    const n = +b.dataset.mood, keep = ta ? ta.value : null;
    jSave(J.sel, { mood: curMood === n ? 0 : n }); RENDER.journal();
    if (keep != null && $('#j-text')) { $('#j-text').value = keep; $('#j-text').oninput(); }
  });
  const rr = $('#j-reroll', v); if (rr) rr.onclick = () => { J.reroll[J.sel] = (J.reroll[J.sel] || 0) + 1; const keep = ta && ta.value; RENDER.journal(); if (keep != null && $('#j-text')) $('#j-text').value = keep; };
  const ta = $('#j-text', v);
  if (ta) {
    ta.oninput = () => { $('#j-wc', v).textContent = `${wordCount(ta.value)} palabras`; };
    v.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const s = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, s) + b.dataset.k + ta.value.slice(ta.selectionEnd ?? s); ta.focus(); ta.setSelectionRange(s + 1, s + 1); ta.oninput(); });
    $('#j-save', v).onclick = () => {
      const t = ta.value.replace(/\s+$/, ''); if (!t.trim()) return toast('Escribe algo primero');
      jSave(J.sel, { text: t, words: words.map(c => c.id) }); J.editing = false; toast('💾 Entrada guardada'); RENDER.journal();
    };
    const c = $('#j-cancel', v); if (c) c.onclick = () => { J.editing = false; J.mood = null; RENDER.journal(); };
  }
  const ed = $('#j-edit', v); if (ed) ed.onclick = () => { J.editing = true; RENDER.journal(); };
  const del = $('#j-del', v); if (del) del.onclick = () => { if (!confirm('¿Borrar esta entrada y su corrección?')) return; jEntries()[jKey(J.sel)] = { deleted: true, updated: Date.now() }; save(); RENDER.journal(); };
  const cp = $('#j-copy', v); if (cp) cp.onclick = async () => toast(await copyText(jPrompt(e.text, words.map(c => c.fr))) ? '📋 Copiado: pégalo en Claude' : 'No se pudo copiar: ábrelo en «Ver lo que se copia»');
  const ps = $('#j-paste', v); if (ps) ps.onclick = async () => { try { $('#j-reply', v).value = await navigator.clipboard.readText(); } catch { toast('El navegador no deja leer el portapapeles: mantén pulsado el cuadro y elige «Pegar»'); } };
  const ap = $('#j-apply', v); if (ap) ap.onclick = () => {
    const raw = ($('#j-reply', v).value || '').trim(); if (!raw) return toast('Pega primero la respuesta de la IA');
    const r = jParse(raw, e.text);
    if (!r.ok) return toast('No he podido leer la respuesta: pega el texto completo de la IA');
    jSave(J.sel, { corrected: r.corrected || '', comment: r.comment || '', errors: r.errors, correctedFor: e.text, checked: Date.now() });
    toast(`✅ Corrección guardada · ${r.errors.length} fallos`); RENDER.journal();
  };
  v.querySelectorAll('[data-jign]').forEach(b => b.onclick = () => { const list = clone(e.errors); const x = list[+b.dataset.jign]; x.ignored = !x.ignored; jSave(J.sel, { errors: list }); RENDER.journal(); });
  v.querySelectorAll('[data-jcard]').forEach(b => b.onclick = () => jMakeCard(e.errors[+b.dataset.jcard], e.text, e.errors));
  v.querySelectorAll('[data-rcard]').forEach(b => b.onclick = () => { const [d, i] = b.dataset.rcard.split('|'); const x = (jEntries()[d].errors || [])[+i]; if (x) jMakeCard(x, jEntries()[d].text, jEntries()[d].errors || []); });
  v.querySelectorAll('details.j-rec').forEach(d => d.addEventListener('toggle', () => { if (d.open) J.recOpen = d.dataset.rt; }));
};

// ------------------------------------------------------------------ TCF (tout public: 3 pruebas obligatorias en QCM)
const TCFD = window.TCF || { co: [], st: [], ce: [] };
const TCF_KEY = 'ft_tcf_v1';
let tcfStats = (() => { try { return JSON.parse(localStorage.getItem(TCF_KEY)) || {}; } catch { return {}; } })();
const saveTcf = () => { try { localStorage.setItem(TCF_KEY, JSON.stringify(tcfStats)); } catch {} };
const TCF_SECS = {
  co: { name: 'Compréhension orale', es: 'Comprensión oral', ico: '🎧', real: '29 preguntas · 25 min', sim: 12, min: 12 },
  st: { name: 'Maîtrise des structures de la langue', es: 'Estructuras de la lengua', ico: '🧩', real: '18 preguntas · 15 min', sim: 12, min: 10 },
  ce: { name: 'Compréhension écrite', es: 'Comprensión escrita', ico: '📄', real: '29 preguntas · 45 min', sim: 12, min: 18 },
};
const TCF_LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const T = { mode: 'home', view: 'practice', form: null, goalOnly: false, sec: null, queue: [], idx: 0, picked: null, opts: null, answers: [], plays: 0, timer: null, left: 0, simSecs: [], simRes: {} };
// «¿Dónde fallamos?»: the same tags are used for the app's structure questions and for results logged by hand
const TCF_TAGS = {
  co: { num: 'Números, horas y fechas', det: 'Detalles concretos', gen: 'Idea general', int: 'Intención u opinión del hablante', spd: 'Velocidad o acento', lex: 'Vocabulario', opt: 'Opciones muy parecidas' },
  st: { verbos: 'Tiempos verbales y «si»', subj: 'Subjuntivo', pron: 'Pronombres (en, y, le…)', rel: 'Relativos (qui, que, dont, lequel…)', det: 'Artículos y determinantes', prep: 'Preposiciones', conn: 'Conectores', acc: 'Concordancia del participio', neg: 'Negación', synt: 'Estructuras avanzadas (inversión, ne explétif…)', lex: 'Vocabulario y registro' },
  ce: { lex: 'Vocabulario', main: 'Idea principal', det: 'Detalles concretos', inf: 'Inferencia u opinión del autor', long: 'Textos largos', time: 'Me faltó tiempo' },
};
const TCF_LINKS = {
  co: [['Ejemplos oficiales (FEI)', 'https://www.france-education-international.fr/test/exemples-epreuves-tcf'], ['TV5Monde · TCF', 'https://apprendre.tv5monde.com/fr/tcf'], ['RFI Français facile', 'https://francaisfacile.rfi.fr/fr']],
  st: [['Ejemplos oficiales (FEI)', 'https://www.france-education-international.fr/test/exemples-epreuves-tcf']],
  ce: [['Ejemplos oficiales (FEI)', 'https://www.france-education-international.fr/test/exemples-epreuves-tcf'], ['TV5Monde · TCF', 'https://apprendre.tv5monde.com/fr/tcf']],
};
const TCF_SRC = { fei: 'Ejemplos oficiales (FEI)', tv5: 'TV5Monde', app: 'La Parlotte', book: 'Libro o manual', exam: 'Examen real', other: 'Otro' };
const TCF_DEV = (() => { try { let d = localStorage.getItem('ft_dev_v1'); if (!d) { d = uid(); localStorage.setItem('ft_dev_v1', d); } return d; } catch { return 'dev'; } })();
// all devices summed per date: { '2026-12-27': { co: { B2: [n, ok, nNew, okNew] } } }
function tcfDays() {
  const out = {};
  for (const [k, e] of Object.entries(state.tcf.days)) {
    const d = k.split('|')[0], o = out[d] = out[d] || {};
    for (const sec of ['co', 'st', 'ce']) for (const [l, c] of Object.entries(e[sec] || {})) { const t = (o[sec] = o[sec] || {})[l] = o[sec][l] || [0, 0, 0, 0]; c.forEach((x, i) => t[i] += x); }
  }
  return out;
}
const tcfSum = (o, lvls) => Object.entries(o || {}).filter(([l]) => !lvls || lvls.includes(l)).reduce((t, [, c]) => t.map((x, i) => x + c[i]), [0, 0, 0, 0]);
// indicative level from recent answers: climb A1 → C2 while each level with ≥ 3 answers stays at ≥ 60 %
function tcfEstimate(byLvl) {
  let best = null;
  for (const l of TCF_LV) { const c = byLvl[l]; if (!c || c[0] < 3) continue; if (c[1] / c[0] >= 0.6) best = l; else break; }
  return best;
}
const TCF_COL = { co: '#7c6cf2', st: '#e0609b', ce: '#1fa39b' };
const tcfPtsLevel = p => p <= 100 ? 'A1 no alcanzado' : TCF_LV[Math.min(5, Math.floor(p / 100) - 1)] || 'A1';
const tcfGoalPts = l => (TCF_LV.indexOf(l) + 1) * 100;
const tcfLog = () => Object.entries(state.tcf.log).filter(([, e]) => e && !e.deleted).map(([id, e]) => Object.assign({ id }, e)).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (a.updated || 0) - (b.updated || 0));
const tcfGoalLevels = () => { const g = state.tcf.goal, a = TCF_LV.indexOf(g.main), b = Math.max(a, TCF_LV.indexOf(g.stretch)); return TCF_LV.slice(a, b + 1); };
// app simulations saved before the progress log existed → move them into the (synced) log once
setTimeout(() => { if (!(tcfStats.sims && tcfStats.sims.length && !tcfStats.migrated)) return;
  tcfStats.sims.forEach((e, k) => { const s = {}; ['co', 'st', 'ce'].forEach(x => { if (e[x]) s[x] = { ok: e[x][0], n: e[x][1], lvl: e[x][2] }; });
    state.tcf.log['app' + k + uid()] = { d: e.date, src: 'app', s, tags: [], note: 'Mini simulacro', updated: Date.now() }; });
  tcfStats.migrated = true; saveTcf(); save();
}, 0);
function tcfPick(sec, n) {
  // like the real test: questions get harder (A1 → C2); a few of each level, shuffled inside each level
  const by = TCF_LV.map(l => shuffle(TCFD[sec].map((x, i) => ({ x, i })).filter(o => o.x.lvl === l)));
  if (!n || n >= TCFD[sec].length) return by.flat().map(o => o.i);
  const out = []; let k = 0;
  while (out.length < n && by.some(b => b.length)) { const b = by[k % by.length]; if (b.length) out.push(b.shift()); k++; }
  return out.sort((a, b) => TCF_LV.indexOf(a.x.lvl) - TCF_LV.indexOf(b.x.lvl)).map(o => o.i);
}
function tcfVoices() {
  const vs = canSpeak ? speechSynthesis.getVoices().filter(v => /^fr/i.test(v.lang)).sort((a, b) => voiceScore(b) - voiceScore(a)) : [];
  const a = vs[0] || null, b = vs.find(v => v !== a && v.name.split(' ')[0] !== (a && a.name.split(' ')[0])) || vs[1] || a;
  return { A: a, B: b, N: a };
}
function tcfPlay(lines, rate = 0.95) {
  if (!canSpeak) return toast('Este navegador no puede leer en voz alta');
  const v = tcfVoices(); speechSynthesis.cancel();
  setTimeout(() => lines.forEach(([who, txt]) => {
    const u = new SpeechSynthesisUtterance(txt), voice = v[who] || v.A;
    u.lang = voice ? voice.lang : 'fr-FR'; if (voice) u.voice = voice; u.rate = rate; speechSynthesis.speak(u);
  }), 120);
}
function tcfStart(mode, sec, goalOnly = false) {
  clearInterval(T.timer); speechSynthesis && speechSynthesis.cancel();
  Object.assign(T, { mode, sec, goalOnly, idx: 0, picked: null, opts: null, answers: [], plays: 0 });
  if (mode === 'train') { const lv = tcfGoalLevels(); T.queue = tcfPick(sec).filter(i => !goalOnly || lv.includes(TCFD[sec][i].lvl)); }
  if (mode === 'sim') { T.simSecs = ['co', 'st', 'ce']; T.simRes = {}; tcfSimSection(); return; }
  RENDER.tcf();
}
function tcfSimSection() {
  T.sec = T.simSecs.shift(); T.queue = tcfPick(T.sec, TCF_SECS[T.sec].sim); T.idx = 0; T.answers = []; T.picked = null; T.opts = null; T.plays = 0;
  T.left = TCF_SECS[T.sec].min * 60; clearInterval(T.timer);
  T.timer = setInterval(() => {
    T.left--; const el = $('#tcf-time'); if (el) el.textContent = fmtTime(Math.max(0, T.left));
    if (T.left <= 0) { clearInterval(T.timer); toast('⏰ Tiempo agotado en esta prueba'); tcfEndSimSection(); }
  }, 1000);
  RENDER.tcf();
}
function tcfEndSimSection() {
  clearInterval(T.timer); speechSynthesis && speechSynthesis.cancel();
  T.simRes[T.sec] = T.queue.map((qi, k) => ({ qi, ok: T.answers[k] === true }));
  if (T.simSecs.length) tcfSimSection(); else { T.mode = 'simEnd'; tcfSaveSim(); RENDER.tcf(); }
}
function tcfLevel(res, sec) {
  // indicative only: highest level reached while keeping ≥ 50 % at that level and all lower ones
  let best = 'A1 no alcanzado';
  for (const l of TCF_LV) {
    const items = res.filter(r => TCFD[sec][r.qi].lvl === l); if (!items.length) continue;
    if (items.filter(r => r.ok).length / items.length >= 0.5) best = l; else break;
  }
  return best;
}
function tcfSaveSim() {
  const entry = { date: todayIso() };
  for (const s of Object.keys(T.simRes)) { const r = T.simRes[s]; entry[s] = [r.filter(x => x.ok).length, r.length, tcfLevel(r, s)]; }
  const sx = {}; ['co', 'st', 'ce'].forEach(x => { if (entry[x]) sx[x] = { ok: entry[x][0], n: entry[x][1], lvl: entry[x][2] }; });
  const tags = [...new Set(Object.entries(T.simRes).flatMap(([x, r]) => r.filter(o => !o.ok && TCFD[x][o.qi].tp).map(o => x + '.' + TCFD[x][o.qi].tp)))];
  state.tcf.log[uid() + uid()] = { d: entry.date, src: 'app', s: sx, tags, note: 'Mini simulacro', updated: Date.now() }; save();
}
function tcfAnswer(opt) {
  if (T.picked != null) return;
  const item = TCFD[T.sec][T.queue[T.idx]], ok = opt === item.o[0];
  T.picked = opt; T.answers[T.idx] = ok;
  const st = tcfStats[T.sec] = tcfStats[T.sec] || { n: 0, ok: 0 }; st.n++; if (ok) st.ok++;
  const bump = (o, k) => { const t = o[k] = o[k] || { n: 0, ok: 0 }; t.n++; if (ok) t.ok++; };
  bump((tcfStats.lv = tcfStats.lv || {})[T.sec] = tcfStats.lv[T.sec] || {}, item.lvl);
  if (item.tp) bump(tcfStats.tp = tcfStats.tp || {}, T.sec + '.' + item.tp);
  // daily score (synced): [answered, correct, answered first time, correct first time] per section and level
  const seen = tcfStats.seen = tcfStats.seen || {}, qk = T.sec + T.queue[T.idx], fresh = !seen[qk]; seen[qk] = 1;
  const day = state.tcf.days[todayIso() + '|' + TCF_DEV] = state.tcf.days[todayIso() + '|' + TCF_DEV] || {};
  const cell = (day[T.sec] = day[T.sec] || {})[item.lvl] = day[T.sec][item.lvl] || [0, 0, 0, 0];
  cell[0]++; if (ok) cell[1]++; if (fresh) { cell[2]++; if (ok) cell[3]++; }
  day.updated = Date.now(); save();
  saveTcf();
  if (T.mode === 'sim') { tcfNext(); return; }
  navigator.vibrate?.(ok ? 30 : [60, 40, 60]); RENDER.tcf();
}
function tcfNext() {
  T.idx++; T.picked = null; T.opts = null; T.plays = 0; speechSynthesis && speechSynthesis.cancel();
  if (T.idx >= T.queue.length) { if (T.mode === 'sim') return tcfEndSimSection(); T.mode = 'trainEnd'; }
  RENDER.tcf();
}
RENDER.tcf = function renderTcf() {
  updateHeader();
  const v = $('#view-tcf');
  if (LANG !== 'fr') return onlyFrench(v, 'La preparación del TCF');
  if (T.mode === 'home') return T.view === 'progress' ? tcfProgress(v) : tcfPractice(v);
  if (T.mode === 'trainEnd' || T.mode === 'simEnd') {
    const blocks = T.mode === 'simEnd' ? Object.entries(T.simRes) : [[T.sec, T.queue.map((qi, k) => ({ qi, ok: T.answers[k] === true }))]];
    v.innerHTML = `<div class="card col" style="align-items:center;text-align:center"><div style="font-size:2.4rem">🎓</div><b style="font-size:1.3rem">${T.mode === 'simEnd' ? 'Resultado del simulacro' : 'Fin del entrenamiento'}</b></div>
      ${blocks.map(([s, r]) => `<div class="card col" style="margin-top:12px">
        <div class="row between"><b>${TCF_SECS[s].ico} ${esc(TCF_SECS[s].name)}</b><b>${r.filter(x => x.ok).length} / ${r.length}</b></div>
        <div class="muted small">Nivel orientativo: <b>${tcfLevel(r, s)}</b></div>
        <details class="voice-help"><summary class="small">Ver preguntas</summary>${r.map(x => { const it = TCFD[s][x.qi]; return `<div class="j-err"><div>${x.ok ? '✅' : '❌'} <span class="chip lvl lvl-${it.lvl}" style="font-size:.65rem;padding:1px 6px">${it.lvl}</span> ${esc(it.q)}</div><div class="small">Correcta: <b>${esc(it.o[0])}</b>${it.e ? ` · ${esc(it.e)}` : ''}</div>${it.lines ? `<div class="small muted">« ${esc(it.lines.map(l => l[1]).join(' — '))} »</div>` : ''}</div>`; }).join('')}</details>
      </div>`).join('')}
      <div class="row center" style="margin-top:12px"><button class="btn btn-grad" id="tcf-home">← Volver al TCF</button></div>`;
    $('#tcf-home', v).onclick = () => { T.mode = 'home'; RENDER.tcf(); };
    return;
  }
  const item = TCFD[T.sec][T.queue[T.idx]], s = TCF_SECS[T.sec], sim = T.mode === 'sim';
  if (!T.opts) T.opts = shuffle([...item.o]);
  const answered = T.picked != null;
  v.innerHTML = `
    <div class="row between" style="margin-bottom:8px"><span class="pill">${s.ico} ${T.idx + 1} / ${T.queue.length}</span>
      ${sim ? `<span class="pill">⏱️ <span id="tcf-time">${fmtTime(Math.max(0, T.left))}</span></span>` : ''}<button class="btn btn-ghost small" id="tcf-quit">✕ Salir</button></div>
    <div class="progress"><div style="width:${Math.round(100 * T.idx / T.queue.length)}%"></div></div>
    <div class="card col" style="margin-top:10px">
      <div class="row" style="gap:6px"><span class="chip lvl lvl-${item.lvl}">${item.lvl}</span><span class="muted small">${esc(s.name)}</span></div>
      ${item.lines ? `<div class="row center" style="margin:6px 0"><button class="btn btn-grad big-mic" id="tcf-play" ${sim && T.plays >= 1 ? 'disabled' : ''}>${sim && T.plays >= 1 ? '🔇 Ya escuchado' : '▶ Escuchar'}</button>${!sim ? '<button class="btn btn-ghost" id="tcf-slow">🐢 Lento</button>' : ''}</div>
        ${answered ? `<div class="tcf-text">${item.lines.map(([w, t]) => `<div>${w === 'N' ? '' : `<b>${w === 'A' ? '—' : '—'}</b> `}${esc(t)}</div>`).join('')}</div>` : `<div class="muted small" style="text-align:center">${sim ? 'Solo puedes escucharlo una vez.' : 'Escucha y elige la respuesta. La transcripción aparece al responder.'}</div>`}` : ''}
      ${item.text ? `<div class="tcf-text">${esc(item.text).replace(/\n/g, '<br>')}</div>` : ''}
      <div class="tcf-q">${esc(item.q).replace('____', '<span class="gx-blank">____</span>')}</div>
      <div class="tcf-opts">${T.opts.map((o, k) => { const cls = !answered || sim ? '' : o === item.o[0] ? 'right' : o === T.picked ? 'wrong' : 'dim'; return `<button class="tcf-opt ${cls}" data-o="${k}" ${answered ? 'disabled' : ''}><b>${'ABCD'[k]}</b> ${esc(o)}</button>`; }).join('')}</div>
      ${answered && !sim ? `<div class="fb ${T.picked === item.o[0] ? 'fb-ok' : 'fb-ko'}">${T.picked === item.o[0] ? '✓ ¡Correcto!' : `✗ La respuesta correcta es: <b>${esc(item.o[0])}</b>`}${item.e ? `<div class="small" style="margin-top:4px">💡 ${esc(item.e)}</div>` : ''}</div>
        <button class="btn btn-grad" id="tcf-next" style="align-self:flex-end">Siguiente →</button>` : ''}
      ${sim ? '<button class="btn btn-ghost small" id="tcf-skip" style="align-self:flex-end">Saltar →</button>' : ''}
    </div>`;
  $('#tcf-quit', v).onclick = () => { if (sim && !confirm('¿Salir del simulacro? Se perderá el resultado.')) return; clearInterval(T.timer); speechSynthesis && speechSynthesis.cancel(); T.mode = 'home'; RENDER.tcf(); };
  const pl = $('#tcf-play', v); if (pl) pl.onclick = () => { T.plays++; tcfPlay(item.lines); if (sim) { pl.disabled = true; pl.textContent = '🔊 Escuchando…'; } };
  const sl = $('#tcf-slow', v); if (sl) sl.onclick = () => tcfPlay(item.lines, 0.75);
  v.querySelectorAll('.tcf-opt').forEach(b => b.onclick = () => tcfAnswer(T.opts[+b.dataset.o]));
  const nx = $('#tcf-next', v); if (nx) nx.onclick = tcfNext;
  const sk = $('#tcf-skip', v); if (sk) sk.onclick = () => { T.answers[T.idx] = false; tcfNext(); };
};

const tcfSegHtml = () => `<div class="row center" style="margin-bottom:12px"><div class="seg" id="tcf-seg">${[['practice', '✏️ Practicar'], ['progress', '📈 Mi progreso']].map(([k, l]) => `<button data-tv="${k}" class="${T.view === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;
function tcfBindSeg(v) { $('#tcf-seg', v).onclick = e => { const b = e.target.closest('button'); if (b) { T.view = b.dataset.tv; T.form = null; RENDER.tcf(); window.scrollTo({ top: 0 }); } }; }
const tcfLinkHtml = ([t, u]) => `<a class="tcf-link" href="${u}" target="_blank" rel="noopener">${esc(t)} ↗</a>`;
function tcfPractice(v) {
  const pct = s => { const t = tcfStats[s]; return t && t.n ? `${Math.round(100 * t.ok / t.n)} % de aciertos (${t.n})` : 'sin empezar'; };
  const lv = tcfGoalLevels(), lvTxt = lv.length > 1 ? `${lv[0]}–${lv[lv.length - 1]}` : lv[0];
  const sims = tcfLog().filter(e => e.src === 'app').slice(-3).reverse();
  v.innerHTML = tcfSegHtml() + `
    <div class="card col">
      <div style="font-size:1.4rem;font-weight:800">🎓 TCF tout public</div>
      <div class="muted small">Las 3 pruebas obligatorias son tipo test (4 opciones, una correcta) y van de menos a más difícil (A1 → C2). Formato oficial: comprensión oral 29 preguntas en 25 min, estructuras 18 en 15 min y comprensión escrita 29 en 45 min.</div>
    </div>
    ${Object.entries(TCF_SECS).map(([k, s]) => { const nGoal = TCFD[k].filter(x => lv.includes(x.lvl)).length; return `
      <div class="card col tcf-sec" style="margin-top:12px">
        <div class="row between"><b>${s.ico} ${esc(s.name)}</b><span class="muted small">${TCFD[k].length} preguntas</span></div>
        <div class="muted small">${esc(s.es)} · examen real: ${s.real} · ${pct(k)}</div>
        <div class="row wrap" style="gap:8px">
          <button class="btn btn-soft small" data-train="${k}">✏️ Entrenar todo</button>
          ${nGoal ? `<button class="btn btn-soft small" data-goal="${k}">🎯 Solo ${lvTxt} (${nGoal})</button>` : ''}
        </div>
        <div class="tcf-links"><span class="muted small">Practicar fuera:</span> ${TCF_LINKS[k].map(tcfLinkHtml).join('')}${k === 'st' ? '<button class="tcf-link" data-gram="1">📖 Gramática de la app</button>' : ''}</div>
      </div>`; }).join('')}
    <div class="card col" style="margin-top:12px">
      <b>⏱️ Mini simulacro</b>
      <div class="muted small">Las 3 pruebas seguidas, en el orden del examen, con tiempo y sin ver las respuestas hasta el final: 12 preguntas de comprensión oral (12 min), 12 de estructuras (10 min) y 12 de comprensión escrita (18 min). Los audios se escuchan una sola vez, como en el examen. El resultado se guarda solo en «Mi progreso».</div>
      <button class="btn btn-grad" id="tcf-sim" style="align-self:flex-start">▶ Empezar simulacro</button>
      ${sims.length ? `<div class="tcf-hist">${sims.map(e => `<div class="row between small"><span>${formatDate(e.d)}</span><span>${['co', 'st', 'ce'].map(x => e.s[x] ? `${TCF_SECS[x].ico} ${e.s[x].ok}/${e.s[x].n}${e.s[x].lvl ? ` (${e.s[x].lvl})` : ''}` : '').filter(Boolean).join(' · ')}</span></div>`).join('')}</div>` : ''}
    </div>
    <div class="card col" style="margin-top:12px">
      <b>📚 Documentos oficiales</b>
      <div class="muted small">Presentación del TCF tout public y manual del candidato, con más ejemplos y sus soluciones.</div>
      <div class="tcf-links">${tcfLinkHtml(['TCF tout public (FEI)', 'https://www.france-education-international.fr/test/tcf-tout-public'])}</div>
    </div>
    <div class="muted small" style="margin:10px 4px">Las preguntas de la app están redactadas para entrenar (no son del examen oficial). El nivel que se muestra es orientativo: el TCF real da una puntuación de 100 a 699 con su propio baremo.</div>`;
  tcfBindSeg(v);
  v.querySelectorAll('[data-train]').forEach(b => b.onclick = () => tcfStart('train', b.dataset.train));
  v.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => tcfStart('train', b.dataset.goal, true));
  const g = $('[data-gram]', v); if (g) g.onclick = () => showTab('grammar');
  $('#tcf-sim', v).onclick = () => { if (confirm('El simulacro dura unos 40 minutos. ¿Empezamos?')) tcfStart('sim'); };
}
// small SVG line chart: one line per section; x = entry order, optional dashed goal lines
function tcfChart(rows, { min, max, lines = [], fmt = y => y, ticks = null }) {
  const W = 320, H = 150, L = 34, R = 8, Tp = 10, B = 22, n = rows.length;
  const x = i => n < 2 ? (L + W - R) / 2 : L + i * (W - L - R) / (n - 1), y = val => Tp + (H - Tp - B) * (1 - (val - min) / (max - min));
  let g = '';
  for (const t of ticks || [min, (min + max) / 2, max]) g += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#eeeaf8"/><text x="${L - 4}" y="${y(t) + 3}" text-anchor="end" font-size="9" fill="#9a94b8">${fmt(t)}</text>`;
  for (const [val, lab, col] of lines) g += `<line x1="${L}" x2="${W - R}" y1="${y(val)}" y2="${y(val)}" stroke="${col}" stroke-dasharray="4 3" stroke-width="1.4"/><text x="${W - R}" y="${y(val) - 3}" text-anchor="end" font-size="9" font-weight="700" fill="${col}">${lab}</text>`;
  for (const sec of ['co', 'st', 'ce']) {
    const pts = rows.map((r, i) => r[sec] == null ? null : [x(i), y(Math.max(min, Math.min(max, r[sec])))]).filter(Boolean);
    if (!pts.length) continue;
    if (pts.length > 1) g += `<polyline fill="none" stroke="${TCF_COL[sec]}" stroke-width="2.2" stroke-linejoin="round" points="${pts.map(p => p.join(',')).join(' ')}"/>`;
    g += pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.4" fill="${TCF_COL[sec]}"/>`).join('');
  }
  if (n) g += `<text x="${L}" y="${H - 6}" font-size="9" fill="#9a94b8">${esc(formatDate(rows[0].d))}</text>` + (n > 1 ? `<text x="${W - R}" y="${H - 6}" text-anchor="end" font-size="9" fill="#9a94b8">${esc(formatDate(rows[n - 1].d))}</text>` : '');
  return `<svg viewBox="0 0 ${W} ${H}" class="tcf-chart" role="img">${g}</svg>`;
}
const tcfLegend = () => `<div class="row wrap small" style="gap:10px">${['co', 'st', 'ce'].map(x => `<span><i class="tcf-dot" style="background:${TCF_COL[x]}"></i>${TCF_SECS[x].es}</span>`).join('')}</div>`;
const tcfBar = (label, pct, sub, hi) => `<div class="tcf-bar${hi ? ' hi' : ''}"><div class="row between small"><span>${label}</span><b>${sub}</b></div><div class="tcf-bar-t"><div style="width:${Math.max(3, pct)}%;background:${pct >= 70 ? '#34c38f' : pct >= 50 ? '#f5b041' : '#ef6b6b'}"></div></div></div>`;
function tcfProgress(v) {
  const log = tcfLog(), goal = state.tcf.goal, glv = tcfGoalLevels();
  if (T.form) return tcfForm(v);
  // charts
  const pctRows = log.filter(e => ['co', 'st', 'ce'].some(x => e.s[x] && e.s[x].n)).map(e => { const r = { d: e.d }; ['co', 'st', 'ce'].forEach(x => { const t = e.s[x]; if (t && t.n) r[x] = Math.round(100 * t.ok / t.n); }); return r; });
  const ptsRows = log.filter(e => ['co', 'st', 'ce'].some(x => e.s[x] && e.s[x].pts)).map(e => { const r = { d: e.d }; ['co', 'st', 'ce'].forEach(x => { const t = e.s[x]; if (t && t.pts) r[x] = t.pts; }); return r; });
  const gl = [[tcfGoalPts(goal.main), `${goal.main} · ${tcfGoalPts(goal.main)}`, '#2f55c4']]; if (goal.stretch !== goal.main) gl.push([tcfGoalPts(goal.stretch), `${goal.stretch} · ${tcfGoalPts(goal.stretch)}`, '#b0428c']);
  // where we fail: tags from the last 10 entries
  const recent = log.slice(-10), tagCount = {};
  recent.forEach(e => (e.tags || []).forEach(t => tagCount[t] = (tagCount[t] || 0) + 1));
  const tagList = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const tagLabel = t => { const [sec, k] = t.split('.'); return `${TCF_SECS[sec] ? TCF_SECS[sec].ico : ''} ${esc((TCF_TAGS[sec] || {})[k] || k)}`; };
  const topics = Object.entries(tcfStats.tp || {}).filter(([, t]) => t.n >= 2).map(([k, t]) => [k, t, Math.round(100 * t.ok / t.n)]).sort((a, b) => a[2] - b[2]);
  const lvStats = tcfStats.lv || {};
  const days = tcfDays(), dates = Object.keys(days).sort(), today = todayIso();
  const since = isoOf(new Date(Date.now() - 13 * 864e5)), win = {};   // last 14 days, summed per section and level
  dates.filter(d => d >= since).forEach(d => ['co', 'st', 'ce'].forEach(x => Object.entries(days[d][x] || {}).forEach(([l, c]) => { const t = (win[x] = win[x] || {})[l] = win[x][l] || [0, 0, 0, 0]; c.forEach((y, i) => t[i] += y); })));
  const pc = c => c[0] ? Math.round(100 * c[1] / c[0]) : null;
  const status = (x, l) => { const c = (win[x] || {})[l] || [0, 0]; if (c[0] < 5) return `<span class="muted">${l}: pocas preguntas aún</span>`; const p = pc(c); return `${p >= 70 ? '✅' : p >= 50 ? '🟠' : '🔴'} ${l}: <b>${p} %</b> <span class="muted">(${c[1]}/${c[0]})</span>`; };
  const todayT = ['co', 'st', 'ce'].map(x => tcfSum((days[today] || {})[x])).reduce((t, c) => t.map((y, i) => y + c[i]), [0, 0, 0, 0]);
  const dayRows = dates.slice(-30).map(d => { const r = { d }; ['co', 'st', 'ce'].forEach(x => { const c = tcfSum((days[d] || {})[x], glv); if (c[0] >= 2) r[x] = pc(c); }); return r; }).filter(r => ['co', 'st', 'ce'].some(x => r[x] != null));
  const glvTxt = glv.length > 1 ? `${glv[0]}–${glv[glv.length - 1]}` : glv[0];
  v.innerHTML = tcfSegHtml() + `
    <div class="card col">
      <div class="row between"><b>📍 Dónde estás ahora</b><span class="muted small">últimos 14 días en la app</span></div>
      ${Object.keys(win).length ? ['co', 'st', 'ce'].map(x => { const est = win[x] ? tcfEstimate(win[x]) : null, tot = tcfSum(win[x]); return `<div class="tcf-now">
        <div class="row between"><b>${TCF_SECS[x].ico} ${TCF_SECS[x].es}</b><span class="chip lvl ${est ? 'lvl-' + est : ''}" style="${est ? '' : 'background:#f0eef8;color:#8a84a8'}">${est || '—'}</span></div>
        ${tot[0] ? `<div class="small">${status(x, goal.main)}${goal.stretch !== goal.main ? ` &nbsp;·&nbsp; ${status(x, goal.stretch)}` : ''}</div><div class="small muted">${tot[0]} respuestas · ${pc(tot)} % en total</div>` : '<div class="small muted">Sin práctica en estos días.</div>'}
      </div>`; }).join('') + `<div class="muted small">La etiqueta es el nivel más alto que superas con al menos un 60 % de aciertos (contando desde A1). Es orientativo: no equivale a los puntos del examen.</div>` : '<div class="muted small">Cuando entrenes o hagas un simulacro, aquí verás tu nivel estimado en cada prueba y cómo vas en tu objetivo.</div>'}
      ${todayT[0] ? `<div class="tcf-today">Hoy: <b>${todayT[1]}/${todayT[0]}</b> (${pc(todayT)} %)</div>` : ''}
    </div>
    <div class="card col" style="margin-top:12px">
      <b>📅 Día a día · aciertos en ${glvTxt}</b>
      ${dayRows.length ? tcfLegend() + tcfChart(dayRows, { min: 0, max: 100, lines: [[70, '70 %', '#9a94b8'], [50, '', '#d9d4ea']], fmt: y => y + '%' }) + `<div class="muted small">Solo cuentan las preguntas de tu objetivo (${glvTxt}), así un día con preguntas fáciles no infla el resultado.</div>` : `<div class="muted small">Todavía no hay días con preguntas de ${glvTxt}. Usa «🎯 Solo ${glvTxt}» o el mini simulacro.</div>`}
      ${dates.length ? `<details class="voice-help"><summary class="small">Ver cada día</summary><div class="tcf-hist">${dates.slice().reverse().slice(0, 30).map(d => { const o = days[d], all = ['co', 'st', 'ce'].map(x => tcfSum(o[x])).reduce((t, c) => t.map((y, i) => y + c[i]), [0, 0, 0, 0]), rep = all[0] - all[2];
        return `<div class="tcf-entry"><div class="row between small"><b>${formatDate(d)}</b><span><b>${all[1]}/${all[0]}</b> · ${pc(all)} %</span></div>
          <div class="small">${['co', 'st', 'ce'].filter(x => o[x]).map(x => { const c = tcfSum(o[x]), g = tcfSum(o[x], glv); return `${TCF_SECS[x].ico} ${c[1]}/${c[0]}${g[0] ? ` <span class="muted">(${glvTxt}: ${pc(g)} %)</span>` : ''}`; }).join(' &nbsp; ')}</div>
          ${rep ? `<div class="small muted">${rep} de ${all[0]} eran preguntas ya vistas · primera vez: ${all[2] ? pc([all[2], all[3]]) + ' %' : '—'}</div>` : ''}</div>`; }).join('')}</div></details>` : ''}
    </div>
    <div class="card col" style="margin-top:12px">
      <div class="row between"><b>🎯 Objetivo</b><span class="muted small">puntuación TCF por prueba</span></div>
      <div class="row wrap" style="gap:8px;align-items:center">
        <span class="small">Seguro</span><select class="field tcf-sel" id="tcf-g1">${TCF_LV.slice(1).map(l => `<option ${l === goal.main ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <span class="small">Reto</span><select class="field tcf-sel" id="tcf-g2">${TCF_LV.slice(1).map(l => `<option ${l === goal.stretch ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
      <div class="muted small">${goal.main} = ${tcfGoalPts(goal.main)}–${tcfGoalPts(goal.main) + 99} puntos${goal.stretch !== goal.main ? ` · ${goal.stretch} = desde ${tcfGoalPts(goal.stretch)}` : ''}. Correspondencia oficial: A1 101–199 · A2 200–299 · B1 300–399 · B2 400–499 · C1 500–599 · C2 600–699.</div>
    </div>
    <div class="row center" style="margin:12px 0"><button class="btn btn-grad" id="tcf-add">＋ Apuntar un resultado</button></div>
    ${ptsRows.length ? `<div class="card col"><b>📈 Puntos TCF</b>${tcfLegend()}${tcfChart(ptsRows, { min: 100, max: 700, lines: gl, ticks: [100, 300, 500, 700] })}</div>` : ''}
    <div class="card col" style="margin-top:12px"><b>📈 % de aciertos</b>${pctRows.length ? tcfLegend() + tcfChart(pctRows, { min: 0, max: 100, lines: [[70, '70 %', '#9a94b8']], fmt: y => y + '%' }) : '<div class="muted small">Todavía no hay resultados. Haz un mini simulacro en «Practicar» (se apunta solo) o apunta lo que saques en los ejemplos oficiales, TV5Monde o un examen de prueba.</div>'}</div>
    <div class="card col" style="margin-top:12px">
      <b>🔎 ¿Dónde fallamos?</b>
      ${tagList.length ? `<div class="muted small">Lo que más se repite en tus últimos ${recent.length} resultados:</div>${tagList.map(([t, c]) => tcfBar(tagLabel(t), 100 * c / recent.length, `${c}×`, false).replace(/background:#[0-9a-f]+/, 'background:var(--la1)')).join('')}` : '<div class="muted small">Al apuntar un resultado, marca en qué fallaste (números, subjuntivo, inferencia…) y aquí verás lo que más se repite.</div>'}
      ${topics.length ? `<div class="small" style="margin-top:8px"><b>🧩 Estructuras en la app, por tema</b> <span class="muted">(de peor a mejor)</span></div>${topics.slice(0, 6).map(([k, t, p]) => tcfBar(tagLabel(k).replace('🧩 ', ''), p, `${p} % · ${t.ok}/${t.n}`)).join('')}
        ${topics[0][2] < 70 ? '<button class="btn btn-soft small" id="tcf-gram" style="align-self:flex-start">📖 Repasar en Gramática</button>' : ''}` : ''}
      ${Object.keys(lvStats).length ? `<div class="small" style="margin-top:8px"><b>📊 Aciertos en la app por nivel</b> <span class="muted">(en azul, tu objetivo)</span></div>
        <div class="tcf-grid"><span></span>${TCF_LV.map(l => `<span class="tcf-gh ${glv.includes(l) ? 'hi' : ''}">${l}</span>`).join('')}
        ${['co', 'st', 'ce'].filter(x => lvStats[x]).map(x => `<span class="tcf-gl">${TCF_SECS[x].ico}</span>${TCF_LV.map(l => { const t = lvStats[x][l]; if (!t) return `<span class="tcf-gc ${glv.includes(l) ? 'hi' : ''}">–</span>`; const p = Math.round(100 * t.ok / t.n); return `<span class="tcf-gc ${glv.includes(l) ? 'hi' : ''}" style="background:${p >= 70 ? '#d4f5e6' : p >= 50 ? '#fdeccc' : '#ffdede'}" title="${t.ok}/${t.n}">${p}%<small>${t.ok}/${t.n}</small></span>`; }).join('')}`).join('')}</div>
        <div class="muted small">🎧 oral · 🧩 estructuras · 📄 escrita. Verde ≥ 70 %, naranja ≥ 50 %, rojo &lt; 50 %.</div>` : ''}
    </div>
    <div class="card col" style="margin-top:12px">
      <b>🗂️ Historial</b>
      ${log.length ? `<div class="tcf-hist">${log.slice().reverse().map(e => `<div class="tcf-entry">
        <div class="row between small"><b>${formatDate(e.d)}</b><span class="muted">${esc(TCF_SRC[e.src] || e.src)}${e.srcTxt ? ' · ' + esc(e.srcTxt) : ''}</span></div>
        <div class="small">${['co', 'st', 'ce'].filter(x => e.s[x]).map(x => { const t = e.s[x]; return `${TCF_SECS[x].ico} ${t.pts ? `<b>${t.pts}</b> pts (${tcfPtsLevel(t.pts)})` : ''}${t.pts && t.n ? ' · ' : ''}${t.n ? `${t.ok}/${t.n}` : ''}${t.lvl && !t.pts ? ` (${t.lvl})` : ''}`; }).join(' &nbsp; ')}</div>
        ${(e.tags || []).length ? `<div class="row wrap" style="gap:4px">${e.tags.map(t => `<span class="chip tcf-tag">${tagLabel(t)}</span>`).join('')}</div>` : ''}
        ${e.note && e.note !== 'Mini simulacro' ? `<div class="small muted">${esc(e.note)}</div>` : ''}
        <div class="row" style="gap:6px;justify-content:flex-end">${e.src !== 'app' ? `<button class="btn btn-ghost small" data-ed="${e.id}">✏️ Editar</button>` : `<button class="btn btn-ghost small" data-ed="${e.id}">🏷️ Fallos</button>`}<button class="btn btn-ghost small" data-del="${e.id}">🗑️</button></div>
      </div>`).join('')}</div>` : '<div class="muted small">Aún no hay nada apuntado.</div>'}
    </div>
    <div class="muted small" style="margin:10px 4px">Los resultados se sincronizan entre tus dispositivos con tu cuenta (no se comparten con amigos). Las estadísticas por tema y por nivel de la app se guardan en cada dispositivo.</div>`;
  tcfBindSeg(v);
  const setGoal = () => { const a = $('#tcf-g1', v).value, b = $('#tcf-g2', v).value; state.tcf.goal = { main: a, stretch: TCF_LV.indexOf(b) < TCF_LV.indexOf(a) ? a : b, updated: Date.now() }; save(); RENDER.tcf(); };
  $('#tcf-g1', v).onchange = setGoal; $('#tcf-g2', v).onchange = setGoal;
  $('#tcf-add', v).onclick = () => { T.form = { id: null }; RENDER.tcf(); window.scrollTo({ top: 0 }); };
  const gb = $('#tcf-gram', v); if (gb) gb.onclick = () => showTab('grammar');
  v.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { T.form = { id: b.dataset.ed }; RENDER.tcf(); window.scrollTo({ top: 0 }); });
  v.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (!confirm('¿Borrar este resultado?')) return; state.tcf.log[b.dataset.del] = { deleted: true, updated: Date.now() }; save(); RENDER.tcf(); });
}
function tcfForm(v) {
  const e = T.form.id ? state.tcf.log[T.form.id] : null, isApp = e && e.src === 'app';
  const cur = e ? clone(e) : { d: todayIso(), src: 'fei', srcTxt: '', s: {}, tags: [], note: '' };
  const num = (sec, f) => cur.s[sec] && cur.s[sec][f] != null ? cur.s[sec][f] : '';
  const DEF_N = { co: 29, st: 18, ce: 29 };
  v.innerHTML = tcfSegHtml() + `<div class="card col">
    <b>${e ? (isApp ? '🏷️ ¿En qué fallaste?' : '✏️ Editar resultado') : '＋ Apuntar un resultado'}</b>
    ${isApp ? `<div class="muted small">Mini simulacro del ${formatDate(cur.d)}. Las puntuaciones las pone la app; aquí puedes marcar dónde fallaste y añadir una nota.</div>` : `
    <div class="row wrap" style="gap:8px">
      <label class="col small" style="flex:1;min-width:130px">Fecha<input class="field" type="date" id="tf-d" value="${esc(cur.d)}"></label>
      <label class="col small" style="flex:1;min-width:150px">Dónde<select class="field" id="tf-src">${Object.entries(TCF_SRC).filter(([k]) => k !== 'app').map(([k, l]) => `<option value="${k}" ${k === cur.src ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <input class="field" id="tf-srcTxt" placeholder="Detalle (opcional): p. ej. «TV5 simulación 2»" value="${esc(cur.srcTxt || '')}">
    <div class="muted small">Rellena solo las pruebas que hayas hecho. Puedes poner aciertos, puntos TCF (100–699) o las dos cosas.</div>`}
    ${['co', 'st', 'ce'].map(sec => `<div class="tcf-fsec">
      <b class="small">${TCF_SECS[sec].ico} ${TCF_SECS[sec].es}</b>
      ${isApp ? (cur.s[sec] ? `<div class="small muted">${cur.s[sec].ok}/${cur.s[sec].n}</div>` : '') : `<div class="row wrap" style="gap:6px;align-items:center">
        <input class="field tcf-num" type="number" inputmode="numeric" min="0" id="tf-${sec}-ok" placeholder="aciertos" value="${num(sec, 'ok')}">
        <span class="small">de</span><input class="field tcf-num" type="number" inputmode="numeric" min="1" id="tf-${sec}-n" placeholder="${DEF_N[sec]}" value="${num(sec, 'n')}">
        <span class="small">o</span><input class="field tcf-num" type="number" inputmode="numeric" min="0" max="699" id="tf-${sec}-pts" placeholder="puntos" value="${num(sec, 'pts')}">
      </div>`}
      <div class="row wrap" style="gap:5px">${Object.entries(TCF_TAGS[sec]).map(([k, l]) => `<button class="chip tcf-tag tcf-tog ${cur.tags.includes(sec + '.' + k) ? 'on' : ''}" data-tag="${sec}.${k}">${esc(l)}</button>`).join('')}</div>
    </div>`).join('')}
    <textarea class="field" id="tf-note" rows="2" placeholder="Nota (opcional): qué te costó, qué repasar…">${esc(cur.note === 'Mini simulacro' ? '' : cur.note || '')}</textarea>
    <div class="row" style="gap:8px;justify-content:flex-end"><button class="btn btn-ghost" id="tf-cancel">Cancelar</button><button class="btn btn-grad" id="tf-save">💾 Guardar</button></div>
  </div>`;
  tcfBindSeg(v);
  v.querySelectorAll('.tcf-tog').forEach(b => b.onclick = () => b.classList.toggle('on'));
  $('#tf-cancel', v).onclick = () => { T.form = null; RENDER.tcf(); };
  $('#tf-save', v).onclick = () => {
    const tags = [...v.querySelectorAll('.tcf-tog.on')].map(b => b.dataset.tag), note = $('#tf-note', v).value.trim();
    if (isApp) { Object.assign(state.tcf.log[T.form.id], { tags, note: note || 'Mini simulacro', updated: Date.now() }); }
    else {
      const s = {};
      for (const sec of ['co', 'st', 'ce']) {
        const g = f => { const x = $(`#tf-${sec}-${f}`, v).value.trim(); return x === '' ? null : Math.round(Number(x)); };
        let ok = g('ok'), n = g('n'), pts = g('pts');
        if (ok != null && n == null) n = DEF_N[sec];
        if (ok == null && pts == null) continue;
        if (ok != null && (ok < 0 || ok > n || n < 1)) return toast(`⚠️ ${TCF_SECS[sec].es}: los aciertos no pueden ser más que las preguntas`);
        if (pts != null && (pts < 0 || pts > 699)) return toast('⚠️ Los puntos TCF van de 0 a 699');
        s[sec] = {}; if (ok != null) Object.assign(s[sec], { ok, n }); if (pts != null) s[sec].pts = pts;
      }
      if (!Object.keys(s).length) return toast('Pon al menos una puntuación');
      const d = $('#tf-d', v).value || todayIso();
      state.tcf.log[T.form.id || uid() + uid()] = { d, src: $('#tf-src', v).value, srcTxt: $('#tf-srcTxt', v).value.trim(), s, tags, note, updated: Date.now() };
    }
    save(); T.form = null; toast('💾 Resultado guardado'); RENDER.tcf(); window.scrollTo({ top: 0 });
  };
}
// ------------------------------------------------------------------ RUTA (itinerario por unidades: vocabulario, frases, gramática, repaso)
const RT = { mode: 'map', unit: null, quiz: null };
const routeUnits = () => (window.ROUTES || {})[LANG] || [];
const routeKey = u => LANG + '.' + u.id;
const routeSt = u => state.route[routeKey(u)] || {};
function routeCards(u, part) {
  const idx = new Map(langCards().map(c => [normalize(c.fr), c]));
  const list = part === 'v' ? u.v : part === 'p' ? u.p : [...u.v, ...u.p];
  return list.map(t => idx.get(normalize(t))).filter(Boolean);
}
function routeInfo(u) {
  const cs = routeCards(u);
  return { n: cs.length, seen: cs.filter(c => c.history.length).length, learned: cs.filter(c => c.status === LEARNED).length };
}
// a unit counts as done when its review is passed or when ≥ 80 % of its cards are already learned (useful if you knew them before the route existed)
const routeDone = u => { if (routeSt(u).passed) return true; const i = routeInfo(u); return i.n > 0 && i.learned / i.n >= 0.8; };
const routeUnlocked = (u, i, list = routeUnits()) => i === 0 || routeDone(u) || routeDone(list[i - 1]);
function routeCurrent() { const l = routeUnits(); return l.find(u => !routeDone(u)) || l[l.length - 1]; }
const routeRange = l => { const ix = l.map(u => CEFR.indexOf(u.lvl)).filter(i => i >= 0), a = CEFR[Math.min(...ix)], b = CEFR[Math.max(...ix)]; return a === b ? a : `${a}–${b}`; };
function routeBanner() {
  const l = routeUnits(); if (!l.length) return '';
  const done = l.filter(routeDone).length, cur = routeCurrent(), inf = routeInfo(cur);
  return `<div class="card col route-banner anim-in">
    <div class="row between"><b>🗺️ Ruta de ${esc(LANGS[LANG].es)}</b><span class="muted small">${done} / ${l.length} unidades</span></div>
    <div class="progress"><div style="width:${Math.round(100 * done / l.length)}%"></div></div>
    <div class="row between"><span class="small">${cur.ico} <b>${esc(cur.title)}</b> <span class="chip lvl lvl-${cur.lvl}" style="font-size:.65rem;padding:1px 7px">${cur.lvl}</span><br><span class="muted">${inf.learned}/${inf.n} aprendidas</span></span>
      <span class="row" style="gap:6px"><button class="btn btn-ghost small" id="route-go">Ver ruta</button><button class="btn btn-grad small" id="route-cont">Continuar ▶</button></span></div>
  </div>`;
}
function routeStudy(u, part) {
  const cs = routeCards(u, part);
  if (!cs.length) return toast('No hay tarjetas en esta sección');
  // never practised first, then the ones not learned yet, then the rest
  const rank = c => !c.history.length ? 0 : c.status !== LEARNED ? 1 : 2;
  const queue = shuffle([...cs]).sort((a, b) => rank(a) - rank(b)).slice(0, 25).map(c => c.id);
  state.session_count += 1; save();
  Object.assign(P, { queue, idx: 0, ok: 0, ko: 0, almost: 0, running: true, answered: false, snapshot: null, verdict: null, streak: 0, best: 0, lastInput: '', route: u.id });
  saveSession(); showTab('practice');
}
function routeQuizBuild(u) {
  const cs = routeCards(u), pool = shuffle([...cs]), items = [];
  const others = (c, key) => shuffle(cs.filter(x => x !== c && normalize(x[key]) !== normalize(c[key]))).slice(0, 3).map(x => x[key]);
  pool.slice(0, 8).forEach((c, k) => {
    const toDe = k % 2 === 0, key = toDe ? 'fr' : 'es', o = others(c, key);
    if (o.length === 3) items.push({ t: 'c', q: toDe ? c.es : c.fr, sub: toDe ? '¿Cómo se dice en alemán?' : '¿Qué significa?', o: [c[key], ...o] });
  });
  const gx = shuffle([...((window.GRAMMAR_EX || {})[u.gram] || [])]).slice(0, 3);
  gx.forEach(x => items.push(x.t === 'c' ? { t: 'c', q: x.q, sub: 'Gramática', o: x.o, e: x.e } : { t: 'f', q: x.q, sub: 'Gramática · escribe la respuesta', a: x.a, e: x.e }));
  return { unit: u.id, items, idx: 0, ok: 0, wrong: [], answered: null, opts: null };
}
function routeQuizAnswer(val) {
  const Q = RT.quiz, it = Q.items[Q.idx]; if (Q.answered) return;
  let ok;
  if (it.t === 'c') ok = val === it.o[0];
  else { const n = x => normalize(stripAccents(String(x).replace(/…/g, ' '))).replace(/\s+/g, ' ').trim(); ok = it.a.some(a => n(a) === n(val)); }
  Q.answered = { val, ok }; if (ok) Q.ok++; else Q.wrong.push({ it, val });
  RENDER.route();
}
function routeQuizFinish() {
  const Q = RT.quiz, u = routeUnits().find(x => x.id === Q.unit), pct = Math.round(100 * Q.ok / Q.items.length), prev = routeSt(u);
  const passed = pct >= 80 || !!prev.passed;
  state.route[routeKey(u)] = { passed, best: Math.max(prev.best || 0, pct), updated: Date.now() }; save();
  Q.done = { pct, passed: pct >= 80 };
  RENDER.route();
}
RENDER.route = function renderRoute() {
  updateHeader();
  const v = $('#view-route'), list = routeUnits();
  if (!list.length) { v.innerHTML = `<div class="card col"><b>🗺️ Ruta</b><div class="muted">Todavía no hay ruta para este idioma.</div><button class="btn btn-soft" id="rt-back" style="align-self:flex-start">← Volver</button></div>`; $('#rt-back', v).onclick = () => showTab('practice'); return; }
  const back = `<button class="btn btn-ghost small" id="rt-back">←</button>`;
  if (RT.mode === 'quiz' && RT.quiz) return routeQuizView(v, list);
  const ui = list.findIndex(u => u.id === RT.unit);
  if (RT.mode === 'unit' && ui >= 0) return routeUnitView(v, list, ui, back);
  // map
  const done = list.filter(routeDone).length;
  let lastLvl = '';
  v.innerHTML = `<div class="row between" style="margin-bottom:8px">${back}<b>🗺️ Ruta de ${esc(LANGS[LANG].es)} · ${routeRange(list)}</b><span class="muted small">${done}/${list.length}</span></div>
    <div class="muted small" style="margin:0 4px 10px">Cada unidad tiene vocabulario, frases útiles, un punto de gramática y un repaso. Con un 80 % en el repaso se desbloquea la siguiente. Si ya dominas una unidad, puedes hacer directamente su repaso para saltarla.</div>
    <div class="route-map">${list.map((u, i) => {
      const st = routeSt(u), inf = routeInfo(u), open = routeUnlocked(u, i, list), cur = u === routeCurrent(), dn = routeDone(u);
      const head = u.lvl !== lastLvl ? `<div class="route-lvl"><span class="chip lvl lvl-${u.lvl}">${u.lvl}</span></div>` : ''; lastLvl = u.lvl;
      return head + `<button class="route-unit ${dn ? 'done' : ''} ${open ? '' : 'locked'} ${cur ? 'cur' : ''}" data-u="${u.id}">
        <span class="route-ico">${dn ? '✅' : open ? u.ico : '🔒'}</span>
        <span class="route-txt"><b>${i + 1}. ${esc(u.title)}</b><span class="muted small">${inf.learned}/${inf.n} aprendidas${st.best ? ` · repaso ${st.best} %` : ''}</span>
        <span class="route-bar"><span style="width:${inf.n ? Math.round(100 * inf.learned / inf.n) : 0}%"></span></span></span>
      </button>`; }).join('')}</div>`;
  $('#rt-back', v).onclick = () => showTab('practice');
  v.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { RT.mode = 'unit'; RT.unit = b.dataset.u; RENDER.route(); window.scrollTo({ top: 0 }); });
  const c = $('.route-unit.cur', v); if (c && done > 2) c.scrollIntoView({ block: 'center' });
};
function routeUnitView(v, list, i, back) {
  const u = list[i], st = routeSt(u), open = routeUnlocked(u, i, list), g = (window.GRAMMAR || []).find(x => x.id === u.gram), nEx = ((window.GRAMMAR_EX || {})[u.gram] || []).length, gp = gexPct(u.gram);
  const part = (k, ico, name) => { const cs = routeCards(u, k); if (!cs.length) return ''; const seen = cs.filter(c => c.history.length).length, lr = cs.filter(c => c.status === LEARNED).length; return `
    <div class="card col" style="margin-top:12px">
      <div class="row between"><b>${ico} ${name}</b><span class="muted small">${cs.length} tarjetas</span></div>
      <div class="route-bar"><span style="width:${cs.length ? Math.round(100 * lr / cs.length) : 0}%"></span></div>
      <div class="muted small">${seen}/${cs.length} vistas · ${lr} aprendidas</div>
      <details class="voice-help"><summary class="small">Ver la lista</summary><div class="route-list">${cs.map(c => `<div class="row between small"><span><b>${esc(c.fr)}</b>${c.note ? ` <span class="muted">· ${esc(c.note)}</span>` : ''}</span><span class="muted" style="text-align:right">${esc(c.es)}</span></div>`).join('')}</div></details>
      ${open ? `<button class="btn btn-soft small" data-study="${k}" style="align-self:flex-start">▶ Practicar ${name.toLowerCase()}</button>` : ''}
    </div>`; };
  v.innerHTML = `<div class="row between" style="margin-bottom:8px">${back}<span class="chip lvl lvl-${u.lvl}">${u.lvl}</span><span class="muted small">Unidad ${i + 1} de ${list.length}</span></div>
    <div class="card col" style="align-items:center;text-align:center"><div style="font-size:2.4rem">${u.ico}</div><b style="font-size:1.3rem">${esc(u.title)}</b>
      ${st.passed ? '<div class="small">✅ Unidad superada</div>' : routeDone(u) ? '<div class="small">✅ Ya tienes aprendido al menos el 80 % de esta unidad</div>' : open ? '<div class="muted small">Practica las tarjetas, haz la gramática y termina con el repaso.</div>' : '<div class="small">🔒 Bloqueada: supera el repaso de la unidad anterior, o haz el de esta para saltarla.</div>'}</div>
    ${part('v', '📚', 'Vocabulario')}
    ${part('p', '💬', 'Frases')}
    ${g ? `<div class="card col" style="margin-top:12px">
      <div class="row between"><b>📖 Gramática</b><span class="muted small">${gp == null ? 'sin empezar' : gp + ' % de aciertos'}</span></div>
      <details class="voice-help" ${open && gp == null ? 'open' : ''}><summary class="small"><b>${esc(g.title)}</b></summary><div class="gram-body">${g.html}</div></details>
      ${open && nEx ? `<button class="btn btn-soft small" id="rt-gex" style="align-self:flex-start">✏️ Ejercicios (${nEx})</button>` : ''}
    </div>` : ''}
    <div class="card col" style="margin-top:12px">
      <div class="row between"><b>🏁 Repaso de la unidad</b><span class="muted small">${st.best ? `mejor: ${st.best} %` : 'sin hacer'}</span></div>
      <div class="muted small">Unas 10 preguntas de vocabulario, frases y gramática. Con un 80 % ${i + 1 < list.length ? 'desbloqueas la siguiente unidad' : 'terminas la ruta'}.</div>
      <button class="btn btn-grad" id="rt-quiz" style="align-self:flex-start">${st.passed ? '↻ Repetir repaso' : '▶ Empezar repaso'}</button>
    </div>
    <div class="row between" style="margin-top:12px">${i > 0 ? `<button class="btn btn-ghost small" data-go="${list[i - 1].id}">← ${esc(list[i - 1].title)}</button>` : '<span></span>'}${i + 1 < list.length ? `<button class="btn btn-ghost small" data-go="${list[i + 1].id}">${esc(list[i + 1].title)} →</button>` : ''}</div>`;
  $('#rt-back', v).onclick = () => { RT.mode = 'map'; RENDER.route(); };
  v.querySelectorAll('[data-study]').forEach(b => b.onclick = () => routeStudy(u, b.dataset.study));
  v.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { RT.unit = b.dataset.go; RENDER.route(); window.scrollTo({ top: 0 }); });
  const ge = $('#rt-gex', v); if (ge) ge.onclick = () => { showTab('grammar'); gexStart([u.gram]); };
  $('#rt-quiz', v).onclick = () => { RT.quiz = routeQuizBuild(u); RT.mode = 'quiz'; RENDER.route(); window.scrollTo({ top: 0 }); };
}
function routeQuizView(v, list) {
  const Q = RT.quiz, u = list.find(x => x.id === Q.unit);
  if (Q.done) {
    const next = list[list.indexOf(u) + 1];
    v.innerHTML = `<div class="card col anim-pop" style="align-items:center;text-align:center">
      <div style="font-size:3rem">${Q.done.passed ? '🎉' : '💪'}</div><b style="font-size:1.4rem">${Q.done.passed ? '¡Unidad superada!' : 'Casi…'}</b>
      <div class="ring" style="background:conic-gradient(var(--ok) ${Q.done.pct * 3.6}deg, #ece9f8 0)"><div>${Q.done.pct}%</div></div>
      <div class="muted">${Q.ok} de ${Q.items.length} correctas · ${Q.done.passed ? (next ? `desbloqueada: ${esc(next.title)}` : '¡has terminado la ruta!') : 'necesitas un 80 %'}</div>
      ${Q.wrong.length ? `<div class="col" style="width:100%;text-align:left;gap:6px">${Q.wrong.map(w => `<div class="j-err small"><div>${esc(w.it.q)}</div><div>✗ ${esc(w.val || '—')} → <b>${esc(w.it.t === 'c' ? w.it.o[0] : w.it.a[0])}</b>${w.it.e ? ` <span class="muted">· ${esc(w.it.e)}</span>` : ''}</div></div>`).join('')}</div>` : ''}
      <div class="row center">${Q.done.passed && next ? `<button class="btn btn-grad" id="rq-next">Siguiente unidad →</button>` : `<button class="btn btn-grad" id="rq-again">↻ Repetir</button>`}<button class="btn btn-soft" id="rq-unit">Volver a la unidad</button></div>
    </div>`;
    const nx = $('#rq-next', v); if (nx) nx.onclick = () => { RT.mode = 'unit'; RT.unit = next.id; RT.quiz = null; RENDER.route(); window.scrollTo({ top: 0 }); };
    const ag = $('#rq-again', v); if (ag) ag.onclick = () => { RT.quiz = routeQuizBuild(u); RENDER.route(); };
    $('#rq-unit', v).onclick = () => { RT.mode = 'unit'; RT.quiz = null; RENDER.route(); };
    return;
  }
  const it = Q.items[Q.idx], A = Q.answered;
  if (it.t === 'c' && !Q.opts) Q.opts = shuffle([...it.o]);
  v.innerHTML = `<div class="row between" style="margin-bottom:8px"><span class="pill">🏁 ${Q.idx + 1} / ${Q.items.length}</span><button class="btn btn-ghost small" id="rq-quit">✕ Salir</button></div>
    <div class="progress"><div style="width:${Math.round(100 * Q.idx / Q.items.length)}%"></div></div>
    <div class="card col" style="margin-top:10px">
      <div class="muted small">${esc(it.sub || '')}</div>
      <div class="tcf-q">${esc(it.q).replace('____', '<span class="gx-blank">____</span>')}</div>
      ${it.t === 'c' ? `<div class="tcf-opts">${Q.opts.map((o, k) => { const cls = !A ? '' : o === it.o[0] ? 'right' : o === A.val ? 'wrong' : 'dim'; return `<button class="tcf-opt ${cls}" data-o="${k}" ${A ? 'disabled' : ''}><b>${'ABCD'[k]}</b> ${esc(o)}</button>`; }).join('')}</div>`
        : `<input class="field" id="rq-in" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Escribe la respuesta" ${A ? 'disabled' : ''} value="${A ? esc(A.val) : ''}">${!A ? '<button class="btn btn-grad" id="rq-check" style="align-self:flex-end">Comprobar</button>' : ''}`}
      ${A ? `<div class="fb ${A.ok ? 'fb-ok' : 'fb-ko'}">${A.ok ? '✓ ¡Correcto!' : `✗ Respuesta: <b>${esc(it.t === 'c' ? it.o[0] : it.a[0])}</b>`}${it.e ? `<div class="small">${esc(it.e)}</div>` : ''}</div>
        <button class="btn btn-grad" id="rq-next" style="align-self:flex-end">${Q.idx + 1 < Q.items.length ? 'Siguiente →' : 'Ver resultado'}</button>` : ''}
    </div>`;
  $('#rq-quit', v).onclick = () => { if (!confirm('¿Salir del repaso?')) return; RT.mode = 'unit'; RT.quiz = null; RENDER.route(); };
  v.querySelectorAll('.tcf-opt').forEach(b => b.onclick = () => routeQuizAnswer(Q.opts[+b.dataset.o]));
  const inp = $('#rq-in', v), chk = $('#rq-check', v);
  if (inp && !A) { inp.focus(); inp.onkeydown = e => { if (e.key === 'Enter') routeQuizAnswer(inp.value); }; }
  if (chk) chk.onclick = () => routeQuizAnswer(inp.value);
  const nx = $('#rq-next', v); if (nx) nx.onclick = () => { Q.idx++; Q.answered = null; Q.opts = null; if (Q.idx >= Q.items.length) routeQuizFinish(); else RENDER.route(); };
}
// ------------------------------------------------------------------ GRAMMAR EXERCISES (by topic)
const GEX_KEY = 'ft_gram_v1';
let gexStats = (() => { try { return JSON.parse(localStorage.getItem(GEX_KEY)) || {}; } catch { return {}; } })();
const saveGex = () => { try { localStorage.setItem(GEX_KEY, JSON.stringify(gexStats)); } catch {} };
const GX = { running: false, pick: [], size: 10, queue: [], idx: 0, answered: false, verdict: null, picked: null, ok: 0, almost: 0, ko: 0, wrong: [], opts: null };
const gexOf = id => (window.GRAMMAR_EX || {})[id] || [];
const gexPct = id => { const t = gexStats[id]; return t && t.n ? Math.round(100 * t.ok / t.n) : null; };
function gexStart(ids, items) {
  let pool = items || shuffle(ids.flatMap(id => gexOf(id).map((x, i) => ({ id, i }))));
  if (!items) {                                    // spread topics: round-robin so one topic doesn't eat the session
    const by = {}; pool.forEach(p => (by[p.id] = by[p.id] || []).push(p));
    const lists = Object.values(by); pool = [];
    while (lists.some(l => l.length)) lists.forEach(l => l.length && pool.push(l.shift()));
    pool = pool.slice(0, GX.size); shuffle(pool);
  }
  Object.assign(GX, { running: true, queue: pool, idx: 0, answered: false, verdict: null, picked: null, ok: 0, almost: 0, ko: 0, wrong: [], opts: null });
  GR.mode = 'ex'; RENDER.grammar(); window.scrollTo({ top: 0 });
}
function gexCheck(item, value) {
  if (item.t === 'c') return value === item.o[0] ? 'ok' : 'ko';
  const u = normalize(value);
  if (item.a.some(a => normalize(a) === u)) return 'ok';
  if (item.a.some(a => stripAccents(normalize(a)) === stripAccents(u))) return 'almost';
  return 'ko';
}
function gexAnswer(value) {
  const cur = GX.queue[GX.idx], item = gexOf(cur.id)[cur.i]; if (!item || GX.answered) return;
  const v = gexCheck(item, value);
  Object.assign(GX, { answered: true, verdict: v, picked: value });
  if (v === 'ok') GX.ok++; else if (v === 'almost') GX.almost++; else { GX.ko++; GX.wrong.push(cur); }
  const t = gexStats[cur.id] = gexStats[cur.id] || { n: 0, ok: 0 }; t.n++; t.ok += v === 'ok' ? 1 : v === 'almost' ? 0.5 : 0; saveGex();
  navigator.vibrate?.(v === 'ok' ? 30 : [60, 40, 60]);
  RENDER.grammar();
}
function gexNext() { GX.idx++; Object.assign(GX, { answered: false, verdict: null, picked: null, opts: null }); RENDER.grammar(); }
function gexBlank(q, fill, cls) { return esc(q).replace('____', fill != null ? `<span class="gx-fill ${cls || ''}">${esc(fill)}</span>` : '<span class="gx-blank">____</span>'); }
function renderGex(v) {
  const all = grammarAll();
  if (!GX.running) {                               // topic picker
    const list = all.filter(g => gexOf(g.id).length && (GR.lvl === 'all' || grLevels(g).includes(GR.lvl)));
    const groups = [...new Set(list.map(g => g.group))];
    const nQ = GX.pick.reduce((a, id) => a + gexOf(id).length, 0);
    v.innerHTML = `
      <div class="card col">
        <div class="row between"><div style="font-size:1.4rem;font-weight:800">✏️ Ejercicios</div><button class="btn btn-ghost small" id="gx-ref">📖 Volver a las fichas</button></div>
        <div class="seg" id="gr-lvl" style="align-self:flex-start">${[['all', 'Todos'], ...CEFR.map(l => [l, l])].map(([k, l]) => `<button data-l="${k}" class="${GR.lvl === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="muted small">Elige uno o varios temas. El % es tu acierto histórico en cada uno.</div>
        ${groups.map(gr => `<div class="picker-group"><div class="row between"><b>${esc(gr)}</b><button class="btn btn-ghost small" data-gxgroup="${esc(gr)}">Todos</button></div>
          <div class="topic-chips">${list.filter(g => g.group === gr).map(g => { const p = gexPct(g.id); return `<button data-gx="${g.id}" class="gx-chip ${GX.pick.includes(g.id) ? 'on' : ''}">${esc(g.title)} <span style="opacity:.7">${gexOf(g.id).length}${p != null ? ` · ${p}%` : ''}</span></button>`; }).join('')}</div></div>`).join('')}
        <div class="seg" id="gx-size" style="align-self:center">${[10, 20, 30].map(n => `<button data-n="${n}" class="${GX.size === n ? 'on' : ''}">${n}</button>`).join('')}</div>
        <div class="muted small" style="text-align:center">preguntas por sesión · ${nQ} disponibles</div>
        <button class="btn btn-grad btn-lg" id="gx-go" style="align-self:center" ${nQ ? '' : 'disabled'}>▶ Empezar</button>
      </div>`;
    $('#gx-ref', v).onclick = () => { GR.mode = 'ref'; RENDER.grammar(); };
    $('#gr-lvl', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; GR.lvl = b.dataset.l; RENDER.grammar(); };
    v.querySelectorAll('[data-gx]').forEach(b => b.onclick = () => { const id = b.dataset.gx; GX.pick = GX.pick.includes(id) ? GX.pick.filter(x => x !== id) : [...GX.pick, id]; RENDER.grammar(); });
    v.querySelectorAll('[data-gxgroup]').forEach(b => b.onclick = () => { const ids = list.filter(g => g.group === b.dataset.gxgroup).map(g => g.id); const on = ids.every(i => GX.pick.includes(i)); GX.pick = on ? GX.pick.filter(i => !ids.includes(i)) : [...new Set([...GX.pick, ...ids])]; RENDER.grammar(); });
    $('#gx-size', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; GX.size = +b.dataset.n; RENDER.grammar(); };
    $('#gx-go', v).onclick = () => gexStart(GX.pick);
    return;
  }
  if (GX.idx >= GX.queue.length) {                 // summary
    const total = GX.queue.length, score = GX.ok + GX.almost / 2;
    v.innerHTML = `<div class="card col" style="align-items:center;text-align:center">
      <div style="font-size:2.6rem">${score / total >= .8 ? '🏆' : score / total >= .6 ? '👍' : '💪'}</div>
      <div style="font-size:1.4rem;font-weight:800">${fmtN(score)} / ${total}</div>${GX.almost ? `<div class="muted small">${GX.ok} correctas + ${GX.almost} casi (½ punto cada una)</div>` : ''}
      <div class="muted">${score / total >= .8 ? '¡Muy bien!' : 'Repasa las fichas de los fallos y vuelve a intentarlo.'}</div>
      <div class="row center">${GX.wrong.length ? `<button class="btn btn-diff" id="gx-wrong">↻ Repetir los ${GX.wrong.length} fallos</button>` : ''}<button class="btn btn-grad" id="gx-again">🔀 Otra ronda</button></div>
      <button class="btn btn-ghost" id="gx-exit">← Elegir temas</button></div>`;
    if ($('#gx-wrong', v)) $('#gx-wrong', v).onclick = () => gexStart(null, shuffle([...GX.wrong]));
    $('#gx-again', v).onclick = () => gexStart(GX.pick.length ? GX.pick : [...new Set(GX.queue.map(q => q.id))]);
    $('#gx-exit', v).onclick = () => { GX.running = false; RENDER.grammar(); };
    return;
  }
  const cur = GX.queue[GX.idx], item = gexOf(cur.id)[cur.i], sec = all.find(g => g.id === cur.id) || {};
  if (item.t === 'c' && !GX.opts) GX.opts = shuffle([...item.o]);
  const shown = GX.answered ? (item.t === 'c' ? item.o[0] : (GX.verdict === 'ok' ? GX.picked.trim() : item.a[0])) : null;
  const fb = !GX.answered ? '' : GX.verdict === 'ok' ? '<div class="fb fb-ok">✓ ¡Correcto!</div>'
    : GX.verdict === 'almost' ? `<div class="fb fb-warn">≈ Casi (½ punto): revisa los acentos. Era <b>${esc(item.a[0])}</b>.</div>`
    : `<div class="fb fb-ko">✗ La respuesta correcta es <b>${esc(item.t === 'c' ? item.o[0] : item.a.join(' / '))}</b>${GX.picked && item.t === 'f' ? `<div class="small">Tu respuesta: ${esc(GX.picked)}</div>` : ''}</div>`;
  v.innerHTML = `
    <div class="row between" style="margin-bottom:10px"><span class="pill">Pregunta ${GX.idx + 1} de ${GX.queue.length}</span>
      <button class="btn btn-ghost small" id="gx-quit">✕ Salir</button><span class="pill">✓ ${fmtN(GX.ok + GX.almost / 2)} · ✗ ${GX.ko}</span></div>
    <div class="progress"><div style="width:${Math.round(100 * GX.idx / GX.queue.length)}%"></div></div>
    <div class="card col" style="margin-top:12px">
      <div class="row" style="gap:6px">${grBadge(sec)}<span class="chip" style="background:#f2efff;color:var(--primary)">${esc(sec.title || '')}</span></div>
      <div class="gx-q">${gexBlank(item.q, shown, GX.answered ? (GX.verdict === 'ok' ? 'ok' : 'ko') : '')}</div>
      ${item.t === 'c'
        ? `<div class="gx-opts">${GX.opts.map(o => { const cls = !GX.answered ? '' : o === item.o[0] ? 'right' : o === GX.picked ? 'wrong' : 'dim'; return `<button class="gx-opt ${cls}" data-o="${esc(o)}" ${GX.answered ? 'disabled' : ''}>${esc(o)}</button>`; }).join('')}</div>`
        : `<div class="row"><input class="field" id="gx-in" lang="${LANG}" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Escribe la respuesta…" style="flex:1" ${GX.answered ? `readonly value="${esc(GX.picked)}"` : ''}>${GX.answered ? '' : '<button class="btn btn-grad" id="gx-check">✓</button>'}</div>
           ${GX.answered ? '' : `<div class="accent-keys">${L_().keys.map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>`}`}
      ${fb}
      ${GX.answered ? `<div class="note"><span>💡</span><span>${esc(item.e)}</span></div><button class="btn btn-grad" id="gx-next" style="align-self:flex-end">Siguiente →</button>` : ''}
    </div>`;
  $('#gx-quit', v).onclick = () => { GX.running = false; RENDER.grammar(); };
  v.querySelectorAll('.gx-opt').forEach(b => b.onclick = () => gexAnswer(b.dataset.o));
  const inp = $('#gx-in', v);
  if (inp && !GX.answered) {
    inp.focus({ preventScroll: true });
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (inp.value.trim()) gexAnswer(inp.value); } };
    $('#gx-check', v).onclick = () => inp.value.trim() ? gexAnswer(inp.value) : toast('Escribe una respuesta primero');
    v.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const s = inp.selectionStart ?? inp.value.length; inp.value = inp.value.slice(0, s) + b.dataset.k + inp.value.slice(inp.selectionEnd ?? s); inp.focus(); inp.setSelectionRange(s + 1, s + 1); });
  }
  const nx = $('#gx-next', v); if (nx) { nx.onclick = gexNext; nx.focus({ preventScroll: true }); }
}

// ------------------------------------------------------------------ GRAMMAR (quick reference)
const GR = { q: '', open: null, lvl: 'all', mode: 'ref' };
const grammarAll = () => (window.GRAMMAR || []).filter(g => (g.lang || 'fr') === LANG);
const grLevels = g => (g.level || 'B2').split('-');
const grBadge = g => { const l = grLevels(g); return `<span class="chip lvl lvl-${l.length > 1 ? 'mix' : l[0]}" style="font-size:.7rem;padding:2px 8px;vertical-align:middle">${l.join('–')}</span>`; };
RENDER.grammar = function renderGrammar() {
  updateHeader();
  const v = $('#view-grammar'), all = grammarAll();
  if (GR.mode === 'ex') return renderGex(v);
  const strip = h => h.replace(/<[^>]+>/g, ' ');
  const q = normalize(GR.q);
  const list = all.filter(g => (GR.lvl === 'all' || grLevels(g).includes(GR.lvl)) && (!q || normalize(g.title + ' ' + strip(g.html)).includes(q)));
  const groups = [...new Set(list.map(g => g.group))];
  v.innerHTML = `
    <div class="card col">
      <div class="row between"><div style="font-size:1.4rem;font-weight:800">📖 Gramática</div><button class="btn btn-grad small" id="gx-open">✏️ Ejercicios</button></div>
      <div class="seg" id="gr-lvl" style="align-self:flex-start">${[['all', 'Todos'], ...CEFR.map(l => [l, l])].map(([k, l]) => `<button data-l="${k}" class="${GR.lvl === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <input class="search" id="gq" type="search" placeholder="Buscar: subjonctif, si, dont, futur…" value="${esc(GR.q)}">
      <div class="gram-index">${all.map(g => `<button data-g="${g.id}" class="${list.includes(g) ? '' : 'dim'}">${esc(g.title)}</button>`).join('')}</div>
    </div>
    ${groups.map(gr => `<div class="gram-group">${esc(gr)}</div>` + list.filter(g => g.group === gr).map(g => `
      <details class="card gram" id="g-${g.id}" ${GR.open === g.id || (q && list.length <= 3) ? 'open' : ''}>
        <summary>${esc(g.title)} ${grBadge(g)}</summary>
        <div class="gram-body">${g.html}</div>
        ${gexOf(g.id).length ? `<button class="btn btn-soft small" data-gxone="${g.id}" style="margin-top:12px">✏️ Practicar esta ficha (${gexOf(g.id).length})${gexPct(g.id) != null ? ` · ${gexPct(g.id)} %` : ''}</button>` : ''}
      </details>`).join('')).join('') || '<div class="card muted">Nada coincide con la búsqueda.</div>'}`;
  $('#gr-lvl', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; GR.lvl = b.dataset.l; RENDER.grammar(); };
  $('#gx-open', v).onclick = () => { GR.mode = 'ex'; GX.running = false; RENDER.grammar(); window.scrollTo({ top: 0 }); };
  v.querySelectorAll('[data-gxone]').forEach(b => b.onclick = () => { GX.pick = [b.dataset.gxone]; gexStart([b.dataset.gxone]); });
  const gq = $('#gq', v);
  gq.addEventListener('input', e => { GR.q = e.target.value; const pos = e.target.selectionStart; RENDER.grammar(); const n = $('#gq'); n.focus(); n.setSelectionRange(pos, pos); });
  $('.gram-index', v).onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const g0 = (window.GRAMMAR || []).find(x => x.id === b.dataset.g);
    if (g0 && GR.lvl !== 'all' && !grLevels(g0).includes(GR.lvl)) GR.lvl = 'all';
    GR.q = ''; GR.open = b.dataset.g; RENDER.grammar();
    const el = $(`#g-${b.dataset.g}`); if (el) { el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  };
  v.querySelectorAll('details.gram').forEach(d => d.addEventListener('toggle', () => { if (d.open) GR.open = d.id.slice(2); }));
};

// ------------------------------------------------------------------ DATA (settings, backup / sync)
function diagText() {
  return [
            `Navegador: ${navigator.userAgent}`,
            `App instalada (pantalla de inicio): ${matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'sí' : 'no'}`,
            `Voz elegida: ${frVoice ? frVoice.name + ' · ' + frVoice.lang : 'ninguna (por defecto)'}`,
            `Voces que no han sonado: ${[...badVoices].join(', ') || '—'}`,
            `Estado: ${synthState()}`, `Últimos eventos:`, ...(speechLog.length ? speechLog : ['(ninguno todavía)']),
            ``, `Todas las voces (${speechSynthesis.getVoices().length}):`,
            ...speechSynthesis.getVoices().map(v => `${/^fr/i.test(v.lang) ? '🇫🇷 ' : ''}${v.name} · ${v.lang}${v.localService === false ? ' · online' : ''}${v.default ? ' · por defecto' : ''}`),
          ].join('\n');
}
RENDER.data = function renderData() {
  updateHeader();
  const kb = Math.round((localStorage.getItem(STORAGE_KEY) || '').length / 1024), st = state.settings;
  $('#view-data').innerHTML = `
    <div class="card col">
      <div style="font-size:1.4rem;font-weight:800">⚙️ Ajustes</div>
      <div><label class="lbl">Objetivo diario (respuestas)</label>
        <div class="seg" id="goal-seg" style="margin-top:6px">${[10, 20, 30, 50].map(n => `<button data-g="${n}" class="${st.dailyGoal === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      ${canSpeak ? `<label class="check"><input type="checkbox" id="auto-speak" ${st.autoSpeak ? 'checked' : ''}> Leer la respuesta en voz alta al comprobar</label>
        <div><label class="lbl">Voz en ${L_().es} (${frVoices.length} en este dispositivo)</label>
          ${frVoices.length ? `<select class="search" id="voice-sel" style="margin-top:6px">${frVoices.map(v => `<option value="${esc(v.name)}" ${frVoice && v.name === frVoice.name ? 'selected' : ''}>${esc(v.name)} · ${esc(v.lang)}${v.localService === false ? ' · online' : ''}</option>`).join('')}</select>`
            : `<div class="muted small">No hay ninguna voz en ${L_().es} en este dispositivo${LANG === 'eu' ? ' (es lo normal: pocos sistemas traen voz en euskera), así que la app no leerá en voz alta.' : '. Mira abajo cómo añadir una.'}</div>`}</div>
        <div><label class="lbl">Velocidad</label>
          <div class="seg" id="speed-seg" style="margin-top:6px">${[[.8, 'Lenta'], [.9, 'Algo lenta'], [1, 'Normal'], [1.1, 'Rápida']].map(([n, l]) => `<button data-sp="${n}" class="${voicePref.speed === n ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="row"><button class="btn btn-soft" id="test-voice">🔊 Probar voz</button><button class="btn btn-ghost" id="test-default">🔊 Probar voz por defecto</button></div>
        <details class="voice-help" id="voice-diag"><summary>🩺 Diagnóstico de voz</summary>
          <div class="muted small" style="margin:8px 0">Pulsa «Probar voz» y luego abre esto. Si me mandas una captura, veo qué pasa.</div>
          <div class="diag">${esc(diagText())}</div>
          <button class="btn btn-soft small" id="diag-refresh" style="margin-top:8px">↻ Actualizar</button>
        </details>
        <details class="voice-help"><summary>¿Suena robótica? Cómo instalar una voz mejor</summary>
          <ul class="steps">
            <li><b>iPhone / iPad:</b> Ajustes → Accesibilidad → Contenido leído → Voces → Francés. Descarga una voz marcada como «mejorada» o «premium». Después cierra la app del todo, vuelve a abrirla y elígela aquí.</li>
            <li><b>Mac:</b> Ajustes del Sistema → Accesibilidad → Contenido leído → Voz del sistema → Gestionar voces → Francés. Descarga una voz «mejorada» o «premium» y reinicia el navegador.</li>
            <li><b>Windows:</b> abre la app en <b>Microsoft Edge</b>, que incluye voces «Natural» online muy buenas (por ejemplo, «Microsoft Denise Online (Natural)»). También puedes añadir voces en Configuración → Hora e idioma → Voz.</li>
            <li><b>Android / Chrome:</b> elige una voz «Google français». En Android, en Ajustes → Texto a voz → Motor de Google → Instalar datos de voz → Francés, descarga la voz de alta calidad.</li>
          </ul>
          <div class="muted small">Cada dispositivo tiene sus propias voces, así que la elección se guarda en cada uno por separado. Las voces «online» necesitan internet.</div>
        </details>`
        : '<div class="muted small">Este navegador no permite leer en voz alta.</div>'}
    </div>
    <div class="card col" style="margin-top:14px">
      <div style="font-size:1.2rem;font-weight:800">🔔 Recordatorio diario</div>
      <div class="muted small">Crea un evento diario en el calendario de tu móvil, que te avisará a la hora que elijas para hacer el diario y las tarjetas. Funciona sin internet y no depende de la app.</div>
      <div class="row"><input class="field" type="time" id="rem-time" value="${esc(st.reminder || '20:30')}" style="max-width:140px"><button class="btn btn-grad" id="rem-ics">📅 Añadir al calendario</button></div>
      <div class="muted small">En iPhone, al pulsar se abre el calendario: toca «Añadir todo». Para quitarlo, borra el evento «La Parlotte» (o «French Trainer» / «Lingua», si lo creaste antes) del calendario.</div>
    </div>
    ${syncCardHtml()}
    <div class="card col" style="margin-top:14px">
      <div style="font-size:1.4rem;font-weight:800">💾 Tus datos</div>
      <div class="muted">Las tarjetas y el progreso se guardan solo en este dispositivo (${state.cards.length} tarjetas, ${kb} KB).
        Para pasarlos a otro dispositivo o a la app de escritorio, exporta aquí e importa allí.</div>
      <div class="row"><button class="btn btn-grad" id="export">⬇️ Exportar progreso</button></div>
      <div class="muted small">El archivo tiene el mismo formato que <code>data/cards.json</code> de la app de escritorio.</div>
      <hr class="sep">
      <div style="font-weight:800">Importar progreso</div>
      <div class="muted small">Sustituye todas las tarjetas y el progreso de este dispositivo por los del archivo (.json).</div>
      <label class="btn btn-soft file-btn" style="width:fit-content">📂 Elegir archivo .json<input type="file" id="imp-json" accept=".json,application/json"></label>
      <hr class="sep">
      <div style="font-weight:800">Empezar de cero</div>
      <div class="muted small">Borra el progreso y vuelve al mazo inicial (frases de ejemplo, tus apuntes, temas, módulos, básico y C1).</div>
      <div><button class="btn btn-diff" id="reset">Restablecer</button></div>
    </div>
    <div class="card col" style="margin-top:14px">
      <div class="row between"><b>Versión ${APP_VERSION}</b><button class="btn btn-soft small" id="check-update">🔄 Buscar actualización</button></div>
      <div class="muted small">Si has subido archivos nuevos a GitHub y no ves los cambios, pulsa aquí.</div>
    </div>`;
  $('#goal-seg').onclick = e => { const b = e.target.closest('button'); if (!b) return; st.dailyGoal = +b.dataset.g; st.updated = Date.now(); save(); RENDER.data(); };
  if ($('#auto-speak')) $('#auto-speak').onchange = e => { st.autoSpeak = e.target.checked; st.updated = Date.now(); save(); };
  bindSyncUi();
  $('#rem-ics').onclick = () => {
    const t = $('#rem-time').value || '20:30'; st.reminder = t; st.updated = Date.now(); save();
    const blob = new Blob([icsReminder(t)], { type: 'text/calendar' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'recordatorio-french-trainer.ics'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('📅 Abre el archivo para añadir el recordatorio');
  };
  if ($('#test-voice')) $('#test-voice').onclick = () => speak(TEST_PHRASE[LANG]);
  if ($('#test-default')) $('#test-default').onclick = () => { const keep = frVoice; frVoice = null; speak(TEST_PHRASE[LANG]); frVoice = keep; };
  if ($('#diag-refresh')) $('#diag-refresh').onclick = () => { RENDER.data(); const d = $('#voice-diag'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } };
  if ($('#voice-sel')) $('#voice-sel').onchange = e => { setVoiceName(e.target.value); badVoices.delete(e.target.value); frVoice = frVoices.find(v => v.name === e.target.value) || frVoice; speak(TEST_PHRASE[LANG]); };
  if ($('#speed-seg')) $('#speed-seg').onclick = e => { const b = e.target.closest('button'); if (!b) return; voicePref.speed = +b.dataset.sp; saveVoicePref(); RENDER.data(); speak(TEST_PHRASE[LANG]); };
  $('#export').onclick = exportData;
  $('#imp-json').onchange = importData;
  $('#check-update').onclick = forceUpdate;
  $('#reset').onclick = () => {
    if (!confirm('¿Seguro? Se perderá todo el progreso de este dispositivo.')) return;
    const settings = state.settings;
    const old = state.cards.map(c => c.id), now = Date.now();
    state = initialState(); applyPacks(state); applyFixes(state); state.settings = settings;
    state.cards.forEach(c => { c.updated = now; }); old.forEach(id => { if (!state.cards.some(c => c.id === id)) state.deleted[id] = now; });
    save(); backHomeSilent(); toast('Mazo restablecido'); RENDER.data();
  };
};
function backHomeSilent() { P.running = false; P.queue = []; saveSession(); }
async function exportData() {
  const name = `french_trainer_${todayIso()}.json`;
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Archivo exportado');
}
async function importData(e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const next = normalizeState(JSON.parse(decodeFile(await f.arrayBuffer())));
    if (!next.cards.length) return toast('El archivo no contiene tarjetas');
    if (!confirm(`Se sustituirán tus ${state.cards.length} tarjetas por las ${next.cards.length} del archivo. ¿Continuar?`)) return;
    const extra = applyPacks(next); applyFixes(next);
    const now = Date.now(); next.cards.forEach(c => { c.updated = now; }); state.cards.forEach(c => { if (!next.cards.some(n => n.id === c.id)) next.deleted[c.id] = now; });
    state = next; save(); backHomeSilent(); toast(`Progreso importado${extra ? ` (+${extra} tarjetas nuevas)` : ''}`); RENDER.data();
  } catch (err) { console.error(err); toast('Archivo no válido'); }
}


// ------------------------------------------------------------------ SYNC (private GitHub Gist, free)
const SY = Object.assign({ token: '', gistId: '', last: 0 }, (() => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch { return {}; } })());
const saveSync = () => localStorage.setItem(SYNC_KEY, JSON.stringify(SY));
let syncBusy = false, syncTimer = null, syncError = '';
function schedulePush() { if (!SY.token) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(true), 8000); }
async function gh(path, opts = {}) {
  const res = await fetch(`https://api.github.com${path}`, Object.assign({}, opts, {
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${SY.token}`, 'Content-Type': 'application/json' },
  }));
  if (res.status === 401) throw new Error('El token no es válido o ha caducado.');
  if (!res.ok) { const e = new Error(`GitHub respondió ${res.status}`); e.status = res.status; throw e; }
  return res.json();
}
async function readGist(g) {
  const f = g.files && g.files[GIST_FILE]; if (!f) return null;
  const text = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
  return text ? JSON.parse(text) : null;
}
async function findOrCreateGist() {
  const list = await gh('/gists?per_page=100');
  const found = list.find(g => g.files && g.files[GIST_FILE]);
  if (found) { SY.gistId = found.id; saveSync(); return readGist(await gh(`/gists/${found.id}`)); }
  const created = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: 'French Trainer · progreso (no borrar)', public: false,
    files: { [GIST_FILE]: { content: JSON.stringify(state) } } }) });
  SY.gistId = created.id; saveSync(); return null;
}
function mergeHistory(a = [], b = []) {
  const seen = new Set(), out = [];
  [...a, ...b].forEach(h => { const k = `${h.date}|${h.session}|${h.correct}`; if (!seen.has(k)) { seen.add(k); out.push(h); } });
  return out.sort((x, y) => (x.date || '').localeCompare(y.date || ''));
}
function mergeStates(local, remote) {
  const byId = new Map(remote.cards.map(c => [c.id, c]));
  for (const c of local.cards) {
    const r = byId.get(c.id);
    if (!r) { byId.set(c.id, c); continue; }
    const win = clone((c.updated || 0) >= (r.updated || 0) ? c : r);
    win.history = mergeHistory(c.history, r.history); byId.set(c.id, win);
  }
  const deleted = Object.assign({}, remote.deleted);
  for (const [k, t] of Object.entries(local.deleted)) deleted[k] = Math.max(deleted[k] || 0, t);
  let cards = [...byId.values()].filter(c => !(deleted[c.id] >= (c.updated || 0)));
  const byKey = new Map(); // same phrase with different ids (e.g. imported on one device): keep the most practised
  for (const c of cards) {
    const k = langOf(c) + '|' + normalize(c.es) + '|' + normalize(c.fr), o = byKey.get(k);
    if (!o || c.history.length > o.history.length || (c.history.length === o.history.length && (c.updated || 0) > (o.updated || 0))) byKey.set(k, c);
  }
  cards = [...byKey.values()];
  const defis = {};
  for (const src of [local.defis, remote.defis]) for (const [day, list] of Object.entries(src)) {
    const count = l => l.reduce((m, d) => (m[d] = (m[d] || 0) + 1, m), {});
    const a = count(defis[day] || []), b = count(list); const merged = [];
    new Set([...Object.keys(a), ...Object.keys(b)]).forEach(d => { for (let i = 0; i < Math.max(a[d] || 0, b[d] || 0); i++) merged.push(d); });
    defis[day] = merged.sort();
  }
  return {
    version: 1, cards, deleted, defis,
    session_count: Math.max(local.session_count, remote.session_count),
    packs: [...new Set([...local.packs, ...remote.packs])],
    fixes: [...new Set([...local.fixes, ...remote.fixes])],
    settings: (local.settings.updated || 0) >= (remote.settings.updated || 0) ? local.settings : remote.settings,
    social: (local.social.updated || 0) >= (remote.social.updated || 0) ? local.social : remote.social,
    journal: { entries: (() => { const out = Object.assign({}, remote.journal.entries);
      for (const [d, e] of Object.entries(local.journal.entries)) if (!out[d] || (e.updated || 0) >= (out[d].updated || 0)) out[d] = e;
      return out; })() },
    tcf: { log: (() => { const out = Object.assign({}, remote.tcf.log);
      for (const [k, e] of Object.entries(local.tcf.log)) if (!out[k] || (e.updated || 0) >= (out[k].updated || 0)) out[k] = e;
      return out; })(),
      days: (() => { const out = Object.assign({}, remote.tcf.days);   // key = «fecha|dispositivo», so two phones never overwrite each other
        for (const [k, e] of Object.entries(local.tcf.days)) if (!out[k] || (e.updated || 0) >= (out[k].updated || 0)) out[k] = e;
        return out; })(),
      goal: (local.tcf.goal.updated || 0) >= (remote.tcf.goal.updated || 0) ? local.tcf.goal : remote.tcf.goal },
    route: (() => { const out = Object.assign({}, remote.route);    // «de.u01» → { passed, best, updated }
      for (const [k, e] of Object.entries(local.route)) if (!out[k] || (e.updated || 0) >= (out[k].updated || 0)) out[k] = e;
      return out; })(),
  };
}
async function syncNow(silent = false) {
  if (!SY.token || syncBusy || !navigator.onLine) return;
  syncBusy = true; clearTimeout(syncTimer); updateSyncStatus('Sincronizando…');
  try {
    let remote = null;
    if (SY.gistId) {
      try { remote = await readGist(await gh(`/gists/${SY.gistId}`)); }
      catch (e) { if (e.status === 404) { SY.gistId = ''; remote = await findOrCreateGist(); } else throw e; }
    } else remote = await findOrCreateGist();
    if (remote) {
      const before = JSON.stringify(state.cards.length) + state.session_count;
      state = mergeStates(state, normalizeState(remote)); applyPacks(state); applyFixes(state); save(true);
      if (!silent || before !== JSON.stringify(state.cards.length) + state.session_count) refreshView();
    }
    await gh(`/gists/${SY.gistId}`, { method: 'PATCH', body: JSON.stringify({ files: { [GIST_FILE]: { content: JSON.stringify(state) } } }) });
    SY.last = Date.now(); saveSync(); syncError = '';
    publishPublic().catch(() => {});
    if (!silent) toast('☁️ Sincronizado');
  } catch (e) {
    console.error(e); syncError = e.message || 'Error de red';
    if (!silent) toast(`⚠️ No se pudo sincronizar: ${syncError}`);
  } finally { syncBusy = false; updateSyncStatus(); }
}
function refreshView() {
  if (activeTab === 'practice' && P.running) { updateHeader(); return; } // never interrupt a session
  if (!document.querySelector('.modal')) RENDER[activeTab]();
}
function syncStatusText() {
  if (!SY.token) return 'No conectado';
  if (syncError) return `⚠️ ${syncError}`;
  if (!SY.last) return 'Conectado · aún sin sincronizar';
  const d = new Date(SY.last);
  return `Última sincronización: ${formatDate(isoOf(d))}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function updateSyncStatus(text) { const el = $('#sync-status'); if (el) el.textContent = text || syncStatusText(); }
function syncCardHtml() {
  if (!SY.token) return `
    <div class="card col" style="margin-top:14px">
      <div style="font-size:1.4rem;font-weight:800">☁️ Sincronizar entre dispositivos</div>
      <div class="muted small">Guarda tu progreso en un Gist privado de tu cuenta de GitHub y lo comparte entre el móvil y el ordenador. Se hace una vez en cada dispositivo:</div>
      <ol class="steps">
        <li>Abre <a href="https://github.com/settings/tokens/new?scopes=gist&description=French%20Trainer" target="_blank" rel="noopener">este enlace</a> (crear token en GitHub; inicia sesión si te lo pide).</li>
        <li>Deja marcado <b>solo</b> «gist», elige la caducidad (p. ej. 1 año) y pulsa <b>Generate token</b>.</li>
        <li>Copia el token (empieza por <code>ghp_</code>) y pégalo aquí. Usa el mismo token en todos tus dispositivos.</li>
      </ol>
      <input class="field" id="sync-token" type="password" placeholder="ghp_…" autocomplete="off" autocapitalize="off" spellcheck="false">
      <div><button class="btn btn-grad" id="sync-connect">Conectar</button></div>
      <div class="muted small">El token se guarda solo en este dispositivo y no se incluye al exportar.</div>
    </div>`;
  return `
    <div class="card col" style="margin-top:14px">
      <div style="font-size:1.4rem;font-weight:800">☁️ Sincronización activada</div>
      <div class="muted small" id="sync-status">${esc(syncStatusText())}</div>
      <div class="muted small">Se sincroniza al abrir la app, al terminar cada sesión y unos segundos después de cada cambio.</div>
      <div class="row"><button class="btn btn-grad" id="sync-now">🔄 Sincronizar ahora</button><button class="btn btn-ghost" id="sync-off">Desconectar</button></div>
    </div>`;
}
function bindSyncUi() {
  const c = $('#sync-connect');
  if (c) c.onclick = async () => {
    const t = $('#sync-token').value.trim(); if (!t) return toast('Pega primero el token');
    SY.token = t; SY.gistId = ''; SY.last = 0; saveSync(); c.disabled = true; c.textContent = 'Conectando…';
    await syncNow(false);
    if (syncError) { SY.token = ''; saveSync(); }
    RENDER.data();
  };
  const n = $('#sync-now'); if (n) n.onclick = () => syncNow(false);
  const o = $('#sync-off'); if (o) o.onclick = () => {
    if (!confirm('¿Desconectar la sincronización en este dispositivo? Tu progreso local y el de GitHub se conservan.')) return;
    Object.assign(SY, { token: '', gistId: '', last: 0, login: '', pubGistId: '', pubLast: 0, pubSig: '' }); saveSync(); syncError = ''; RENDER.data();
  };
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && SY.token && Date.now() - SY.last > 60000) syncNow(true);
  if (document.visibilityState === 'hidden' && syncTimer) syncNow(true);
});
window.addEventListener('online', () => syncNow(true));

// ------------------------------------------------------------------ FRIENDS (public stats gist + weekly ranking + trophies + 1v1 challenges)
// Each user publishes ONLY numbers (answers/correct per day, streak, challenges) in a public gist; friends read it.
const PUB_FILE = 'french_trainer_public.json';
const FR_CACHE_KEY = 'ft_friends_cache_v1';
let frCache = (() => { try { return JSON.parse(localStorage.getItem(FR_CACHE_KEY)) || {}; } catch { return {}; } })();
const saveFrCache = () => { try { localStorage.setItem(FR_CACHE_KEY, JSON.stringify(frCache)); } catch {} };
const FRS = { metric: 'ok', busy: false, pubError: '', target: 200, dur: 7 };
const touchSocial = () => { state.social.updated = Date.now(); save(); };
function dayStats() {
  const d = {};
  state.cards.forEach(c => c.history.forEach(h => { const x = d[h.date] = d[h.date] || { n: 0, ok: 0 }; x.n++; x.ok += pointsOf(h); }));
  return d;
}
function streakFrom(days) {
  const has = k => days[k] && days[k].n > 0, d = new Date();
  if (!has(isoOf(d))) d.setDate(d.getDate() - 1);
  let n = 0; while (has(isoOf(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function weekStartIso(date = new Date()) { const x = new Date(date); x.setHours(12); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return isoOf(x); }
function datesFrom(startIso, n) { const out = [], d = new Date(startIso + 'T12:00:00'); for (let i = 0; i < n; i++) { out.push(isoOf(d)); d.setDate(d.getDate() + 1); } return out; }
function isoWeekNo(iso) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); const y = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - y) / 864e5 - 3 + (y.getDay() + 6) % 7) / 7); }
function sumDays(days, dates) { let n = 0, ok = 0, active = 0; dates.forEach(k => { const x = days && days[k]; if (x && x.n) { n += x.n; ok += x.ok; active++; } }); return { n, ok, active }; }
function publicPayload() {
  const all = dayStats(), from = isoOf(new Date(Date.now() - 98 * 864e5)), days = {};
  Object.keys(all).filter(k => k >= from).forEach(k => { days[k] = all[k]; });
  const cutoff = isoOf(new Date(Date.now() - 30 * 864e5));
  return { app: 'french-trainer', v: 1, login: SY.login || '', name: state.social.name || SY.login || '', days,
    defis: Object.values(state.defis).reduce((a, l) => a + l.length, 0),
    challenges: state.social.challenges.filter(c => c.end >= cutoff) };
}
async function ensureLogin() { if (!SY.login && SY.token) { SY.login = (await gh('/user')).login; saveSync(); } return SY.login; }
async function publishPublic(force = false) {
  if (!SY.token || !state.social.publish) return;
  if (!force && Date.now() - (SY.pubLast || 0) < 5 * 60e3) return;
  try {
    await ensureLogin();
    const body = publicPayload(), sig = JSON.stringify(body);
    if (!force && sig === SY.pubSig) return;
    const content = JSON.stringify(Object.assign({ updated: Date.now() }, body));
    if (!SY.pubGistId) {
      const found = (await gh('/gists?per_page=100')).find(g => g.files && g.files[PUB_FILE]);
      if (found) SY.pubGistId = found.id;
    }
    if (SY.pubGistId) {
      try { await gh(`/gists/${SY.pubGistId}`, { method: 'PATCH', body: JSON.stringify({ files: { [PUB_FILE]: { content } } }) }); }
      catch (e) { if (e.status !== 404) throw e; SY.pubGistId = ''; }
    }
    if (!SY.pubGistId) {
      const g = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: 'French Trainer · estadísticas públicas (solo números)', public: true, files: { [PUB_FILE]: { content } } }) });
      SY.pubGistId = g.id;
    }
    Object.assign(SY, { pubLast: Date.now(), pubSig: sig }); saveSync(); FRS.pubError = '';
  } catch (e) { console.error(e); FRS.pubError = e.message || 'Error de red'; }
}
async function unpublish() {
  try {
    if (!SY.pubGistId) { const f = (await gh('/gists?per_page=100')).find(g => g.files && g.files[PUB_FILE]); if (f) SY.pubGistId = f.id; }
    if (SY.pubGistId) await fetch(`https://api.github.com/gists/${SY.pubGistId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${SY.token}`, Accept: 'application/vnd.github+json' } });
  } catch (e) { console.error(e); }
  Object.assign(SY, { pubGistId: '', pubLast: 0, pubSig: '' }); saveSync();
}
async function fetchFriend(user) {
  const key = user.toLowerCase();
  try {
    const gists = await gh(`/users/${encodeURIComponent(user)}/gists?per_page=100`);
    const g = gists.find(x => x.files && x.files[PUB_FILE]);
    if (!g) { frCache[key] = { fetched: Date.now(), error: 'Todavía no publica sus estadísticas' }; return; }
    const full = await gh(`/gists/${g.id}`), f = full.files[PUB_FILE];
    const data = JSON.parse(f.truncated ? await (await fetch(f.raw_url)).text() : f.content);
    if (data.app !== 'french-trainer') throw new Error('Formato desconocido');
    frCache[key] = { fetched: Date.now(), data };
  } catch (e) {
    frCache[key] = { fetched: Date.now(), error: e.status === 404 ? 'No existe ese usuario de GitHub' : (e.message || 'Error de red'), data: (frCache[key] || {}).data };
  }
}
async function refreshFriends(force = false) {
  if (!SY.token || FRS.busy) return;
  const todo = state.social.friends.filter(u => force || !frCache[u.toLowerCase()] || Date.now() - frCache[u.toLowerCase()].fetched > 10 * 60e3);
  if (!todo.length) return;
  FRS.busy = true; if (activeTab === 'friends') RENDER.friends();
  try { await ensureLogin(); for (const u of todo) await fetchFriend(u); } catch (e) { console.error(e); }
  FRS.busy = false; saveFrCache(); if (activeTab === 'friends') RENDER.friends();
}
function people() {
  const me = { me: true, login: (SY.login || '').toLowerCase(), name: state.social.name || 'Tú', days: dayStats() };
  const fr = state.social.friends.map(u => { const c = frCache[u.toLowerCase()]; return c && c.data ? { login: u.toLowerCase(), name: c.data.name || u, days: c.data.days || {}, challenges: c.data.challenges || [], updated: c.data.updated } : null; }).filter(Boolean);
  return [me, ...fr];
}
function trophiesFor(p, group, weeks = 12) {
  const out = [], cur = weekStartIso();
  for (let i = 1; i <= weeks; i++) {
    const ws = isoOf(new Date(new Date(cur + 'T12:00:00').getTime() - i * 7 * 864e5)), dates = datesFrom(ws, 7), wk = isoWeekNo(ws);
    const s = sumDays(p.days, dates);
    const rivals = group.map(q => sumDays(q.days, dates)).filter(x => x.n > 0);
    if (rivals.length >= 2 && s.ok > 0 && s.ok >= Math.max(...rivals.map(x => x.ok))) out.push({ icon: '🥇', label: `Ganador/a · semana ${wk}` });
    if (s.active === 7) out.push({ icon: '🔥', label: `Semana perfecta · semana ${wk}` });
    if (s.n >= 50 && s.ok / s.n >= 0.9) out.push({ icon: '🎯', label: `90 % de aciertos · semana ${wk}` });
    if (s.n >= 300) out.push({ icon: '💪', label: `Maratón (300+) · semana ${wk}` });
  }
  return out;
}
function challengeState(c, group) {
  const by = l => group.find(p => p.login === (l || '').toLowerCase());
  const today = todayIso(), n = Math.round((new Date(c.end + 'T12:00:00') - new Date(c.start + 'T12:00:00')) / 864e5) + 1, dates = datesFrom(c.start, n);
  const prog = p => { if (!p) return null; let cum = 0, reached = null; for (const k of dates) { if (k > today) break; cum += ((p.days || {})[k] || {}).ok || 0; if (!reached && cum >= c.target) reached = k; } return { cum, reached, name: p.name }; };
  const a = prog(by(c.from)), b = prog(by(c.to));
  let winner = null, done = false;
  const ra = a && a.reached && a.reached < today ? a.reached : null, rb = b && b.reached && b.reached < today ? b.reached : null;
  if (ra || rb || today > c.end) {
    done = true;
    if (ra && rb) winner = ra < rb ? 'a' : rb < ra ? 'b' : a.cum > b.cum ? 'a' : b.cum > a.cum ? 'b' : 'tie';
    else if (ra) winner = 'a'; else if (rb) winner = 'b';
    else winner = !a || !b ? null : a.cum > b.cum ? 'a' : b.cum > a.cum ? 'b' : 'tie';
  }
  return { a, b, done, winner, daysLeft: Math.max(0, Math.round((new Date(c.end + 'T12:00:00') - new Date(today + 'T12:00:00')) / 864e5) + 1) };
}
function allChallenges(group) {
  const me = (SY.login || '').toLowerCase(), seen = new Set(), out = [];
  [...state.social.challenges, ...group.filter(p => !p.me).flatMap(p => (p.challenges || []).filter(c => (c.to || '').toLowerCase() === me))]
    .forEach(c => { if (!seen.has(c.id)) { seen.add(c.id); out.push(c); } });
  return out.sort((x, y) => (y.start || '').localeCompare(x.start || ''));
}
const agoText = t => { if (!t) return 'nunca'; const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
RENDER.friends = function renderFriends() {
  updateHeader();
  const v = $('#view-friends'), so = state.social;
  if (!SY.token) {
    v.innerHTML = `<div class="card col"><div style="font-size:1.4rem;font-weight:800">👥 Amigos</div>
      <div class="muted">Para compartir estadísticas con tus amigos, primero conecta la sincronización con GitHub en <b>Datos → Sincronizar entre dispositivos</b>. Usa el mismo token.</div>
      <button class="btn btn-grad" id="go-data" style="align-self:flex-start">Ir a Datos</button></div>`;
    $('#go-data', v).onclick = () => showTab('data'); return;
  }
  refreshFriends(false);
  const group = people(), ws = weekStartIso(), wdates = datesFrom(ws, 7), today = todayIso();
  const daysLeft = 7 - wdates.indexOf(today);
  const metricLbl = { ok: 'aciertos', n: 'respuestas', active: 'días activos' };
  const rank = group.map(p => Object.assign({ p }, sumDays(p.days, wdates))).sort((a, b) => b[FRS.metric] - a[FRS.metric]);
  const max = Math.max(1, ...rank.map(r => r[FRS.metric]));
  const medal = i => ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
  const chs = allChallenges(group);
  const friendsWithData = group.filter(p => !p.me);
  v.innerHTML = `
    <div class="card col">
      <div class="row between"><div style="font-size:1.4rem;font-weight:800">👥 Amigos</div>
        <button class="btn btn-soft small" id="fr-refresh" ${FRS.busy ? 'disabled' : ''}>${FRS.busy ? 'Actualizando…' : '↻ Actualizar'}</button></div>
      <div class="muted small">Semana ${isoWeekNo(ws)} · ${daysLeft === 1 ? 'último día' : `quedan ${daysLeft} días`} · el ranking se reinicia cada lunes.</div>
      <div class="seg" id="fr-metric" style="align-self:flex-start">${Object.entries({ ok: '✓ Aciertos', n: '📝 Respuestas', active: '📅 Días' }).map(([k, l]) => `<button data-m="${k}" class="${FRS.metric === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="rank">${rank.map((r, i) => `
        <div class="rank-row ${r.p.me ? 'me' : ''}">
          <span class="rank-pos">${r[FRS.metric] ? medal(i) : '·'}</span>
          <span class="rank-name">${esc(r.p.name)}${r.p.me ? ' <span class="muted small">(tú)</span>' : ''}</span>
          <span class="rank-bar"><span style="width:${Math.round(100 * r[FRS.metric] / max)}%"></span></span>
          <span class="rank-val">${fmtN(r[FRS.metric])}</span>
        </div>`).join('')}</div>
      ${friendsWithData.length ? '' : '<div class="muted small">Añade a alguien abajo para empezar a competir.</div>'}
    </div>

    <div class="card col" style="margin-top:14px">
      <div style="font-weight:800;font-size:1.1rem">📅 Hoy</div>
      ${group.map(p => { const t = (p.days || {})[today] || { n: 0, ok: 0 }; return `<div class="row between today-row"><span><b>${esc(p.name)}</b> <span class="muted small">🔥 ${streakFrom(p.days)}</span></span><span class="muted">${t.n} respuestas · ${fmtN(t.ok)} ✓${t.n ? ` · ${Math.round(100 * t.ok / t.n)} %` : ''}</span></div>`; }).join('')}
      ${friendsWithData.length ? `<div class="muted small">Datos de tus amigos: de su última sincronización.</div>` : ''}
    </div>

    <div class="card col" style="margin-top:14px">
      <div style="font-weight:800;font-size:1.1rem">⚔️ Retos</div>
      ${chs.length ? chs.map(c => {
        const s = challengeState(c, group), mine = (c.from || '').toLowerCase() === group[0].login;
        const bar = (x, who) => x ? `<div class="ch-line"><span>${esc(x.name)}</span><span class="rank-bar"><span style="width:${Math.min(100, Math.round(100 * x.cum / c.target))}%"></span></span><span class="rank-val">${fmtN(x.cum)}/${c.target}</span></div>` : `<div class="muted small">${esc(who)}: sin datos todavía</div>`;
        const res = !s.done ? `<span class="muted small">${s.daysLeft} ${s.daysLeft === 1 ? 'día' : 'días'} restantes</span>`
          : s.winner === 'tie' ? '<b>🤝 Empate</b>' : s.winner ? `<b>🏆 Gana ${esc((s.winner === 'a' ? s.a : s.b).name)}</b>` : '<span class="muted small">Terminado</span>';
        return `<div class="challenge ${s.done ? 'done' : ''}">
          <div class="row between"><b>${c.target} aciertos · del ${formatDate(c.start)} al ${formatDate(c.end)}</b>${mine ? `<button class="icon-btn" data-delch="${esc(c.id)}" title="Borrar reto">🗑</button>` : ''}</div>
          ${bar(s.a, c.from)}${bar(s.b, c.to)}
          <div>${res}</div></div>`;
      }).join('') : '<div class="muted small">Todavía no hay retos.</div>'}
      ${friendsWithData.length && so.publish ? `
        <details class="voice-help"><summary>＋ Nuevo reto</summary>
          <div class="col" style="margin-top:10px">
            <label class="lbl">Contra</label>
            <select class="field" id="ch-to">${friendsWithData.map(p => `<option value="${esc(p.login)}">${esc(p.name)} (@${esc(p.login)})</option>`).join('')}</select>
            <label class="lbl">Meta (aciertos)</label>
            <div class="seg" id="ch-target">${[100, 200, 300, 500].map(n => `<button data-n="${n}" class="${FRS.target === n ? 'on' : ''}">${n}</button>`).join('')}</div>
            <label class="lbl">Duración</label>
            <div class="seg" id="ch-dur">${[3, 7, 14].map(n => `<button data-d="${n}" class="${FRS.dur === n ? 'on' : ''}">${n} días</button>`).join('')}</div>
            <div class="muted small">Gana quien llegue antes a la meta; si nadie llega, quien tenga más aciertos al final.</div>
            <button class="btn btn-grad" id="ch-create" style="align-self:flex-start">⚔️ Lanzar reto</button>
          </div></details>` : friendsWithData.length ? '<div class="muted small">Activa «Publicar mis estadísticas» para poder lanzar retos.</div>' : ''}
    </div>

    <div class="card col" style="margin-top:14px">
      <div style="font-weight:800;font-size:1.1rem">🏆 Vitrina de trofeos</div>
      <div class="muted small">Se ganan cada semana (lunes a domingo): 🥇 más aciertos del grupo · 🔥 7 días seguidos · 🎯 90 % de aciertos (mín. 50) · 💪 300 respuestas o más.</div>
      ${group.map(p => { const t = trophiesFor(p, group); return `<div class="trophy-row"><b>${esc(p.name)}</b> ${t.length ? `<span class="trophies">${t.map(x => `<span title="${esc(x.label)}">${x.icon}</span>`).join('')}</span>` : '<span class="muted small">— todavía ninguno</span>'}
        ${p.me && t.length ? `<details><summary class="muted small">Ver detalle</summary><ul class="small">${t.map(x => `<li>${x.icon} ${esc(x.label)}</li>`).join('')}</ul></details>` : ''}</div>`; }).join('')}
    </div>

    <div class="card col" style="margin-top:14px">
      <div style="font-weight:800;font-size:1.1rem">🙋 Tu perfil</div>
      <div><label class="lbl">Apodo (lo que verán tus amigos)</label><input class="field" id="fr-name" maxlength="24" value="${esc(so.name)}" placeholder="${esc(SY.login || 'Tu apodo')}"></div>
      <label class="check"><input type="checkbox" id="fr-publish" ${so.publish ? 'checked' : ''}> Publicar mis estadísticas</label>
      <div class="muted small">Se publican en un Gist <b>público</b> de tu cuenta${SY.login ? ` (@${esc(SY.login)})` : ''}: tu apodo, respuestas y aciertos por día (últimas 14 semanas), retos orales hechos y tus retos. <b>Nunca tus tarjetas ni tus frases.</b> Cualquiera que conozca tu usuario podría verlo. Si lo desactivas, se borra.</div>
      ${so.publish ? `<div class="muted small">${FRS.pubError ? `⚠️ ${esc(FRS.pubError)}` : `Última publicación: ${agoText(SY.pubLast)}`}</div><button class="btn btn-soft small" id="fr-pub-now" style="align-self:flex-start">📤 Publicar ahora</button>` : ''}
    </div>

    <div class="card col" style="margin-top:14px">
      <div style="font-weight:800;font-size:1.1rem">➕ Amigos</div>
      <div class="row"><input class="field" id="fr-add" placeholder="Usuario de GitHub" autocapitalize="off" autocorrect="off" style="flex:1"><button class="btn btn-grad" id="fr-add-btn">Añadir</button></div>
      <div class="muted small">Tu amigo/a tiene que usar esta app con su propia cuenta de GitHub y activar «Publicar mis estadísticas».</div>
      ${so.friends.map(u => { const c = frCache[u.toLowerCase()] || {}; return `<div class="row between friend-row"><span><b>@${esc(u)}</b> <span class="muted small">${c.error ? `⚠️ ${esc(c.error)}` : c.data ? `· ${esc(c.data.name || u)} · actualizado ${agoText(c.data.updated)}` : '· cargando…'}</span></span><button class="icon-btn" data-delfr="${esc(u)}" title="Quitar">✕</button></div>`; }).join('')}
    </div>`;

  $('#fr-refresh', v).onclick = async () => { await publishPublic(true); refreshFriends(true); };
  $('#fr-metric', v).onclick = e => { const b = e.target.closest('button'); if (!b) return; FRS.metric = b.dataset.m; RENDER.friends(); };
  $('#fr-name', v).onchange = e => { so.name = e.target.value.trim().slice(0, 24); touchSocial(); publishPublic(true).then(() => activeTab === 'friends' && RENDER.friends()); };
  $('#fr-publish', v).onchange = async e => {
    if (e.target.checked) { so.publish = true; touchSocial(); toast('Publicando…'); await publishPublic(true); toast(FRS.pubError ? `⚠️ ${FRS.pubError}` : '📤 Estadísticas publicadas'); }
    else { if (!confirm('¿Dejar de publicar? Se borrará tu Gist público de estadísticas y tus amigos dejarán de verte.')) { e.target.checked = true; return; } so.publish = false; touchSocial(); await unpublish(); toast('Estadísticas retiradas'); }
    RENDER.friends();
  };
  if ($('#fr-pub-now', v)) $('#fr-pub-now', v).onclick = async () => { await publishPublic(true); toast(FRS.pubError ? `⚠️ ${FRS.pubError}` : '📤 Publicado'); RENDER.friends(); };
  $('#fr-add-btn', v).onclick = async () => {
    const u = $('#fr-add', v).value.trim().replace(/^@/, '');
    if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(u)) return toast('Escribe un usuario de GitHub válido');
    if (u.toLowerCase() === (SY.login || '').toLowerCase()) return toast('Ese usuario eres tú 🙂');
    if (so.friends.some(x => x.toLowerCase() === u.toLowerCase())) return toast('Ya está en tu lista');
    so.friends.push(u); touchSocial(); delete frCache[u.toLowerCase()]; RENDER.friends(); await refreshFriends(true);
    const c = frCache[u.toLowerCase()]; toast(c && c.data ? `👥 ${c.data.name || u} añadido/a` : `Añadido. ${c && c.error ? c.error : ''}`);
  };
  v.querySelectorAll('[data-delfr]').forEach(b => b.onclick = () => { if (!confirm(`¿Quitar a @${b.dataset.delfr}?`)) return; so.friends = so.friends.filter(x => x !== b.dataset.delfr); touchSocial(); RENDER.friends(); });
  v.querySelectorAll('[data-delch]').forEach(b => b.onclick = () => { if (!confirm('¿Borrar este reto?')) return; so.challenges = so.challenges.filter(c => c.id !== b.dataset.delch); touchSocial(); publishPublic(true); RENDER.friends(); });
  const tg = $('#ch-target', v); if (tg) tg.onclick = e => { const b = e.target.closest('button'); if (!b) return; FRS.target = +b.dataset.n; v.querySelectorAll('#ch-target button').forEach(x => x.classList.toggle('on', x === b)); };
  const du = $('#ch-dur', v); if (du) du.onclick = e => { const b = e.target.closest('button'); if (!b) return; FRS.dur = +b.dataset.d; v.querySelectorAll('#ch-dur button').forEach(x => x.classList.toggle('on', x === b)); };
  const cc = $('#ch-create', v); if (cc) cc.onclick = async () => {
    await ensureLogin().catch(() => {});
    const start = todayIso(), end = datesFrom(start, FRS.dur)[FRS.dur - 1];
    so.challenges.push({ id: uid(), from: (SY.login || '').toLowerCase(), to: $('#ch-to', v).value, target: FRS.target, start, end, created: Date.now() });
    touchSocial(); toast('⚔️ Reto lanzado'); await publishPublic(true); RENDER.friends();
  };
};

async function forceUpdate() {
  toast('Buscando actualización…');
  try {
    const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.update();
    if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
  } catch (e) { console.error(e); }
  setTimeout(() => location.reload(), 600);
}

{ const o = RENDER.oral, sn = RENDER.sounds;
  RENDER.oral = function () { o(); speakSeg($('#view-oral'), 'oral'); };
  RENDER.sounds = function () { sn(); speakSeg($('#view-sounds'), 'sounds'); };
}
// ------------------------------------------------------------------ boot
showTab('practice');
if (packsAdded) setTimeout(() => toast(`✨ ${packsAdded} tarjetas nuevas añadidas`), 400);
setTimeout(() => syncNow(true), 800);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(console.error));
}
