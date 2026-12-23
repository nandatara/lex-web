// Lexicon: bilingual dictionaries English ↔ French, German, Spanish, Russian, from Wiktionary (via Wiktextract).
// Data (built by lex-data/tools/build_lex.py): catalog.json; L/index + shards, L/text/N.json, L/forms + shards; en-L/index + shards.
const params = new URLSearchParams(location.search);
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname) || location.protocol === 'file:';
const DATA = params.get('data') || (LOCAL ? '../lex-data/v1' : 'https://raw.githubusercontent.com/nandatara/lex-data/main/v1');
const LANGS = { fr: ['French', 'Français'], de: ['German', 'Deutsch'], es: ['Spanish', 'Español'], ru: ['Russian', 'Русский'] };
const EXAMPLES = { fr: ['aller', 'chien', 'livre', 'allions', 'yeux'], de: ['gehen', 'Haus', 'ging', 'Häuser', 'gut'], es: ['ir', 'casa', 'fue', 'tengo', 'agua'], ru: ['идти', 'дом', 'шёл', 'собаки', 'вода'] };
const EN_EXAMPLES = ['go', 'house', 'water', 'book', 'dog'];

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------------- fetching ---------------- */
const cache = new Map();
function getJSON(url) {
  if (!cache.has(url)) cache.set(url, fetch(url).then(r => { if (!r.ok) throw new Error(`${r.status} for ${url}`); return r.json(); })
    .catch(e => { cache.delete(url); throw e; }));
  return cache.get(url);
}

