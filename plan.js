/* Calcul du programme de hifz (apprendre + réviser), jour par jour.
   Le programme « glisse » : un jour non fait n'est pas perdu, il est repris le lendemain. */

const TOTAL_PAGES = 604;
const linesOf = p => (p <= 2 ? 8 : 15);           // pages 1 et 2 du mushaf de Médine sont plus courtes
const RECENT_DAYS = 7;                              // révision récente = ce qui a été appris les 7 derniers jours
const FINAL_DAYS = 30;                              // à la fin : 1 juz par jour pendant 30 jours

/* ---------- Dates (heure locale) ---------- */
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
const todayStr = () => ymd(new Date());
const weekday = s => parse(s).getDay(); // 0 = dimanche

/* ---------- Mushaf ---------- */
const juzOfPage = p => { let j = 1; for (let k = 0; k < 30; k++) if (MUSHAF.juzPage[k] <= p) j = k + 1; return j; };
const juzPages = j => { const a = MUSHAF.juzPage[j - 1], b = j < 30 ? MUSHAF.juzPage[j] - 1 : TOTAL_PAGES; const r = []; for (let p = a; p <= b; p++) r.push(p); return r; };
function surahOfGlobal(g) { let s = 0; while (s + 1 < 114 && MUSHAF.surahStart[s + 1] < g) s++; return s; }
function surahsOfPage(p) {
  const a = MUSHAF.pageStart[p - 1], b = p < TOTAL_PAGES ? MUSHAF.pageStart[p] - 1 : 6236;
  const r = []; for (let s = surahOfGlobal(a); s <= surahOfGlobal(b); s++) r.push(s);
  return r;
}
function surahLabel(pages) {
  const set = []; pages.forEach(p => surahsOfPage(p).forEach(s => { if (!set.includes(s)) set.push(s); }));
  set.sort((a, b) => a - b);
  const names = set.map(s => MUSHAF.surahs[s][0]);
  return names.length > 3 ? `${names[0]} → ${names[names.length - 1]}` : names.join(', ');
}
// Groupe des pages en plages : [1,2,3,7] -> "pages 1 à 3, page 7"
function pagesText(pages) {
  const ps = [...new Set(pages)].sort((a, b) => a - b); const parts = [];
  for (let i = 0; i < ps.length;) {
    let j = i; while (j + 1 < ps.length && ps[j + 1] === ps[j] + 1) j++;
    parts.push(i === j ? `page ${ps[i]}` : `pages ${ps[i]} à ${ps[j]}`); i = j + 1;
  }
  const t = parts.join(', ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/* ---------- Ordre d'apprentissage ---------- */
// "nas" : Juz 30 en commençant par les petites sourates (An-Nas), puis Juz 29, 28… jusqu'à Al-Baqara
// "fatiha" : de la page 1 à la page 604
const ayahCount = s => (s < 113 ? MUSHAF.surahStart[s + 1] : 6236) - MUSHAF.surahStart[s];
const CONSOL_DAYS = 30; // les passages « à renforcer » restent 30 jours en révision récente
// passages connus : [{s: sourate (0-113), a1, a2, t: 'old' | 'recent'}]
function learnOrder(cfg) {
  const st = {}; // verset global -> 'old' | 'recent'
  (cfg.known || []).forEach(j => juzPages(j).forEach(p => { const [a, b] = pageRange(p); for (let g = a; g <= b; g++) st[g] = 'old'; }));
  (cfg.passages || []).forEach(x => { for (let v = x.a1; v <= x.a2; v++) { const g = MUSHAF.surahStart[x.s] + v; if (st[g] !== 'old' || x.t === 'old') st[g] = x.t; } });
  const known = [], consol = [];
  for (let p = 1; p <= TOTAL_PAGES; p++) {
    // une page est sue quand TOUS ses versets sont sus (sinon il reste quelque chose à apprendre dessus)
    const [a, b] = pageRange(p); let o = 0, r = 0;
    for (let g = a; g <= b; g++) { if (st[g] === 'old') o++; else if (st[g] === 'recent') r++; }
    if (o + r === b - a + 1) (r > o ? consol : known).push(p);
  }
  const ks = new Set([...known, ...consol]);
  let seq = [];
  if (cfg.direction === 'fatiha') for (let p = 1; p <= TOTAL_PAGES; p++) seq.push(p);
  else for (let j = 30; j >= 1; j--) { const ps = juzPages(j); seq.push(...(j === 30 ? ps.reverse() : ps)); }
  // on reprend là où on en est (sourate + verset), puis on fait le tour
  if (cfg.startAt) {
    const g = MUSHAF.surahStart[cfg.startAt.s] + cfg.startAt.a;
    let p0 = 1; while (p0 < TOTAL_PAGES && MUSHAF.pageStart[p0] <= g) p0++;
    const i = seq.indexOf(p0); if (i > 0) seq = [...seq.slice(i), ...seq.slice(0, i)];
  }
  return { seq: seq.filter(p => !ks.has(p)), known, consol };
}
function pageRange(p) { return [MUSHAF.pageStart[p - 1], p < TOTAL_PAGES ? MUSHAF.pageStart[p] - 1 : 6236]; }
const consolActive = (cfg, date) => diffDays(cfg.start, date) < CONSOL_DAYS;
// pages déjà sues qui sont en révision ancienne ce jour-là
function oldKnown(ord, cfg, date) { return consolActive(cfg, date) ? ord.known : [...ord.known, ...ord.consol]; }
function totalLines(seq) { return seq.reduce((a, p) => a + linesOf(p), 0); }

/* ---------- Combien de lignes par jour pour finir à temps ---------- */
function countLearnDays(from, to, days) { let n = 0; for (let d = from; d < to; d = addDays(d, 1)) if (days.includes(weekday(d))) n++; return n; }
function linesPerDayFor(cfg, seqLines, from) {
  const end = addDays(cfg.goal, -FINAL_DAYS);
  const n = countLearnDays(from, end, cfg.days);
  return n > 0 ? Math.max(1, Math.ceil(seqLines / n)) : seqLines;
}

/* ---------- Un jour du programme ---------- */
// st = { learned: lignes apprises, recent: [{date, pages}], mpos: position de la révision ancienne, finalDone }
function chunkPages(seq, from, to) {
  // pages (avec lignes) entre la ligne "from" et "to" (non incluse)
  const out = []; let acc = 0;
  for (const p of seq) {
    const L = linesOf(p), a = acc, b = acc + L; acc = b;
    if (b <= from) continue; if (a >= to) break;
    out.push({ p, l1: Math.max(from, a) - a + 1, l2: Math.min(to, b) - a, L });
  }
  return out;
}
function fullPagesLearned(seq, learned) { const r = []; let acc = 0; for (const p of seq) { acc += linesOf(p); if (acc <= learned) r.push(p); else break; } return r; }

function genDay(date, st, cfg, ord, L) {
  const total = totalLines(ord.seq), tasks = {};
  if (st.learned < total) {
    if (cfg.days.includes(weekday(date))) {
      const parts = chunkPages(ord.seq, st.learned, Math.min(total, st.learned + L));
      tasks.n = { lines: parts.reduce((a, x) => a + x.l2 - x.l1 + 1, 0), parts, pages: parts.map(x => x.p) };
    }
    // révision récente : ce qui a été appris les 7 derniers jours
    const rp = []; st.recent.forEach(r => { if (diffDays(r.date, date) <= RECENT_DAYS && diffDays(r.date, date) > 0) r.pages.forEach(p => { if (!rp.includes(p) && !(tasks.n && tasks.n.pages.includes(p))) rp.push(p); }); });
    // passages à renforcer : chacun revient tous les 3 jours pendant 30 jours
    if (ord.consol.length && consolActive(cfg, date)) {
      const n = ord.consol.length, per = Math.ceil(n / 3), k0 = (diffDays(cfg.start, date) % 3) * per;
      for (let k = k0; k < Math.min(n, k0 + per); k++) if (!rp.includes(ord.consol[k])) rp.push(ord.consol[k]);
    }
    rp.sort((a, b) => a - b);
    if (rp.length) tasks.s = { pages: rp };
    // révision ancienne : tout ce qui est su, en tournant
    const pool = [...oldKnown(ord, cfg, date), ...fullPagesLearned(ord.seq, st.learned)].filter(p => !rp.includes(p) && !(tasks.n && tasks.n.pages.includes(p))).sort((a, b) => a - b);
    if (pool.length) {
      const per = Math.min(20, Math.max(1, Math.ceil(pool.length / cfg.cycle)));
      const pages = []; for (let k = 0; k < per; k++) pages.push(pool[(st.mpos + k) % pool.length]);
      tasks.m = { pages, per };
    }
  } else if (st.finalDone < FINAL_DAYS) {
    const j = st.finalDone + 1; tasks.f = { juz: j, pages: juzPages(j) };
  } else tasks.end = true;
  return tasks;
}
function applyDay(st, tasks, done, date) {
  const s = { learned: st.learned, recent: st.recent, mpos: st.mpos, finalDone: st.finalDone };
  if (tasks.n && done.n) { s.learned += tasks.n.lines; s.recent = [...st.recent.filter(r => diffDays(r.date, date) <= RECENT_DAYS), { date, pages: tasks.n.pages }]; }
  if (tasks.m && done.m) s.mpos += tasks.m.pages.length;
  if (tasks.f && done.f) s.finalDone += 1;
  return s;
}
const isComplete = (tasks, done) => ['n', 's', 'm', 'f'].every(k => !tasks[k] || (done && done[k]));

/* ---------- État réel à partir de ce qui a été coché ---------- */
function stateFrom(records, beforeDate) {
  let st = { learned: 0, recent: [], mpos: 0, finalDone: 0 };
  Object.keys(records).sort().forEach(d => { if (d < beforeDate) st = applyDay(st, records[d].tasks, records[d].done || {}, d); });
  return st;
}

/* ---------- Simulation de l'avenir (si chaque jour est fait) ---------- */
function simulate(cfg, records, L, maxDays = 4000) {
  const ord = learnOrder(cfg), today = todayStr(), days = {};
  let st = stateFrom(records, today), d = today;
  for (let k = 0; k < maxDays; k++, d = addDays(d, 1)) {
    const tasks = (d === today && records[d]) ? records[d].tasks : genDay(d, st, cfg, ord, L);
    days[d] = tasks;
    if (tasks.end) return { days, end: d, learnEnd: Object.keys(days).find(x => days[x].f) };
    st = applyDay(st, tasks, { n: 1, s: 1, m: 1, f: 1 }, d);
  }
  return { days, end: null };
}
