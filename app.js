(function () {
"use strict";
/* Walking the Word: the original prototype's stations and look, with Psalm 1 (KJV, NLT or AMP, from API.Bible), seven habits,
   and the garden of approved pictures from the register. All wording lives in passage.json. */
var TEST = /[?&]test=1(&|$)/.test(location.search);
var KEY = TEST ? "wtw:test:v2" : "wtw:v2";
var CAP = 6;
var D, P, H, N, FLAT, LITTLE = [];
var PICS = { saved: 0, on: false };

function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function fmt(s, o) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return o[k] !== undefined ? o[k] : m; }); }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function today() { return iso(new Date()); }
function dlocal(s) { try { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }); } catch (e) { return s; } }
function shuffle(a) { var b = a.slice(); for (var i = b.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = b[i]; b[i] = b[j]; b[j] = t; } return b; }
function src(it) { return "pictures/" + encodeURI(it.file); }
function item(day) { return D.items[day - 1]; }

/* ---------- state ---------- */
function blank(name, journey) {
  return { name: name || "", started: false, size: 0, revealed: 0, done: [], days: [], verses: [], refl: [], acts: [], procl: [], notes: [], journey: journey || 1, voice: "", tr: "", little: false, last: "", doneDay: 1,
    tele: { stumbles: 0, invites: 0, accepted: 0, kept: 0, help: 0, gcDone: 0, paths: [] } };
}
var mem = null;
function loadState() {
  var b = blank(), o = null;
  try { var r = localStorage.getItem(KEY); if (r) { o = JSON.parse(r); } } catch (e) { o = mem; }
  if (o) { for (var k in o) { b[k] = o[k]; } if (o.doneDay === undefined) { b.doneDay = (b.revealed || 0) + 1; } }
  return b;
}
function save() { mem = JSON.parse(JSON.stringify(S)); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
var S, V = { screen: "home", st: 0, view: 0 };
var shell = document.getElementById("shell");
/* the stations that make up today's walk: all seven, or the short walk for little ones */
function act() { var o = []; H.forEach(function (h, i) { if (!S.little || LITTLE.indexOf(h.key) >= 0) { o.push(i); } }); return o; }
function nDone() { return act().filter(function (i) { return S.done[i]; }).length; }
function nextOpen() { var a = act(); for (var k = 0; k < a.length; k++) { if (!S.done[a[k]]) { return a[k]; } } return -1; }
function finished() { return S.revealed >= N; }
/* pace: one day of the journey per calendar day. After a day is finished the walk rests until the date changes. */
function resting() { return !!S.last && S.last === today(); }
function rollover() { if (!resting() && S.doneDay !== S.revealed + 1) { S.done = []; S.doneDay = S.revealed + 1; save(); } }
function dayIx() { return Math.max(0, Math.min(N - 1, resting() ? S.revealed - 1 : S.revealed)); }
function allVerses() { return P.passage.stanzas.reduce(function (a, st) { return a.concat(st.map(function (x) { return x[0]; })); }, []); }
/* the verse in focus rotates by day: it leads Memorise, Study and Proclaim */
function focusV() { var vs = allVerses(); return vs[dayIx() % vs.length]; }
function dayQs() {
  var vs = allVerses(), v = focusV(), nx = vs[(vs.indexOf(v) + 1) % vs.length], Q = P.study.questions;
  return Q.filter(function (q) { return q.verse === v; }).concat(Q.filter(function (q) { return q.verse === nx; }).slice(0, 1));
}

/* ---------- speech: device voice, paced by punctuation, or a recording when one is supplied ---------- */
var speakToken = 0, timers = [], medTimer = null, audioEl = null;
var PAUSE = { ",": 300, ";": 500, ":": 500, ".": 800, "?": 800, "!": 800 };
function speechOK() { try { return "speechSynthesis" in window && "SpeechSynthesisUtterance" in window; } catch (e) { return false; } }
function voices() { try { return window.speechSynthesis.getVoices().filter(function (v) { return /^en/i.test(v.lang); }); } catch (e) { return []; } }
function pickVoice() {
  var vs = voices(); if (!vs.length) { return null; }
  if (S.voice) { for (var i = 0; i < vs.length; i++) { if (vs[i].name === S.voice) { return vs[i]; } } }
  var good = /natural|neural|premium|enhanced|online/i;
  var rank = function (v) { return (good.test(v.name) ? 0 : 2) + (/en[-_]GB/i.test(v.lang) ? 0 : 1); };
  return vs.slice().sort(function (a, b) { return rank(a) - rank(b); })[0];
}
var noVoice = false;
function stopSpeech() { speakToken++; try { var ss = window.speechSynthesis; if (ss.speaking || ss.pending) { ss.cancel(); } } catch (e) {} timers.forEach(clearTimeout); timers = []; if (audioEl) { audioEl.pause(); } }
function stopAll() { stopSpeech(); clearInterval(medTimer); }
function chunks(line) { var m = line.match(/[^,;:.?!]+[,;:.?!]*/g); return m ? m.map(function (s) { return s.trim(); }).filter(Boolean) : [line]; }
function after(text) { var c = text.slice(-1); return PAUSE[c] || 400; }
/* list = [{text, pause}] phrases; onPhrase(i) fires as phrase i begins */
function playPhrases(list, onPhrase, onEnd, onSilent, wait) {
  stopSpeech();
  var tok = speakToken, i = 0, useVoice = speechOK() && !noVoice;
  if (!useVoice && onSilent) { onSilent(); }
  function speakChunks(cs, k, done) {
    if (tok !== speakToken) { return; }
    if (k >= cs.length) { done(); return; }
    var text = cs[k], ms = Math.max(900, text.length * 75), finishedC = false, started = false;
    var next = function () { if (finishedC || tok !== speakToken) { return; } finishedC = true; timers.push(setTimeout(function () { speakChunks(cs, k + 1, done); }, after(text))); };
    if (!useVoice) { timers.push(setTimeout(next, ms)); return; }
    try {
      var u = new SpeechSynthesisUtterance(text), v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = "en-GB"; }
      u.rate = 0.85; u.onstart = function () { started = true; }; u.onend = next; u.onerror = next;
      try { window.speechSynthesis.resume(); } catch (e2) {}
      window.speechSynthesis.speak(u);
    } catch (e) { useVoice = false; if (onSilent) { onSilent(); } timers.push(setTimeout(next, ms)); return; }
    timers.push(setTimeout(function () { if (!started && !finishedC) { try { window.speechSynthesis.cancel(); } catch (e) {} useVoice = false; noVoice = true; if (onSilent) { onSilent(); } timers.push(setTimeout(next, ms)); } }, 2500));
    timers.push(setTimeout(next, ms + 9000));
  }
  function step() {
    if (tok !== speakToken) { return; }
    if (i >= list.length) { onEnd(); return; }
    var idx = i++; onPhrase(idx);
    speakChunks(chunks(list[idx].text), 0, function () { timers.push(setTimeout(step, list[idx].pause || 0)); });
  }
  /* iPhones refuse speech that first starts from a timer. So a silent word is spoken inside the tap to unlock the
     voice; the reading itself then follows after the pause (wait, in ms). With no wait it starts in the tap. */
  if (wait) {
    if (useVoice) { try { var pr = new SpeechSynthesisUtterance("."); pr.volume = 0; pr.rate = 1; window.speechSynthesis.speak(pr); } catch (e3) {} }
    timers.push(setTimeout(step, wait));
  } else { step(); }
}
var LEAD = 1500;
/* lines of the passage, with a longer pause at the end of each verse */
function lines() { return FLAT.map(function (l) { return { text: l.text, pause: l.last ? 1200 : 0 }; }); }
function playRecording(onLine, onEnd) {
  stopSpeech();
  var a = P.audio, cues = a.cues || [];
  if (!audioEl) { audioEl = new Audio(); }
  audioEl.src = a.src; audioEl.currentTime = 0;
  audioEl.ontimeupdate = function () { var t = audioEl.currentTime, k = -1; for (var i = 0; i < cues.length; i++) { if (t >= cues[i]) { k = i; } } onLine(k); };
  audioEl.onended = function () { onEnd(); };
  audioEl.onerror = function () { onEnd(true); };
  var p = audioEl.play(); if (p && p.catch) { p.catch(function () { onEnd(true); }); }
}