/* ---------------- keys (the same as build_lex.py) ---------------- */
const FOLD = { 'ß': 'ss', 'œ': 'oe', 'æ': 'ae', 'ø': 'o', 'ł': 'l', 'đ': 'd', 'ı': 'i' };
export function fold(s) {
  s = s.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
  s = [...s].map(c => FOLD[c] ?? c).join('');
  return s.replace(/[\s\-‐’'.]+/g, ' ').trim();
}
const bare = s => (/[\u0400-\u04FF]/.test(s) ? s.normalize('NFD').replace(/[\u0301\u0300]/g, '').normalize('NFC') : s);   // Russian stress marks off

/* ---------------- sharded indexes ---------------- */
function shardOf(first, key) { let lo = 0, hi = first.length - 1, k = 0; while (lo <= hi) { const m = (lo + hi) >> 1; if (first[m] <= key) { k = m; lo = m + 1; } else hi = m - 1; } return k; }
const IDX = {};
async function index(folder, name) { const id = `${folder}/${name}`; return IDX[id] || (IDX[id] = await getJSON(`${DATA}/${id}.json`)); }
async function shardRows(folder, name, k) { return getJSON(`${DATA}/${folder}/${name}-${k}.json`); }
/** rows whose key is that of s */
async function rowsFor(folder, name, s) {
  const I = await index(folder, name), key = fold(s);
  let k = shardOf(I.first, key); const out = [];
  // a key can run on into the next shard only at its start; look back one shard when the key opens this one
  for (; k < I.shards; k++) {
    const rows = await shardRows(folder, name, k);
    for (const r of rows) { const rk = fold(r[0]); if (rk === key) out.push(r); else if (rk > key) return out; }
  }
  return out;
}
async function prefix(folder, name, s, n = 10) {
  const I = await index(folder, name), key = fold(s); let k = shardOf(I.first, key); const out = [];
  for (; k < I.shards && out.length < n; k++) {
    for (const r of await shardRows(folder, name, k)) { const rk = fold(r[0]); if (rk < key) continue; if (!rk.startsWith(key)) return out; out.push(r); if (out.length >= n) return out; }
  }
  return out;
}

/* ---------------- entries ---------------- */
let CAT = null;
async function entry(l, id) {
  const starts = CAT.langs[l].starts; let lo = 0, hi = starts.length - 1, k = 0;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (starts[m] <= id) { k = m; lo = m + 1; } else hi = m - 1; }
  return (await getJSON(`${DATA}/${l}/text/${k}.json`))[id];
}

/* ---------------- state and routes: #fr/aller (French → English), #en-fr/go (English → French) ---------------- */
let st = { l: 'fr', toL: false };
try { Object.assign(st, JSON.parse(localStorage.getItem('lex-state') || '{}')); } catch (e) { /* none */ }
const keep = () => { try { localStorage.setItem('lex-state', JSON.stringify(st)); } catch (e) { /* private mode */ } };
const href = (l, toL, w) => `#${toL ? 'en-' : ''}${l}/${encodeURIComponent(w)}`;
function go(l, toL, w) { location.hash = href(l, toL, w); }
function route() {
  const m = /^#(en-)?(fr|de|es|ru)(?:\/(.*))?$/.exec(location.hash);
  if (m) { st.l = m[2]; st.toL = !!m[1]; keep(); }
  drawPair();
  clearTimeout(typing); sugg.hidden = true; suggRows = [];
  const w = m && m[3] ? decodeURIComponent(m[3]) : '';
  if (!w) return drawHome();
  q.value = w;
  return st.toL ? showEnglish(st.l, w) : showWord(st.l, w);
}
window.addEventListener('hashchange', route);

/* ---------------- the bar ---------------- */
const q = $('#q'), sugg = $('#sugg');
function drawPair() {
  document.querySelectorAll('.langs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.l === st.l)));
  const L = LANGS[st.l][1];
  $('#dir').innerHTML = st.toL ? `English → ${L} <span aria-hidden="true">⇄</span>` : `${L} → English <span aria-hidden="true">⇄</span>`;
  q.placeholder = st.toL ? 'Search an English word' : `Search ${LANGS[st.l][0]}: ${EXAMPLES[st.l].slice(0, 3).join(' · ')}`;
}
document.querySelector('.langs').onclick = e => {
  const b = e.target.closest('button[data-l]'); if (!b) return;
  st.l = b.dataset.l; keep();
  const w = q.value.trim(); if (w && st.toL) go(st.l, true, w); else { location.hash = `#${st.toL ? 'en-' : ''}${st.l}`; }
};
$('#dir').onclick = () => { st.toL = !st.toL; keep(); location.hash = `#${st.toL ? 'en-' : ''}${st.l}`; q.value = ''; q.focus(); };
const CYR = /[\u0400-\u04FF]/;

let suggRows = [], sel = -1, typing = 0;
q.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(suggest, 120); });
async function suggest() {
  const s = q.value.trim();
  if (!s) { sugg.hidden = true; return; }
  if (CYR.test(s) && (st.l !== 'ru' || st.toL)) { st.l = 'ru'; st.toL = false; keep(); drawPair(); }
  const folder = st.toL ? `en-${st.l}` : st.l;
  let rows;
  try { rows = await prefix(folder, 'index', s, 10); } catch (e) { return; }
  if (q.value.trim() !== s) return;
  suggRows = rows.map(r => ({ w: r[0], note: st.toL ? r[1].slice(0, 3).map(x => x[0]).join(', ') : '' }));
  if (!st.toL && !rows.some(r => fold(r[0]) === fold(s))) {                     // an inflected form?
    const fs = await rowsFor(st.l, 'forms', s).catch(() => []);
    if (q.value.trim() !== s) return;
    suggRows = [...fs.slice(0, 3).map(f => ({ w: f[1], form: f[0], note: `${f[3][0] || ''} of ${f[1]}` })), ...suggRows].slice(0, 10);
  }
  sel = -1;
  sugg.innerHTML = suggRows.map((x, i) => `<li role="option" data-i="${i}"><span class="w">${esc(x.form || x.w)}</span><span class="n">${esc(x.note)}</span></li>`).join('');
  sugg.hidden = !suggRows.length;
}
sugg.onmousedown = e => { const li = e.target.closest('li'); if (!li) return; e.preventDefault(); const x = suggRows[+li.dataset.i]; sugg.hidden = true; go(st.l, st.toL, bare(x.form || x.w)); };
q.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (sugg.hidden) return; e.preventDefault();
    sel = Math.max(-1, Math.min(suggRows.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1)));
    sugg.querySelectorAll('li').forEach((li, i) => li.setAttribute('aria-selected', String(i === sel)));
  } else if (e.key === 'Enter') {
    const s = q.value.trim(); if (!s) return;
    sugg.hidden = true; const x = suggRows[sel];
    if (CYR.test(s) && !x) { st.l = 'ru'; st.toL = false; }
    go(st.l, st.toL, x ? bare(x.form || x.w) : s);
  } else if (e.key === 'Escape') sugg.hidden = true;
});
q.addEventListener('blur', () => setTimeout(() => { sugg.hidden = true; }, 150));

/* ---------------- L → English ---------------- */
let token = 0;
async function showWord(l, s) {
  const t = ++token, main = $('#main');
  main.innerHTML = '<p class="loading">Looking up…</p>';
  let heads, forms;
  try { [heads, forms] = await Promise.all([rowsFor(l, 'index', s), rowsFor(l, 'forms', s).catch(() => [])]); }
  catch (e) { main.innerHTML = `<p class="err">Could not load the dictionary: ${esc(e.message)}</p>`; return; }
  if (t !== token) return;
  const exact = heads.filter(r => r[0] === s || bare(r[0]) === bare(s));
  let show = exact.length ? exact : [];
  let banner = '';
  const fExact = forms.filter(f => bare(f[0]) === bare(s) || f[0] === s);
  // exact headword, then exact form, then the same letters without accents (ete → été), then such a form
  const fUse = fExact.length ? fExact : heads.length ? [] : forms;
  if (!show.length && fUse.length) {                                 // a form: show its lemma(s)
    const lemmas = [...new Set(fUse.map(f => f[1]))];
    const lrows = (await Promise.all(lemmas.map(w => rowsFor(l, 'index', w)))).flat().filter(r => lemmas.includes(r[0]));
    if (t !== token) return;
    show = lrows;
    banner = `<div class="formnote"><b>${esc(s)}</b> is ${lemmas.length > 1 ? 'a form of these' : 'a form of'}:<ul>${
      lemmas.map(w => { const fs = fUse.filter(f => f[1] === w); return `<li><a href="${href(l, false, w)}"><b>${esc(w)}</b></a> — ${esc(fs.flatMap(f => f[3]).slice(0, 4).join('; ') || fs[0][2])}</li>`; }).join('')}</ul></div>`;
  }
  if (!show.length) show = heads;                                    // same letters, other accents (ete → été)
  if (!show.length) return notFound(l, false, s, t);
  const ids = show.flatMap(r => r[1]);
  const entries = await Promise.all(ids.map(id => entry(l, id)));
  if (t !== token) return;
  const also = banner ? [] : (exact.length ? fExact : forms).filter(f => f[1] !== show[0][0]);
  const word = show[0][0];
  main.innerHTML = `${banner}<div class="head"><h1 lang="${l}">${esc(word)}</h1><span class="lang">${LANGS[l][0]}</span></div>
    ${also.length ? `<p class="alsoform">Also a form of ${[...new Set(also.map(f => f[1]))].map(w => `<a href="${href(l, false, w)}">${esc(w)}</a> (${esc(also.find(f => f[1] === w)[3][0] || '')})`).join(', ')}.</p>` : ''}
    ${entries.map(e => drawEntry(l, e)).join('')}`;
  document.title = `${word} · ${LANGS[l][0]} · Lexicon`;
  if (show.length > 1 && show.some(r => r[0] !== word)) {
    main.querySelector('.head').insertAdjacentHTML('afterend', `<p class="alsoform">Also: ${show.filter(r => r[0] !== word).map(r => `<a href="${href(l, false, r[0])}">${esc(r[0])}</a>`).join(', ')}</p>`);
  }
}
const SHOWTAG = t => !['form-of', 'alt-of'].includes(t);
function drawEntry(l, e) {
  let lastParent = null;
  const senses = (e.s || []).map(s => {
    const g = s.g, parent = g.length > 1 ? g[0] : null, gloss = g[g.length - 1];
    let pre = '';
    if (parent && parent !== lastParent) pre = `<li class="parent">${esc(parent)}</li>`;
    lastParent = parent;
    const tags = (s.t || []).filter(SHOWTAG).map(x => `<span class="tag">${esc(x.replace(/-/g, ' '))}</span>`).join('');
    const ex = (s.x || []).map(([a, b]) => `<div class="ex"><i lang="${l}">${esc(a)}</i>${b ? ` — ${esc(b)}` : ''}</div>`).join('');
    const sy = s.sy ? `<div class="syn">Synonyms: ${s.sy.map(w => `<a href="${href(l, false, w)}">${esc(w)}</a>`).join(', ')}</div>` : '';
    return `${pre}<li${parent ? ' class="sub"' : ''}>${tags}${s.q ? `<span class="qual">(${esc(s.q)})</span> ` : ''}${esc(gloss)}${ex}${sy}</li>`;
  }).join('');
  const byLabel = new Map();
  for (const [w, lab] of e.f || []) { if (!lab) continue; byLabel.set(lab, [...(byLabel.get(lab) || []), w]); }
  const forms = byLabel.size ? `<details class="more"><summary>${e.p === 'verb' ? 'Conjugation' : 'Inflection'} (${(e.f || []).length} forms)</summary>
    <dl class="forms">${[...byLabel].map(([lab, ws]) => `<dt>${esc(lab)}</dt><dd lang="${l}">${[...new Set(ws)].map(esc).join(', ')}</dd>`).join('')}</dl></details>` : '';
  const syn = e.sy ? `<div class="syn">Synonyms: ${e.sy.map(w => `<a href="${href(l, false, w)}">${esc(w)}</a>`).join(', ')}</div>` : '';
  const der = e.d ? `<details class="more"><summary>Derived terms (${e.d.length})</summary><div class="syn">${e.d.map(w => `<a href="${href(l, false, w)}">${esc(w)}</a>`).join(', ')}</div></details>` : '';
  const ety = e.et ? `<details class="more"><summary>Etymology</summary><p class="ety">${esc(e.et)}</p></details>` : '';
  return `<section class="entry"><div class="ehead"><span class="pos">${esc(e.p)}</span><span class="hline" lang="${l}">${esc(e.h || e.w)}</span>
      ${e.ipa ? `<span class="ipa">${esc(e.ipa)}</span>` : ''}${e.au ? `<button type="button" class="play" data-au="${esc(e.au)}" title="Listen" aria-label="Listen">▶</button>` : ''}</div>
    <ol class="senses">${senses}</ol>${syn}${forms}${der}${ety}</section>`;
}
let audio = null;
$('#main').addEventListener('click', e => {
  const b = e.target.closest('.play'); if (!b) return;
  if (audio) audio.pause(); audio = new Audio(b.dataset.au); audio.play().catch(() => {});
});