/* ---------- garden ---------- */
/* Replays reveals 1..n. A maturation item takes the place of the latest item of its own entry in its band. */
function gardenAt(n) {
  var g = {}; D.bands.forEach(function (b) { g[b.key] = []; });
  for (var i = 0; i < n; i++) {
    var it = D.items[i], L = g[it.band];
    if (it.type === "Maturation") {
      var j = L.length - 1; while (j >= 0 && L[j].it.entry !== it.entry) { j--; }
      if (j >= 0) { L[j] = { it: it, changed: true }; continue; }
      L.push({ it: it, changed: true });
    } else { L.push({ it: it, changed: false }); }
  }
  return g;
}
var WAVE = '<svg class="wave" viewBox="0 0 600 14" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14V9Q75 0 150 6T300 6T450 5T600 7V14Z"/></svg>';
function med(x, fresh) {
  return '<button class="med' + (fresh ? " new" : "") + '" data-act="page" data-i="' + x.it.day + '" aria-label="' + esc(x.it.name) + '"><img src="' + esc(src(x.it)) + '" alt="' + esc(x.it.name) + '" data-file="' + esc(x.it.file) + '" width="200" height="200">' +
    (x.changed ? '<span class="tag">changed</span>' : "") + (TEST && x.it.review ? '<span class="tag review">awaiting review</span>' : "") + "</button>";
}
function garden(n, fresh) {
  var g = gardenAt(n), s = '<div class="garden" id="garden" role="group" aria-label="Garden on day ' + n + '">';
  var first = true;
  D.bands.forEach(function (b) {
    var L = g[b.key], shown = L.slice(-CAP);
    if (!L.length) { return; }
    s += '<div class="layer ' + b.key + '" data-band="' + b.key + '">' + (first ? "" : WAVE) + '<span class="lname">' + esc(b.label) + "</span>";
    shown.forEach(function (x) { s += med(x, fresh && x.it.day === n); });
    if (L.length > CAP) { s += '<span class="more">+' + (L.length - CAP) + " in the almanac</span>"; }
    s += "</div>"; first = false;
  });
  return s + "</div>";
}
/* ---------- the valley: seven natural landmarks, one per station. Each wakes when its station is walked. ---------- */
function land(fresh, all) {
  var a = act(), n = all ? a.length : nDone();
  function g(key, shared, dry, live) {
    var i = -1; H.forEach(function (h, k) { if (h.key === key) { i = k; } });
    return '<g class="lm' + (all || S.done[i] ? " on" : "") + (fresh === i ? " fresh" : "") + '" data-lm="' + key + '">' + shared + '<g class="dryv">' + dry + '</g><g class="live">' + live + "</g></g>";
  }
  var s = '<svg class="land" id="land" viewBox="0 0 600 230" role="img" aria-label="The valley: ' + n + " of " + a.length + ' places awake">';
  /* read: the morning light */
  s += g("read", "", '<circle cx="96" cy="118" r="20" class="c-dry" opacity=".35"/>',
    '<circle cx="96" cy="58" r="38" class="c-lamp" opacity=".22"/><circle cx="96" cy="58" r="22" class="c-lamp"/><path d="M96 10v12M96 94v12M48 58h12M132 58h12M62 24l9 9M121 83l9 9M130 24l-9 9M71 83l-9 9" stroke="var(--lamp)" stroke-width="3" stroke-linecap="round" fill="none"/>');
  s += '<path class="c-hill" opacity=".6" d="M0 150Q90 105 200 140T400 128T600 142V230H0Z"/>';
  s += '<path class="c-dust" d="M0 165Q150 150 300 165T600 160V230H0Z"/>';
  s += '<path class="c-leaf" style="opacity:' + (0.1 + 0.75 * n / a.length).toFixed(2) + '" d="M0 165Q150 150 300 165T600 160V230H0Z"/>';
  s += '<path d="M8 206Q110 189 160 199T310 195T455 200T592 193" fill="none" stroke="var(--surface)" stroke-width="7" stroke-linecap="round" opacity=".5"/>';
  /* hear: the spring, and the stream it feeds */
  s += g("hear", '<ellipse cx="55" cy="183" rx="26" ry="9" class="c-rock"/><path d="M40 183Q55 152 70 183Z" class="c-rock"/>',
    '<path class="s-dry" stroke-width="2" d="M38 194l7-5 6 4 8-6"/>',
    '<path d="M60 201Q110 189 160 199T310 195T455 200T592 193" class="s-water" stroke-width="6" stroke-linecap="round" opacity=".75"/><path class="s-water" stroke-width="5" stroke-linecap="round" d="M55 160q-8 10-3 23"/><ellipse cx="52" cy="193" rx="24" ry="6" class="c-water"/><ellipse cx="52" cy="193" rx="12" ry="3" fill="none" stroke="var(--surface)" opacity=".6"/>');
  /* study: the grove */
  s += g("study", '<path d="M150 186V156M170 186V152M193 186V156" stroke="var(--ink)" stroke-width="4" stroke-linecap="round" opacity=".75"/>',
    '<path class="s-dry" stroke-width="2.5" stroke-linecap="round" d="M150 156l-8-12M150 156l8-12M170 152l-9-14M170 152l9-14M170 152v-18M193 156l-8-12M193 156l8-12"/>',
    '<circle cx="150" cy="148" r="14" class="c-leaf"/><circle cx="170" cy="140" r="18" class="c-leaf"/><circle cx="193" cy="149" r="13" class="c-leaf"/>');
  /* memorise: the stepping stones */
  s += g("memorise", "",
    '<ellipse cx="252" cy="181" rx="7" ry="3.5" class="c-rock" opacity=".55"/><ellipse cx="287" cy="214" rx="7" ry="3.5" class="c-rock" opacity=".55"/><ellipse cx="301" cy="180" rx="6" ry="3" class="c-rock" opacity=".55"/><ellipse cx="262" cy="212" rx="6" ry="3" class="c-rock" opacity=".55"/>',
    '<ellipse cx="262" cy="186" rx="8" ry="4" class="c-rock"/><ellipse cx="272" cy="193" rx="8" ry="4" class="c-rock"/><ellipse cx="282" cy="200" rx="8" ry="4" class="c-rock"/><ellipse cx="292" cy="207" rx="8" ry="4" class="c-rock"/><path d="M257 185h8M267 192h8M277 199h8M287 206h8" stroke="var(--surface)" stroke-width="1.5" stroke-linecap="round" opacity=".7" fill="none"/>');
  /* meditate: the still pool */
  s += g("meditate", "", '<ellipse cx="380" cy="183" rx="30" ry="9" class="c-dry" opacity=".5"/><path class="s-dry" stroke-width="2" d="M363 183l8-3 6 4 9-4 8 3"/>',
    '<ellipse cx="380" cy="183" rx="30" ry="9" class="c-water"/><ellipse cx="369" cy="182" rx="5" ry="2.5" class="c-leaf"/><ellipse cx="391" cy="185" rx="6" ry="3" class="c-leaf"/>');
  /* apply: the good soil */
  s += g("apply", "", '<ellipse cx="500" cy="180" rx="44" ry="11" class="c-dry" opacity=".45"/><path class="s-dry" stroke-width="2" stroke-dasharray="3 4" d="M466 178l14 4 12-5 14 5 12-4 14 3"/>',
    '<ellipse cx="500" cy="180" rx="44" ry="11" class="c-soil"/><path d="M464 177q36-7 72 0M462 182q38-7 76 0M468 187q32-6 64 0" stroke="var(--surface)" stroke-width="1.5" fill="none" opacity=".45"/><path d="M478 177v-9M500 175v-11M522 177v-9" stroke="var(--leaf)" stroke-width="2.5" stroke-linecap="round"/><path d="M478 169q-7-1-8-7 7 0 8 7zM478 169q7-1 8-7-7 0-8 7zM500 165q-8-1-9-8 8 0 9 8zM500 165q8-1 9-8-8 0-9 8zM522 169q-7-1-8-7 7 0 8 7zM522 169q7-1 8-7-7 0-8 7z" class="c-leaf"/>');
  /* proclaim: seeds on the wind */
  var seed = function (x, y) { return '<path d="M' + x + " " + y + "v-9M" + x + " " + (y - 9) + "l-5-5M" + x + " " + (y - 9) + "l5-5M" + x + " " + (y - 9) + 'v-7" stroke="var(--ink)" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".75"/><ellipse cx="' + x + '" cy="' + (y + 2) + '" rx="2" ry="3.2" class="c-lamp"/>'; };
  s += g("proclaim", '<path d="M566 190V160" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round" opacity=".75"/>',
    '<circle cx="566" cy="154" r="8" class="c-dry"/>',
    '<circle cx="566" cy="156" r="4" class="c-dry"/>' + seed(540, 128) + seed(505, 96) + seed(462, 112) + seed(420, 72) + seed(372, 92) + seed(325, 56) +
    '<path d="M330 104q40-14 80 0t70-6M395 44q30-10 60 0t50-4" class="s-water" stroke-width="2" stroke-linecap="round" opacity=".4"/>');
  return s + "</svg>";
}