/* ---------------- English → L ---------------- */
async function showEnglish(l, s) {
  const t = ++token, main = $('#main');
  main.innerHTML = '<p class="loading">Looking up…</p>';
  let rows;
  try { rows = await rowsFor(`en-${l}`, 'index', s); } catch (e) { main.innerHTML = `<p class="err">Could not load the dictionary: ${esc(e.message)}</p>`; return; }
  if (t !== token) return;
  const exact = rows.filter(r => r[0] === s), lower = rows.filter(r => r[0].toLowerCase() === s.toLowerCase());
  const use = exact.length ? exact : lower.length ? lower : rows;
  if (!use.length) return notFound(l, true, s, t);
  const word = use[0][0], items = use.flatMap(r => r[1]);
  const tab = items.filter(x => x[4] === 't'), gl = items.filter(x => x[4] === 'g');
  const groups = new Map();
  for (const x of tab) { const k = `${x[2]}|${x[1]}`; groups.set(k, [...(groups.get(k) || []), x]); }
  const tw = x => `<span class="tw"><a href="${href(l, false, bare(x[0]))}" lang="${l}">${esc(x[0])}</a>${x[3] && x[3].length ? `<span class="tg">${esc(x[3].map(g => ({ masculine: 'm', feminine: 'f', neuter: 'n', plural: 'pl', perfective: 'pf', imperfective: 'impf' }[g] || g)).join(' '))}</span>` : ''}</span>`;
  main.innerHTML = `<div class="head"><h1>${esc(word)}</h1><span class="lang">English → ${LANGS[l][0]}</span></div>
    ${[...groups].map(([k, xs]) => { const [pos, sense] = k.split('|'); return `<div class="tgroup"><h3>${pos ? `<span class="pos">${esc(pos)}</span>` : ''}${esc(sense || 'general')}</h3><div class="words">${xs.map(tw).join('')}</div></div>`; }).join('')}
    ${gl.length ? `<p class="src">${tab.length ? 'Also, from' : 'From'} the ${LANGS[l][0]} entries</p>${gl.map(x => `<div class="tgroup"><div class="words">${tw(x)} <span class="tg">${esc(x[2])}</span></div><h3>${esc(x[1])}</h3></div>`).join('')}` : ''}`;
  document.title = `${word} · English → ${LANGS[l][0]} · Lexicon`;
}