/* ---------- small view helpers ---------- */
function btn(act, label, cls, extra) { return '<button class="btn' + (cls ? " " + cls : "") + '" data-act="' + act + '"' + (extra || "") + ">" + esc(label) + "</button>"; }
function back() { return '<button class="btn quiet" data-act="home" style="align-self:flex-start">‹ Back to the garden</button>'; }
function head(i) { var h = H[i]; return back() + '<div class="stack"><div class="label">' + esc(h.label + " · " + h.purpose) + '</div><h2 data-focus>' + esc(h.name) + '</h2><p class="muted">' + esc(h.prompt) + "</p></div>"; }
function header() {
  var sizes = [0, 1, 2].map(function (n) { return '<button data-act="size" data-i="' + n + '" aria-pressed="' + (S.size === n) + '" aria-label="Text size ' + (n + 1) + '" style="font-size:' + (0.85 + n * 0.2) + 'rem">A</button>'; }).join("");
  return '<div class="top"><button class="brand" data-act="home">Walking the Word</button><div class="ctrls"><div class="sizes" role="group" aria-label="Text size">' + sizes + "</div></div></div>";
}
function testbar() {
  if (!TEST) { return ""; }
  return '<div class="testbar" id="testbar"><b>Test mode</b><label>Skip to day <input id="skipN" type="number" min="0" max="' + N + '" inputmode="numeric"></label>' + btn("skip", "Go", "alt") + btn("fill", "Complete today", "alt") + btn("newday", "Open next day", "alt") + "</div>";
}
function footer() { return '<div class="foot">' + btn("almanac", "Almanac", "quiet") + btn("journal", "Faith Journal", "quiet") + btn("notes", "Playtest notes", "quiet") + btn("about", "About", "quiet") + "</div>" + apiCredit(); }
/* API.Bible Starter plan terms: a visible citation and hyperlink to https://api.bible in the app */
function apiCredit() { return '<p class="apicredit">Powered by <a href="https://api.bible" target="_blank" rel="noopener">API.Bible</a></p>'; }
function credit() { return P.passage.copyright.map(function (c) { return '<p class="credit">' + esc(c) + "</p>"; }).join(""); }
/* the chosen translation becomes P.passage; its own study questions and meditation line come with it */
function useTr(code) {
  var T = P.translations, t = T[code] || T[P.default_translation];
  P.passage = t; P.study.questions = t.questions; P.meditate.phrase_line = t.phrase_line;
  FLAT = [];
  t.stanzas.forEach(function (st) { st.forEach(function (v) { v[1].forEach(function (tx, li) { FLAT.push({ v: v[0], text: tx, last: li === v[1].length - 1 }); }); }); });
  return t.code;
}
/* API.Bible Fair Use Management System: report each time Scripture is shown (tracker loaded in index.html) */
function fumsView() { try { if (P.passage.fums && window.fums) { window.fums("trackView", P.passage.fums); } } catch (e) {} }
function verseText(v) { return P.passage.stanzas.reduce(function (a, st) { return a.concat(st); }, []).filter(function (x) { return x[0] === v; })[0][1]; }
function passage(kind) {
  var out = P.passage.heading ? '<p class="vhead">' + esc(P.passage.heading) + "</p>" : "", k = 0;
  P.passage.stanzas.forEach(function (st) {
    st.forEach(function (v) {
      out += '<span class="v"><span class="vn" aria-hidden="true">' + v[0] + "</span>";
      v[1].forEach(function (t, li) {
        var i = k++, cls = "ph" + (li ? " cont" : ""), act;
        if (kind === "hear") { act = "hear-ph"; if (V.hear.idx === i) { cls += " now"; } }
        else { act = "read-ph"; if (V.read.lit.indexOf(i) >= 0) { cls += " lit"; } }
        out += '<button class="' + cls + '" data-act="' + act + '" data-i="' + i + '">' + esc(t) + "</button>";
      });
      out += "</span>";
    });
  });
  return out;
}
function weekDots() {
  var d = new Date(), dow = (d.getDay() + 6) % 7, mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow), n = 0, h = "";
  var f = null; try { f = new Intl.DateTimeFormat("en-GB", { weekday: "narrow" }); } catch (e) {}
  for (var i = 0; i < 7; i++) {
    var di = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i), on = S.days.indexOf(iso(di)) >= 0;
    if (on) { n++; }
    h += '<span class="dot' + (on ? " on" : "") + '">' + (f ? esc(f.format(di)) : "") + "</span>";
  }
  return { html: h, n: n };
}
function seeds() { return '<div class="seeds" aria-hidden="true">' + act().map(function (i) { return '<span class="seed' + (S.done[i] ? " on" : "") + '"></span>'; }).join("") + "</div>"; }

/* ---------- views ---------- */
function viewWelcome() {
  return '<div class="hero">' + land(-1, true) + '<div class="copy"><h1 data-focus>Walking the Word</h1><p class="muted">' + esc(P.opening_line) + '</p><p id="introLine">' + esc(P.intro_line || "") + '</p></div><div style="height:14px"></div></div>' +
    '<div class="card"><label for="nameIn"><b>Your name</b> <span class="muted small">(optional)</span></label><input type="text" id="nameIn" autocomplete="given-name" maxlength="40" value="' + esc(S.name) + '"><div class="row">' + btn("begin", "Begin the walk") + "</div></div>";
}
function gardenCard() {
  var s = '<div class="stack"><div class="label">The garden</div>' + garden(V.view, V.fresh);
  V.fresh = false;
  if (S.revealed > 0) {
    s += '<div class="daysel"><button class="btn alt" data-act="day-prev" aria-label="Previous day">‹</button><input type="range" id="dayRange" min="0" max="' + S.revealed + '" value="' + V.view + '" aria-label="Garden on day"><button class="btn alt" data-act="day-next" aria-label="Next day">›</button>' + btn("day-today", "Today", "alt") + '</div><p class="muted small">Garden on day <span id="dayOut">' + V.view + "</span></p>";
  } else { s += '<p class="muted small" id="gardenEmpty">Finish today’s walk and the first picture grows here.</p>'; }
  return s + "</div>";
}
function viewHome() {
  var a = act(), nd = nDone(), next = nextOpen(), wk = weekDots(), rest = resting(), day = rest ? S.revealed : Math.min(S.revealed + 1, N);
  V.view = Math.min(V.view, S.revealed);
  var h = '<div class="hero">' + land(-1) + '<div class="copy"><p class="label" id="dayLabel">' + (S.name ? esc(S.name) + " · " : "") + (finished() ? "Journey complete" : "Day " + day + (rest ? " · complete" : "")) + (S.journey > 1 ? " · journey " + S.journey : "") + '</p></div><div style="height:14px"></div></div>';
  if (finished()) { return h + '<div class="card"><h2>The garden is complete.</h2><p>You have walked every day of the journey.</p></div>' + gardenCard() + weekCard(wk); }
  h += '<div class="card"><div class="label">Passage for today</div><h2>' + esc(P.passage.reference) + '</h2><p class="muted small">' + (P.passage.heading ? esc(P.passage.heading) + " · today’s verse: " : "Today’s verse: ") + focusV() + "</p>" + seeds();
  if (rest) { h += '<p id="restMsg" role="status"><b>Today’s walk is complete.</b> A new day opens tomorrow. You can walk any station again until then.</p>'; }
  else {
    h += '<p class="muted small">' + nd + " of " + a.length + " habits today. Walk all " + a.length + " today and something new grows.</p>";
    h += next >= 0 ? '<div class="row">' + btn("next", nd ? "Continue the walk" : "Begin the walk") + "</div>" : "";
  }
  h += '<div class="tabs" role="group" aria-label="Length of walk"><button class="tab" data-act="walk" data-i="0" aria-pressed="' + !S.little + '">Everyone · ' + H.length + ' habits</button><button class="tab" data-act="walk" data-i="1" aria-pressed="' + !!S.little + '">With little ones · ' + LITTLE.length + " habits</button></div></div>";
  h += gardenCard();
  h += '<div class="stack"><div class="label">' + (S.little ? "A short walk with little ones" : H.length + " ways to walk") + '</div><div class="stations">';
  a.forEach(function (i) {
    var s = H[i];
    h += '<button class="station" data-act="open" data-i="' + i + '" data-station="' + s.key + '"><span><span class="label">' + esc(s.label + " · " + s.purpose) + '</span><br><span class="nm">' + esc(s.name) + '</span><br><span class="bl">' + esc(s.prompt) + '</span></span><span class="badge' + (S.done[i] ? " ok" : "") + '" aria-hidden="true">' + (S.done[i] ? "✓" : "") + "</span></button>";
  });
  return h + "</div></div>" + weekCard(wk);
}
function weekCard(wk) { return '<div class="card soft"><div class="label">This week</div><div class="week"><div class="dots">' + wk.html + '</div><span class="muted small">' + wk.n + " of 7 days</span></div></div>"; }

function viewHear() {
  var h = V.hear, rec = !!(P.audio && P.audio.src && !h.recFailed), voice = rec || (speechOK() && !noVoice && !h.silent), pb = P.prayer_before;
  var s = head(0);
  if (!h.prayed) {
    s += '<div class="card soft"><p class="muted small">' + esc(pb.intro) + '</p><p class="prayer" style="text-align:left;font-size:1.15rem">' + esc(h.little ? pb.little : pb.family) + "</p>" + (h.ready ? '<p class="countin" id="countIn" role="status">Get ready. Be still…</p>' : "") + '<div class="row">' +
      btn("pray-listen", "Listen to the prayer", "alt") + btn("pray-done", "Amen, let’s go", "") + btn("pray-swap", h.little ? "Longer prayer" : "Shorter prayer", "quiet") + "</div></div>";
  }
  s += '<div class="card"><p>Press Listen and let the words wash over you. Tap any line to hear it again.</p>';
  if (!voice) { s += '<p class="note">This device has no English voice, so the lines light up at a reading pace instead.</p>'; }
  if (!rec && speechOK() && voices().length > 1) {
    var cur = pickVoice();
    s += '<label class="small muted" for="voiceSel">Voice</label><select id="voiceSel">' + voices().map(function (v) { return '<option' + (cur && v.name === cur.name ? " selected" : "") + ">" + esc(v.name) + "</option>"; }).join("") + "</select>";
  }
  if (h.ready && h.prayed) { s += '<p class="countin" id="countIn" role="status">Get ready. Be still…</p>'; }
  s += '<div class="row" id="listenRow">' + btn("hear-play", h.playing ? "Stop" : (h.heard ? "Listen again" : "Listen"));
  if (h.heard || h.taps >= 3) { s += btn("finish", "Done", "alt", ' data-i="0"'); }
  s += "</div>";
  s += '<h3>' + esc(P.passage.reference) + '</h3><div class="scripture">' + passage("hear") + "</div>" + credit();
  return s + "</div>";
}
function viewRead() {
  var tot = FLAT.length, n = V.read.lit.length;
  var s = head(1) + '<div class="card"><p>Read each line aloud, slowly, and tap it. Every line you read brings light to the garden.</p><h3>' + esc(P.passage.reference) + '</h3><div class="scripture">' + passage("read") + "</div>" + credit();
  s += '<div class="meter" aria-hidden="true"><i style="width:' + Math.round(100 * n / tot) + '%"></i></div><p class="muted small" role="status">' + n + " of " + tot + " lines read</p>";
  return s + '<div class="row">' + btn("finish", "Done", "", ' data-i="1"' + (n === tot ? "" : " disabled")) + "</div></div>";
}
function viewStudy() {
  var st = V.study, Q = P.study, all = st.qs.every(function (q, i) { return st.ans[i] === q.answer; });
  var h = head(2) + '<div class="card soft"><h3>' + esc(Q.context_title) + "</h3><p>" + esc(Q.context) + "</p></div>";
  h += '<div class="card"><p>' + esc(Q.intro) + "</p>";
  st.qs.forEach(function (q, i) {
    var ok = st.ans[i] === q.answer;
    h += '<div class="match' + (ok ? " ok" : "") + '"><div class="q">' + esc(q.q) + '</div><div class="chips">';
    q.options.forEach(function (o, oi) { h += '<button class="chip' + (ok && oi === q.answer ? " on" : "") + '" data-act="study" data-r="' + i + '" data-g="' + oi + '" aria-pressed="' + (ok && oi === q.answer) + '"' + (ok ? " disabled" : "") + ">" + esc(o) + "</button>"; });
    h += "</div>" + (ok ? '<div class="note good" role="status">' + esc(Q.ok) + "</div>" : (st.wrong[i] ? '<div class="note warm" role="status">' + esc(fmt(Q.hint, { v: q.verse })) + "</div>" : "")) + "</div>";
  });
  return h + '</div><p class="muted small">' + esc(Q.cross) + '</p><div class="row">' + btn("finish", "Done", "", ' data-i="2"' + (all ? "" : " disabled")) + "</div>";
}
/* memorise */
function splitWords(t) {
  var w = t.trim().split(/\s+/), g = [];
  for (var i = 0; i < w.length; i += 2) { g.push(w.slice(i, i + 2).join(" ")); }
  if (g.length > 1 && g[g.length - 1].split(" ").length === 1) { var last = g.pop(); g[g.length - 1] += " " + last; }
  return g;
}
function piecesOf(v) { var o = []; verseText(v).forEach(function (t) { o = o.concat(splitWords(t)); }); return o; }
function newMem(v, hints) {
  var pc = piecesOf(v), tray = pc.map(function (t, i) { return { id: i, t: t }; }), tries = 0;
  do { tray = shuffle(tray); tries++; } while (tries < 10 && tray.length > 1 && tray.every(function (s, i) { return s.id === i; }));
  var m = { v: v, phase: hints ? "stones" : "look", pc: pc, tray: tray, placed: [], stumbles: 0, peek: !!hints, invited: false, declined: false, wob: -1, nudge: false, hints: !!hints, gc: null };
  if (hints) { var k = tray.findIndex(function (s) { return s.t === pc[0]; }); if (k >= 0) { m.placed.push(tray.splice(k, 1)[0]); } }
  return m;
}
function picLines(v) { var p = P.memorise.pictures[String(v)]; if (!p) { return []; } var o = []; p.forEach(function (d, i) { if (d) { o.push({ line: i, day: d }); } }); return o; }
function picOpts(v, day) { var ex = shuffle(P.memorise.distractors[String(v)].filter(function (x) { return x !== day; })).slice(0, 3); return shuffle(ex.concat([day])); }
function picBtn(day, ok, act) { var it = item(day); return '<button class="pic' + (ok ? " ok" : "") + '" data-act="' + act + '" data-id="' + day + '"' + (ok === null ? "" : ok ? " disabled" : "") + '><img src="' + esc(src(it)) + '" alt=""><span>' + esc(it.name) + "</span></button>"; }
function viewMem() {
  var m = V.mem, h = head(3), vs = P.passage.stanzas.reduce(function (a, st) { return a.concat(st.map(function (x) { return x[0]; })); }, []);
  h += '<div class="tabs" role="group">' + vs.map(function (v) { return '<button class="tab" data-act="mem-verse" data-i="' + v + '" aria-pressed="' + (m.v === v) + '">Verse ' + v + "</button>"; }).join("") + "</div>";
  var vt = '<div class="scripture">' + verseText(m.v).map(function (t, i) { return '<span class="ph' + (i ? " cont" : "") + '" style="cursor:default;border:0">' + esc(t) + "</span>"; }).join("") + "</div>";
  if (m.phase === "look") { return h + '<div class="card"><p>Read this verse slowly, twice, out loud if you can. Then cover it and rebuild it from memory.</p>' + vt + '<div class="row">' + btn("mem-ready", "Cover it, I’m ready") + "</div></div>"; }
  if (m.phase === "gc") { return h + viewGC(); }
  if (m.phase === "done") {
    var rec = S.verses.filter(function (x) { return x.v === m.v; })[0];
    return h + '<div class="card"><div class="label">Well done</div><h2>The stones are in place.</h2>' + vt + '<p>This verse now sits in your journal under Verses I Carry.</p><p class="muted small">A gentle reminder to revisit it: ' + esc(dlocal(rec ? rec.due : today())) + '.</p><div class="row">' + btn("finish", "Done", "", ' data-i="3"') + "</div></div>";
  }
  var slots = "";
  m.placed.forEach(function (p) { slots += '<span class="slot placed">' + esc(p.t) + "</span>"; });
  for (var i = m.placed.length; i < m.pc.length; i++) { slots += '<span class="slot" aria-hidden="true">' + (i + 1) + "</span>"; }
  var tray = m.tray.map(function (s) { return '<button class="stone' + (m.wob === s.id ? " wob" : "") + '" data-act="stone" data-i="' + s.id + '">' + esc(s.t) + "</button>"; }).join("");
  m.wob = -1;
  var s = h + '<div class="card"><p>Tap the stones in order to cross the stream.</p>';
  if (m.hints) { s += '<p class="note">Hints are on: the verse stays in view.</p>'; }
  if (m.peek) { s += vt; }
  s += '<div class="river"><div class="slots">' + slots + '</div><div class="tray">' + tray + "</div></div>";
  if (m.nudge) { s += '<p class="note warm" role="status">That stone belongs a little later. Try another.</p>'; }
  if (m.invited && !m.declined) {
    s += '<div class="invite" role="group"><h3>These words are still settling in.</h3><p>Would you like to walk this verse another way? It is short and kind.</p><div class="row">' + btn("mem-accept", "Yes, let’s walk it") + btn("mem-keep", "Keep trying", "alt") + "</div></div>";
  }
  s += '<div class="row">' + btn("mem-peek", m.peek ? "Cover it again" : "Peek at the verse", "alt") + btn("mem-help", "Help me go deeper", "quiet") + "</div></div>";
  return s;
}
function viewGC() {
  var m = V.mem, g = m.gc, s = '<div class="card"><div class="label">Another way to walk it</div>', lines = verseText(m.v);
  if (g.step === "choose") {
    var paths = [];
    if (picLines(m.v).length) { paths.push([0, "Picture it", "See the lines as pictures from the garden."]); }
    paths.push([1, "Pray it", "Turn the verse into a short prayer."]);
    paths.push([2, "Share it", "Say the verse to someone."]);
    s += '<p>Nothing is lost and nothing is graded. Choose a way to walk this verse again.</p><div class="stack">';
    paths.forEach(function (p) { s += '<button class="path-card" data-act="gc-path" data-i="' + p[0] + '"><b>' + esc(p[1]) + '</b><span class="muted">' + esc(p[2]) + "</span></button>"; });
    return s + "</div></div>";
  }
  if (g.step === "pic") {
    var pl = picLines(m.v)[g.i];
    s += '<p>Choose the picture that fits this line.</p><div class="phrase">' + esc(lines[pl.line]) + '</div><div class="pics">';
    g.opts.forEach(function (d) { s += picBtn(d, g.ok && d === pl.day ? true : (g.ok ? false : null), "gc-pic"); });
    s += "</div>";
    if (g.ok) { s += '<p class="note good" role="status">That fits.</p><div class="row">' + btn("gc-picnext", "Next") + "</div>"; }
    else if (g.wrong) { s += '<p class="note warm" role="status">Look at the line again. What does it show?</p>'; }
    return s + "</div>";
  }
  if (g.step === "say") {
    s += '<p>Now say each line aloud while you look at its picture.</p><div class="pics">';
    picLines(m.v).forEach(function (pl) { var it = item(pl.day); s += '<div class="pic" style="cursor:default"><img src="' + esc(src(it)) + '" alt=""><span>' + esc(lines[pl.line]) + "</span></div>"; });
    return s + '</div><div class="row">' + btn("gc-say", "Next") + "</div></div>";
  }
  if (g.step === "pray") { return s + '<p>Pray this slowly, line by line.</p><div class="prayer">' + esc(P.memorise.prayers[m.v - 1]) + '</div><div class="row">' + btn("gc-amen", "Amen") + "</div></div>"; }
  if (g.step === "share") { return s + '<p>Say this verse to a parent, a friend, or anyone nearby who will listen. If you are alone, say it to God out loud.</p><div class="scripture"><span class="v">' + esc(lines.join(" ")) + '</span></div><div class="row">' + btn("gc-shared", "I said it") + "</div></div>"; }
  return s + '<p>These words are still settling in, and that is all right.</p><div class="row">' + btn("gc-return", "Return to the stones") + "</div></div>";
}
function viewMed() {
  var m = V.med, Q = P.meditate, ph = verseText(Q.phrase_verse)[Q.phrase_line], s = head(4);
  if (m.phase === "breathe") {
    return s + '<div class="card"><p>' + esc(Q.intro) + '</p><div class="phrase">' + esc(ph) + '</div><div class="breath"><div class="circle" aria-hidden="true"></div></div><div class="cap" id="cap" role="status">Breathe in</div><div class="row">' + btn("med-ready", "I’m ready", "alt") + "</div></div>";
  }
  var chips = Q.words.map(function (w, i) { return '<button class="chip" data-act="med-word" data-i="' + i + '" aria-pressed="' + (m.word === i) + '">' + esc(w) + "</button>"; }).join("");
  return s + '<div class="card"><div class="phrase">' + esc(ph) + '</div><p>' + esc(Q.choose) + '</p><div class="chips">' + chips + '</div><label class="sr" for="mednote">' + esc(Q.note) + '</label><textarea id="mednote" data-bind="med.note" placeholder="' + esc(Q.note) + '">' + esc(m.note) + '</textarea><div class="row">' + btn("med-done", "Done", "", m.word === null ? " disabled" : "") + "</div></div>";
}
function viewApply() {
  var a = V.ap, Q = P.apply, h = head(5);
  if (a.step === "pick") {
    h += '<div class="card"><p>' + esc(Q.intro) + '</p><div class="stack">';
    Q.cards.forEach(function (c, i) { h += '<button class="path-card" data-act="ap-card" data-i="' + i + '"><span>' + esc(c) + "</span></button>"; });
    return h + "</div></div>";
  }
  if (a.step === "report") {
    return h + '<div class="card"><div class="phrase">' + esc(Q.cards[a.card]) + '</div><p>Come back later and note how it went. (In this prototype you can note it right now.)</p><div class="stack">' + btn("ap-report", "I did it", "", ' data-i="0"') + btn("ap-report", "I did a smaller version", "alt", ' data-i="1"') + btn("ap-report", "I couldn’t get to it", "alt", ' data-i="2"') + "</div></div>";
  }
  if (a.step === "barrier") {
    h += '<div class="card"><p>What made it hard? There is no wrong answer.</p><div class="chips">';
    ["No time", "It felt awkward", "I forgot", "I wasn’t sure what to do"].forEach(function (b, i) { h += '<button class="chip" data-act="ap-barrier" data-i="' + i + '">' + esc(b) + "</button>"; });
    return h + "</div></div>";
  }
  if (a.step === "reframe") {
    return h + '<div class="card"><p>Here is a smaller version of the same action:</p><div class="phrase">' + esc(Q.small) + '</div><p>What does this psalm say about why this matters?</p><label class="sr" for="apref">Your thoughts (optional)</label><textarea id="apref" data-bind="ap.reflect" placeholder="Your thoughts (optional)">' + esc(a.reflect) + '</textarea><div class="row">' + btn("ap-commit", "Choose how to continue") + "</div></div>";
  }
  if (a.step === "commit") {
    return h + '<div class="card"><p>Choose how to continue</p><div class="stack">' + btn("ap-keep", "Keep this action") + btn("ap-new", "Choose a new one", "alt") + "</div></div>";
  }
  return h + '<div class="card"><p>' + esc(Q.thanks) + '</p><div class="row">' + btn("finish", "Done", "", ' data-i="5"') + "</div></div>";
}
function viewProclaim() {
  var pr = V.pr, Q = P.proclaim, h = head(6), vs = P.passage.stanzas.reduce(function (a, st) { return a.concat(st.map(function (x) { return x[0]; })); }, []);
  h += '<div class="card"><p>' + esc(Q.intro) + '</p><div class="tabs" role="group">' + vs.map(function (v) { return '<button class="tab" data-act="pr-verse" data-i="' + v + '" aria-pressed="' + (pr.v === v) + '">Verse ' + v + "</button>"; }).join("") + "</div>";
  h += '<div class="scripture">' + verseText(pr.v).map(function (t, i) { return '<span class="ph' + (i ? " cont" : "") + '" style="cursor:default;border:0">' + esc(t) + "</span>"; }).join("") + '</div><p class="muted small">Psalm 1:' + pr.v + " (" + esc(P.passage.code) + ")</p><p>" + esc(Q.say) + "</p>";
  h += '<label for="prwho"><b>' + esc(Q.who) + '</b></label><input type="text" id="prwho" data-bind="pr.who" maxlength="60" value="' + esc(pr.who) + '">';
  h += '<div class="row">' + btn("pr-said", Q.said) + btn("pr-send", Q.send, "alt") + '</div><p class="note" id="prmsg" role="status">' + esc(pr.msg || "") + "</p>";
  if (pr.did) { h += '<div class="row">' + btn("finish", "Done", "", ' data-i="6"') + "</div>"; }
  return h + "</div>";
}
function viewRestored() {
  var i = V.st, n = nDone(), next = nextOpen();
  return '<div class="hero">' + land(i) + '<div style="height:14px"></div></div><div class="card"><div class="label">' + n + " of " + act().length + " habits today</div>" + seeds() + "<h2 data-focus>" + esc(H[i].restored) + '</h2><div class="row">' + (next >= 0 ? btn("next", "Next") + btn("home", "Back to the garden", "alt") : btn("home", "Back to the garden")) + "</div></div>";
}
function viewAlmanac() {
  var rev = D.items.slice(0, S.revealed), h = back() + '<h2 data-focus>Almanac</h2><p class="muted">' + (rev.length ? rev.length + " revealed so far." : "Nothing revealed yet. Walk all 7 habits to grow the first thing in the garden.") + '</p><div class="agrid" id="almanacGrid">';
  rev.forEach(function (it) { h += '<figure data-day="' + it.day + '">' + med({ it: it, changed: it.type === "Maturation" }).replace('width="200"', 'loading="lazy" width="200"') + "<figcaption>" + it.day + ". " + esc(it.name) + "</figcaption></figure>"; });
  return h + "</div>";
}
function viewPage() {
  var it = item(V.page);
  var row = function (k, v) { return v ? "<dt>" + esc(k) + "</dt><dd>" + esc(String(v)) + "</dd>" : ""; };
  return '<button class="btn quiet" data-act="page-back" style="align-self:flex-start">‹ Back</button><div class="card"><img class="pagepic" src="' + esc(src(it)) + '" alt="' + esc(it.name) + '"><h2 data-focus>' + esc(it.name) + "</h2><p>" +
    (it.type === "Maturation" ? '<span class="flag">changed</span>' : "") + (TEST && it.review ? '<span class="flag review">awaiting review</span>' : "") + "</p>" +
    (it.plant ? '<p class="note"><i>For looking, not eating.</i></p>' : "") +
    '<dl class="facts">' + row("Journey day", it.day) + row("Genesis day", it.gday) + row("Entry", it.entry + " · " + it.family) + row("Region", it.region) + row("Type", it.type) + row("Anchor", it.anchor) + row("Reference", it.ref) + "</dl></div>";
}
function viewJournal() {
  var h = back() + '<h2 data-focus>Faith Journal</h2>';
  if (!S.verses.length && !S.refl.length && !S.acts.length && !S.procl.length) { h += '<div class="card"><p class="muted">Your reflections, verses you carry, actions and the people you shared with will gather here.</p></div>'; }
  if (S.verses.length) {
    h += '<div class="card"><div class="label">Verses I Carry</div>';
    S.verses.forEach(function (x) { h += '<div class="entry"><b>Psalm 1:' + x.v + '</b><div class="scripture" style="font-size:1.1rem">' + esc(verseText(x.v).join(" ")) + '</div><span class="muted small">Revisit: ' + esc(dlocal(x.due)) + "</span></div>"; });
    h += "</div>";
  }
  if (S.refl.length) {
    h += '<div class="card"><div class="label">Reflections</div>';
    S.refl.forEach(function (x) { h += '<div class="entry"><span class="muted small">' + esc(dlocal(x.d)) + " · " + esc(x.ref) + "</span>" + (x.word ? "<b>" + esc(x.word) + "</b>" : "") + (x.note ? "<p>" + esc(x.note) + "</p>" : "") + "</div>"; });
    h += "</div>";
  }
  if (S.acts.length) {
    var rl = { did: "I did it", smaller: "I did a smaller version", barrier: "I couldn’t get to it" };
    h += '<div class="card"><div class="label">Actions</div>';
    S.acts.forEach(function (x) { h += '<div class="entry"><span class="muted small">' + esc(dlocal(x.d)) + " · " + esc(rl[x.result] || "") + "</span><p>" + esc(x.text) + "</p></div>"; });
    h += "</div>";
  }
  if (S.procl.length) {
    h += '<div class="card"><div class="label">Shared</div>';
    S.procl.forEach(function (x) { h += '<div class="entry"><span class="muted small">' + esc(dlocal(x.d)) + " · Psalm 1:" + x.v + "</span>" + (x.who ? "<p>" + esc(x.who) + "</p>" : "") + "</div>"; });
    h += "</div>";
  }
  return h;
}
var PTQ = ["The game felt encouraging.", "When I got stuck, I felt invited, not scolded.", "I knew what to do without help.", "I would walk again tomorrow.", "The reading voice was easy to listen to."];
var AGES = ["Age 4–7 (with a grown-up)", "Age 8–12", "Age 13+", "Adult"];
function viewNotes() {
  var pt = V.pt, h = back() + '<h2 data-focus>Playtest notes</h2><div class="card"><p>Help us make this kind and clear. Nothing here is a test of you.</p>';
  PTQ.forEach(function (q, qi) {
    h += "<fieldset><legend>" + esc(q) + '</legend><div class="scale" role="radiogroup">';
    for (var n = 1; n <= 5; n++) { h += '<label><input type="radio" name="q' + qi + '" value="' + n + '"' + (pt.q[qi] === n ? " checked" : "") + "><span>" + n + "</span></label>"; }
    h += '</div><div class="row small muted" style="justify-content:space-between"><span>Not at all</span><span>Very much</span></div></fieldset>';
  });
  h += '<fieldset><legend>Who played?</legend><div class="chips">';
  AGES.forEach(function (a, i) { h += '<button class="chip" data-act="pt-age" data-i="' + i + '" aria-pressed="' + (pt.age === i) + '">' + esc(a) + "</button>"; });
  h += '</div></fieldset><label for="ptw"><b>One word for how you felt when you got stuck</b></label><input type="text" id="ptw" data-bind="pt.word" value="' + esc(pt.word) + '"><label for="ptc"><b>What would you change?</b></label><textarea id="ptc" data-bind="pt.change">' + esc(pt.change) + '</textarea><div class="row">' + btn("pt-save", "Save notes") + "</div>";
  if (pt.saved) {
    h += '<p class="note good" role="status">Saved on this device.</p><label class="sr" for="ptout">Copy notes</label><textarea id="ptout" readonly rows="10">' + esc(pt.saved) + '</textarea><div class="row">' + btn("pt-copy", "Copy notes", "alt") + '</div><p class="note" id="ptmsg" role="status">' + esc(pt.msg || "") + "</p>";
  }
  return h + "</div>";
}
function viewAbout() {
  return back() + '<h2 data-focus>About this prototype</h2><div class="card"><p>One passage, 7 habits, and a garden that grows in the order of Genesis 1: one new thing for each day you finish the walk, and one day of the journey for each calendar day.</p><p>The journey is ' + N.toLocaleString("en-GB") + ' days long, one picture for each.</p><p>Listening uses your device’s voice at a slow pace, unless a recording has been added.</p><p>Your progress, journal and notes stay on this device.</p>' +
    '<p class="muted small" id="picsSaved">' + (PICS.on ? "Pictures saved for offline use: " + PICS.saved + " of " + N + "." : "") + "</p>" +
    '<div class="label">Bible translation</div><div class="tabs" role="group" aria-label="Bible translation">' + Object.keys(P.translations).map(function (c) { var t = P.translations[c]; return '<button class="tab" data-act="tr" data-tr="' + esc(c) + '" aria-pressed="' + (P.passage.code === c) + '" title="' + esc(t.name) + '">' + esc(c) + "</button>"; }).join("") + "</div>" +
    '<p class="muted small">' + esc(P.passage.reference) + "</p>" + (P.passage.copyright_full || P.passage.copyright).map(function (c) { return '<p class="credit">' + esc(c) + "</p>"; }).join("") + apiCredit() + '<div class="row">' + btn("new-journey", "New journey", "alt") + btn("reset", "Reset", "alt") + '</div><p class="muted small">New journey starts again from day 1 and keeps your name and journal. Reset clears everything on this device.</p></div>';
}
function body() {
  if (!S.started) { return viewWelcome(); }
  switch (V.screen) {
    case "home": return viewHome();
    case "restored": return viewRestored();
    case "almanac": return viewAlmanac();
    case "page": return viewPage();
    case "journal": return viewJournal();
    case "notes": return viewNotes();
    case "about": return viewAbout();
    case "st": return [viewHear, viewRead, viewStudy, viewMem, viewMed, viewApply, viewProclaim][V.st]();
  }
  return "";
}