/* ---------------- not found, home ---------------- */
async function notFound(l, toL, s, t) {
  const folder = toL ? `en-${l}` : l, key = fold(s); let near = [];
  for (let n = key.length - 1; n >= 1 && !near.length; n--) near = await prefix(folder, 'index', key.slice(0, n), 12).catch(() => []);
  if (t !== token) return;
  $('#main').innerHTML = `<div class="notfound"><div class="head"><h1>${esc(s)}</h1><span class="lang">${toL ? 'English → ' + LANGS[l][0] : LANGS[l][0]}</span></div>
    <p>Not found${toL ? ` among the English words with ${LANGS[l][0]} translations` : ` in the ${LANGS[l][0]} dictionary, nor as an inflected form`}.
    <button type="button" class="linkish" id="swap">Search it ${toL ? `as ${LANGS[l][0]}` : 'as English'}</button></p>
    ${near.length ? `<p class="near">Nearby: ${near.map(r => `<a href="${href(l, toL, r[0])}">${esc(r[0])}</a>`).join('')}</p>` : ''}</div>`;
  $('#swap').onclick = () => go(l, !toL, s);
}
function drawHome() {
  token++;
  const L = CAT ? CAT.langs : {};
  $('#main').innerHTML = `<div class="home"><h2>English ↔ French, German, Spanish, Russian</h2>
    <p>Meanings with examples, pronunciation, and every inflected form: type <i>allions</i>, <i>ging</i>, <i>fue</i> or <i>шёл</i> and the dictionary finds <i>aller</i>, <i>gehen</i>, <i>ir</i>/<i>ser</i>, <i>идти</i>.</p>
    <div class="cards">${Object.entries(LANGS).map(([l, [en, nat]]) => `<button type="button" class="card" data-l="${l}"><b>${nat}</b><small>${en} → English${L[l] ? ` · ${L[l].headwords.toLocaleString()} words, ${L[l].forms.toLocaleString()} forms` : ''}</small></button>`).join('')}</div>
    <p class="examples">Try: ${EXAMPLES[st.l].map(w => `<a href="${href(st.l, false, w)}">${esc(w)}</a>`).join('')} · English: ${EN_EXAMPLES.map(w => `<a href="${href(st.l, true, w)}">${esc(w)}</a>`).join('')}</p></div>`;
  $('#main').querySelector('.cards').onclick = e => { const b = e.target.closest('.card'); if (!b) return; st.l = b.dataset.l; st.toL = false; keep(); location.hash = `#${st.l}`; q.focus(); };
  document.title = 'Lexicon · English ↔ French, German, Spanish, Russian';
}

/* ---------------- start ---------------- */
(async () => {
  try { CAT = await getJSON(`${DATA}/catalog.json`); $('#built').textContent = `Built ${CAT.built}.`; }
  catch (e) { $('#main').innerHTML = `<p class="err">Could not load the catalogue from ${esc(DATA)}: ${esc(e.message)}</p>`; return; }
  route();
})();