/* ---------- render ---------- */
function keyOf(el) { return ["data-act", "data-i", "data-r", "data-g", "data-id"].map(function (a) { return el.getAttribute(a) || ""; }).join(":"); }
function render(focusHeading) {
  rollover();
  var ae = document.activeElement, prev = (!focusHeading && ae && ae.getAttribute && ae.getAttribute("data-act")) ? keyOf(ae) : null;
  shell.innerHTML = testbar() + (S.started ? header() : "") + '<main id="main">' + body() + "</main>" + (S.started ? footer() : "") + revealHtml();
  if (focusHeading) {
    var hd = shell.querySelector("[data-focus]");
    if (hd) { hd.setAttribute("tabindex", "-1"); hd.focus({ preventScroll: true }); }
    window.scrollTo(0, 0);
  } else if (prev) {
    var els = shell.querySelectorAll("[data-act]");
    for (var i = 0; i < els.length; i++) { if (keyOf(els[i]) === prev && !els[i].disabled) { els[i].focus({ preventScroll: true }); break; } }
  }
}
/* the reveal: short and quiet, closes itself */
var R = null, revealTimer = null;
function revealHtml() {
  if (!R) { return ""; }
  return '<div class="reveal" id="reveal" data-act="reveal-close" role="dialog" aria-live="polite"><figure><img id="revealImg" src="' + esc(src(R)) + '" alt="' + esc(R.name) + '"><figcaption id="revealCap">' + esc(R.name) + (R.type === "Maturation" ? " · changed" : "") + '</figcaption><span class="small">Day ' + R.day + " · something new in the garden</span></figure></div>";
}
function showReveal(it) { R = it; clearTimeout(revealTimer); revealTimer = setTimeout(hideReveal, 2800); }
function hideReveal() { clearTimeout(revealTimer); if (R) { R = null; render(); } }

function go(screen, focus) { stopAll(); if (V.screen === "home" && screen !== "home") { try { history.pushState({ s: screen }, ""); } catch (e) {} } V.screen = screen; render(focus !== false); }
function goHome() { stopAll(); V.screen = "home"; render(true); }
function openStation(i) {
  stopAll();
  if (V.screen === "home") { try { history.pushState({ s: "st" }, ""); } catch (e) {} }
  V.screen = "st"; V.st = i; fumsView();
  V.hear = { idx: -1, heard: false, playing: false, taps: 0, silent: false, prayed: false, little: !!S.little, recFailed: false };
  V.read = { lit: [] };
  V.med = { phase: "breathe", word: null, note: "", tick: 0 };
  var qs = dayQs(); V.study = { qs: qs, ans: qs.map(function () { return null; }), wrong: qs.map(function () { return false; }) };
  V.ap = { step: "pick", card: null, barrier: null, reflect: "" };
  V.mem = newMem(focusV(), false);
  V.pr = { v: focusV(), who: "", did: false, msg: "" };
  if (H[i].key === "meditate") { startBreath(); }
  render(true);
}
function startBreath() {
  clearInterval(medTimer); V.med.tick = 0;
  medTimer = setInterval(function () {
    if (V.screen !== "st" || H[V.st].key !== "meditate" || V.med.phase !== "breathe") { clearInterval(medTimer); return; }
    V.med.tick++;
    if (V.med.tick >= 6) { clearInterval(medTimer); V.med.phase = "choose"; render(); return; }
    var c = document.getElementById("cap"); if (c) { c.textContent = V.med.tick % 2 === 0 ? "Breathe in" : "Breathe out"; }
  }, 4000);
}
function finishDay() {
  S.revealed++; S.last = today(); V.view = S.revealed; V.fresh = true; save();
  V.screen = "home"; showReveal(item(S.revealed)); render(true);
}
function complete(i) {
  S.done[i] = true;
  var t = today(); if (S.days.indexOf(t) < 0) { S.days.push(t); }
  stopAll();
  if (!resting() && nextOpen() < 0 && S.revealed < N) { finishDay(); return; }
  save();
  V.screen = "restored"; V.st = i;
  render(true);
}
function recordVerse(v) {
  if (S.verses.some(function (x) { return x.v === v; })) { return; }
  var d = new Date(); d.setDate(d.getDate() + 1);
  S.verses.push({ v: v, date: today(), due: iso(d) }); save();
}
function tapStone(id) {
  var m = V.mem, k = m.tray.findIndex(function (s) { return s.id === id; });
  if (k < 0) { return; }
  var s = m.tray[k], want = m.pc[m.placed.length];
  if (s.t === want) {
    m.tray.splice(k, 1); m.placed.push(s); m.nudge = false;
    if (m.placed.length === m.pc.length) { m.phase = "done"; recordVerse(m.v); }
  } else {
    m.stumbles++; S.tele.stumbles++; m.nudge = true; m.wob = id;
    if (m.stumbles >= 2 && !m.invited && !m.declined) { m.invited = true; S.tele.invites++; }
    if (m.stumbles === 5 && m.declined) { m.declined = false; m.invited = true; S.tele.invites++; }
    save();
  }
  render();
}
function summary() {
  var pt = V.pt, t = S.tele, q = pt.q.map(function (x) { return x === null ? "-" : x; });
  return ["Walking the Word playtest", "Passage: " + P.passage.reference, "Who: " + (pt.age === null ? "-" : AGES[pt.age])]
    .concat(PTQ.map(function (x, i) { return x + " (1-5): " + q[i]; }))
    .concat(["Word for getting stuck: " + (pt.word || "-"), "Change: " + (pt.change || "-"),
      "Times stuck: " + t.stumbles + " | Invitations shown: " + t.invites + " | Accepted: " + t.accepted + " | Kept trying: " + t.kept + " | Asked for help: " + t.help + " | Other ways finished: " + t.gcDone + " | Paths: " + (t.paths.join(", ") || "-"),
      "Days walked: " + S.revealed + " | Habits today: " + nDone() + "/" + act().length + (S.little ? " (little ones)" : "")]).join("\n");
}
function copyText(txt, ok, fail) { try { navigator.clipboard.writeText(txt).then(ok, fail); } catch (e) { fail(); } }

/* ---------- events ---------- */
shell.addEventListener("click", function (e) {
  var el = e.target.closest ? e.target.closest("[data-act]") : null;
  if (!el || el.disabled) { return; }
  var a = el.getAttribute("data-act"), i = parseInt(el.getAttribute("data-i"), 10), r = parseInt(el.getAttribute("data-r"), 10), gi = parseInt(el.getAttribute("data-g"), 10), id = parseInt(el.getAttribute("data-id"), 10);
  var m = V.mem, ap = V.ap, d = today();
  switch (a) {
    case "reveal-close": hideReveal(); break;
    case "begin": { var ni = document.getElementById("nameIn"); S.name = ni ? ni.value.trim() : ""; S.started = true; save(); V.screen = "home"; render(true); break; }
    case "home": goHome(); break;
    case "open": openStation(i); break;
    case "next": { var n = nextOpen(); if (n >= 0) { openStation(n); } else { goHome(); } break; }
    case "almanac": case "journal": case "notes": case "about":
      if (a === "notes" && !V.pt) { V.pt = { q: PTQ.map(function () { return null; }), age: null, word: "", change: "", saved: "", msg: "" }; }
      go(a); break;
    case "page": if (i <= S.revealed) { V.pageFrom = V.screen; V.page = i; go("page"); } break;
    case "page-back": stopAll(); V.screen = V.pageFrom || "home"; render(true); break;
    case "tr": { var tc = el.getAttribute("data-tr"); if (P.translations[tc]) { S.tr = useTr(tc); save(); render(); } break; }
    case "size": S.size = i; document.documentElement.setAttribute("data-size", String(i)); save(); render(); break;
    case "day-prev": V.view = Math.max(0, V.view - 1); render(); break;
    case "day-next": V.view = Math.min(S.revealed, V.view + 1); render(); break;
    case "day-today": V.view = S.revealed; render(); break;
    case "skip": { var sn = document.getElementById("skipN"), k2 = Math.max(0, Math.min(N, parseInt(sn && sn.value, 10) || 0)); S.revealed = k2; S.done = []; S.doneDay = k2 + 1; S.last = ""; S.started = true; V.view = k2; save(); goHome(); break; }
    case "newday": S.last = ""; save(); goHome(); break;
    case "walk": S.little = i === 1; save(); if (!resting() && nextOpen() < 0 && S.revealed < N) { finishDay(); } else { render(); } break;
    case "fill": { S.last = ""; rollover(); var aa = act(); aa.forEach(function (j, k) { if (k < aa.length - 1) { S.done[j] = true; } }); save(); complete(aa[aa.length - 1]); break; }
    case "pray-listen": V.hear.ready = true; render(); playPhrases([{ text: V.hear.little ? P.prayer_before.little : P.prayer_before.family, pause: 0 }], function () { V.hear.ready = false; render(); }, function () {}, null, LEAD); break;
    case "pray-swap": V.hear.little = !V.hear.little; render(); break;
    case "pray-done": stopSpeech(); V.hear.prayed = true; V.hear.ready = false; render(); break;
    case "hear-play":
      if (V.hear.playing) { stopSpeech(); V.hear.playing = false; V.hear.ready = false; V.hear.idx = -1; render(); break; }
      V.hear.playing = true; V.hear.prayed = true; render();
      if (P.audio && P.audio.src && !V.hear.recFailed) {
        playRecording(function (k) { if (k !== V.hear.idx) { V.hear.idx = k; render(); } }, function (failed) { V.hear.idx = -1; V.hear.playing = false; if (failed) { V.hear.recFailed = true; } else { V.hear.heard = true; } render(); });
      } else {
        V.hear.ready = true; render();
        playPhrases(lines(), function (k) { V.hear.ready = false; V.hear.idx = k; render(); }, function () { V.hear.idx = -1; V.hear.heard = true; V.hear.playing = false; render(); }, function () { V.hear.silent = true; render(); }, LEAD);
      }
      break;
    case "hear-ph":
      V.hear.taps++; V.hear.playing = false; V.hear.ready = false;
      playPhrases([{ text: FLAT[i].text, pause: 0 }], function () { V.hear.idx = i; render(); }, function () { V.hear.idx = -1; render(); }, function () { V.hear.silent = true; render(); });
      break;
    case "read-ph": if (V.read.lit.indexOf(i) < 0) { V.read.lit.push(i); } render(); break;
    case "finish": complete(i); break;
    case "study": if (gi === V.study.qs[r].answer) { V.study.ans[r] = gi; V.study.wrong[r] = false; } else { V.study.wrong[r] = true; } render(); break;
    case "mem-verse": V.mem = newMem(i, false); render(); break;
    case "mem-ready": m.phase = "stones"; render(); break;
    case "mem-peek": m.peek = !m.peek; render(); break;
    case "stone": tapStone(i); break;
    case "mem-accept": S.tele.accepted++; save(); m.invited = false; m.phase = "gc"; m.gc = { step: "choose" }; render(true); break;
    case "mem-keep": S.tele.kept++; save(); m.invited = false; m.declined = true; render(); break;
    case "mem-help": S.tele.help++; save(); m.phase = "gc"; m.gc = { step: "choose" }; render(true); break;
    case "gc-path":
      S.tele.paths.push(["picture", "pray", "share"][i]); save();
      m.gc = { step: ["pic", "pray", "share"][i], i: 0, ok: false, wrong: false, opts: null };
      if (i === 0) { m.gc.opts = picOpts(m.v, picLines(m.v)[0].day); }
      render(true); break;
    case "gc-pic":
      if (id === picLines(m.v)[m.gc.i].day) { m.gc.ok = true; m.gc.wrong = false; } else { m.gc.wrong = true; }
      render(); break;
    case "gc-picnext":
      if (m.gc.i < picLines(m.v).length - 1) { m.gc.i++; m.gc.ok = false; m.gc.wrong = false; m.gc.opts = picOpts(m.v, picLines(m.v)[m.gc.i].day); render(true); }
      else { m.gc.step = "say"; render(true); }
      break;
    case "gc-say": case "gc-amen": case "gc-shared": S.tele.gcDone++; save(); m.gc.step = "return"; render(true); break;
    case "gc-return": V.mem = newMem(m.v, true); render(true); break;
    case "med-ready": clearInterval(medTimer); V.med.phase = "choose"; render(true); break;
    case "med-word": V.med.word = i; render(); break;
    case "med-done": S.refl.unshift({ d: d, word: P.meditate.words[V.med.word], note: V.med.note.trim(), ref: P.passage.reference + " · Meditate" }); complete(4); break;
    case "ap-card": ap.card = i; ap.step = "report"; render(true); break;
    case "ap-report":
      if (i < 2) { S.acts.unshift({ d: d, text: P.apply.cards[ap.card], result: i === 0 ? "did" : "smaller" }); save(); ap.step = "thanks"; }
      else { ap.step = "barrier"; }
      render(true); break;
    case "ap-barrier": ap.barrier = i; ap.step = "reframe"; render(true); break;
    case "ap-commit":
      if (ap.reflect.trim()) { S.refl.unshift({ d: d, word: "", note: ap.reflect.trim(), ref: P.passage.reference + " · Apply" }); }
      ap.step = "commit"; render(true); break;
    case "ap-keep": S.acts.unshift({ d: d, text: P.apply.cards[ap.card], result: "barrier" }); save(); ap.step = "thanks"; render(true); break;
    case "ap-new": S.acts.unshift({ d: d, text: P.apply.cards[ap.card], result: "barrier" }); save(); ap.step = "pick"; ap.card = null; ap.reflect = ""; render(true); break;
    case "pr-verse": V.pr.v = i; V.pr.msg = ""; render(); break;
    case "pr-said": V.pr.did = true; S.procl.unshift({ d: d, v: V.pr.v, who: V.pr.who.trim() }); save(); render(); break;
    case "pr-send": {
      var txt = verseText(V.pr.v).join(" ") + " (Psalm 1:" + V.pr.v + " " + P.passage.code + ")";
      var done = function (msg) { V.pr.did = true; V.pr.msg = msg || ""; S.procl.unshift({ d: d, v: V.pr.v, who: V.pr.who.trim() }); save(); render(); };
      if (navigator.share) { navigator.share({ text: txt }).then(function () { done(""); }, function () {}); }
      else { copyText(txt, function () { done(P.proclaim.copied); }, function () { done(txt); }); }
      break;
    }
    case "pt-age": V.pt.age = i; render(); break;
    case "pt-save": V.pt.saved = summary(); S.notes.push({ d: d, text: V.pt.saved }); save(); render(); break;
    case "pt-copy": copyText(V.pt.saved, function () { var mm = document.getElementById("ptmsg"); if (mm) { mm.textContent = "Copied. Send these to the person running the playtest."; } }, function () { var ta = document.getElementById("ptout"); if (ta) { ta.focus(); ta.select(); } }); break;
    case "new-journey":
      if (!confirm("Start a new journey from day 1? Your name and journal are kept.")) { break; }
      S.journey++; S.revealed = 0; S.done = []; S.doneDay = 1; S.last = ""; V.view = 0; save(); goHome(); break;
    case "reset":
      if (!confirm("Reset everything on this device?")) { break; }
      try { localStorage.removeItem(KEY); } catch (er) {}
      mem = null; S = blank(); V = { screen: "home", st: 0, view: 0 }; document.documentElement.setAttribute("data-size", "0"); render(true); break;
  }
});
shell.addEventListener("input", function (e) {
  var t = e.target;
  if (t.id === "dayRange") { V.view = +t.value; var g0 = document.getElementById("garden"); if (g0) { g0.outerHTML = garden(V.view); } var o = document.getElementById("dayOut"); if (o) { o.textContent = V.view; } return; }
  var b = t.getAttribute && t.getAttribute("data-bind"); if (!b) { return; }
  if (b === "med.note") { V.med.note = t.value; }
  else if (b === "ap.reflect") { V.ap.reflect = t.value; }
  else if (b === "pr.who") { V.pr.who = t.value; }
  else if (b === "pt.word") { V.pt.word = t.value; }
  else if (b === "pt.change") { V.pt.change = t.value; }
});
shell.addEventListener("change", function (e) {
  var t = e.target;
  if (t.id === "voiceSel") { S.voice = t.value; save(); return; }
  if (t.name && /^q\d$/.test(t.name)) { V.pt.q[parseInt(t.name.slice(1), 10)] = parseInt(t.value, 10); }
});
addEventListener("popstate", function () { if (R) { hideReveal(); } if (V.screen !== "home") { goHome(); } });
addEventListener("keydown", function (e) { if (e.key === "Escape") { if (R) { hideReveal(); } else if (S.started && V.screen !== "home") { goHome(); } } });

/* ---------- start ---------- */
/* Pictures are separate files: the page loads only the ones on screen. After the first screen is up, the rest are
   saved quietly for offline use, a few at a time, in journey order. */
function cachePictures() {
  try {
    if (!("caches" in window) || location.protocol === "file:" || !D.picv) { return; }
    var c = navigator.connection; if (c && c.saveData) { return; }
    caches.open("wtw-pics-" + D.picv).then(function (cache) {
      return cache.keys().then(function (ks) {
        var have = {}; ks.forEach(function (r) { have[r.url.split("/pictures/")[1]] = 1; });
        var todo = D.items.filter(function (it) { return !have[encodeURI(it.file)]; }), k = 0;
        var show = function () { var el = document.getElementById("picsSaved"); if (el) { el.textContent = "Pictures saved for offline use: " + PICS.saved + " of " + N + "."; } };
        PICS.on = true; PICS.saved = N - todo.length; show();
        function one() {
          if (k >= todo.length) { return null; }
          var it = todo[k++];
          return fetch(src(it)).then(function (r) { if (r.ok) { return cache.put(src(it), r).then(function () { PICS.saved++; show(); }); } }).catch(function () {}).then(one);
        }
        return Promise.all([one(), one(), one(), one()]);
      });
    }).catch(function () {});
  } catch (e) {}
}
function preloadNext() { try { if (S.revealed < N) { new Image().src = src(item(S.revealed + 1)); } } catch (e) {} }
Promise.all(["data.json", "passage.json"].map(function (f) { return fetch(f).then(function (r) { if (!r.ok) { throw new Error(f); } return r.json(); }); })).then(function (res) {
  D = res[0]; P = res[1]; H = P.habits; N = D.items.length; LITTLE = P.little_walk || [];
  S = loadState(); S.tr = useTr(S.tr); V.view = S.revealed;
  document.documentElement.setAttribute("data-size", String(S.size));
  try { if ("speechSynthesis" in window) { window.speechSynthesis.onvoiceschanged = function () { noVoice = false; if (V.screen === "st" && H[V.st].key === "hear" && !V.hear.playing) { render(); } }; } } catch (e) {}
  render(false);
  preloadNext();
  setTimeout(cachePictures, 2500);
}, function () {
  shell.innerHTML = '<p class="loading" id="loadFail" role="alert">The garden could not load. Check your connection, then <a href="">try again</a>.</p>';
});
/* a tab left open overnight: open the new day when the family comes back to it */
document.addEventListener("visibilitychange", function () { if (!document.hidden && S && V.screen === "home" && !R) { render(); } });
if ("serviceWorker" in navigator && location.protocol !== "file:") { navigator.serviceWorker.register("sw.js").catch(function () {}); }
})();
