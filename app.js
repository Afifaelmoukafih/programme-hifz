/* Mon programme de hifz — Apprendre, Réviser, Lecture, Calendrier, Réglages */
const $ = id => document.getElementById(id);
let cfg = JSON.parse(localStorage.getItem('cfg') || 'null');
const MES_PASSAGES = [
  { s: 0, a1: 1, a2: 7, t: 'old' },        // Al-Fatiha
  { s: 1, a1: 1, a2: 69, t: 'recent' },    // Al-Baqara 1-69 : à renforcer
  { s: 17, a1: 1, a2: 110, t: 'recent' },  // Al-Kahf : oublis vers la fin
  { s: 35, a1: 1, a2: 83, t: 'old' },      // Ya-Sin
  { s: 54, a1: 1, a2: 78, t: 'old' },      // Ar-Rahman
  { s: 58, a1: 1, a2: 3, t: 'recent' },    // Al-Hashr 1-3
  ...[...Array(55)].map((_, i) => ({ s: 59 + i, a1: 1, a2: 0, t: 'old' })), // Al-Mumtahana → An-Nas
];
const DEF = { mode: 'rythme', months: 24, lines: 8, start: todayStr(), days: [0, 1, 2, 3, 4, 5, 6], direction: 'fatiha', classDay: 2, startAt: { s: 1, a: 70 }, known: [], passages: MES_PASSAGES.map(x => ({ ...x, a2: x.a2 || ayahCount(x.s) })), cycle: 10 };
let records = JSON.parse(localStorage.getItem('records') || '{}');
// ancienne version sans versets : on repart des réglages préremplis (ou on ajoute les passages si des jours sont déjà cochés)
if (cfg && !cfg.startAt) cfg.startAt = DEF.startAt;
if (cfg && !cfg.passages) cfg.passages = DEF.passages;
// Lecture : pages lues de la khatma en cours, journal par jour, khatmas finies
let classes = JSON.parse(localStorage.getItem('classes') || '{}'); // jours de cours où j'ai récité à la prof
let reading = JSON.parse(localStorage.getItem('reading') || 'null') || { perDay: 20, read: [], log: {}, khatms: [], started: todayStr(), day: null };
let simCache = null, calMonth = null, selDate = null;
const saveAll = () => { localStorage.setItem('classes', JSON.stringify(classes)); if (cfg) localStorage.setItem('cfg', JSON.stringify(cfg)); localStorage.setItem('records', JSON.stringify(records)); localStorage.setItem('reading', JSON.stringify(reading)); simCache = null; };
const fmt = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => parse(s).toLocaleDateString('fr-FR', o);
const fmtLong = s => fmt(s, { day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = s => fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
const ord = () => learnOrder(cfg);
const sim = () => simCache || (simCache = simulate(cfg, records, cfg.L));
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

/* ---------- Navigation ---------- */
document.querySelectorAll('.tabbtn').forEach(b => b.onclick = () => show(b.dataset.tab));
$('open-set').onclick = () => show('set');
document.querySelectorAll('.go-set').forEach(b => b.onclick = () => show('set'));
function show(t) {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x.id === 'tab-' + t));
  document.querySelectorAll('.tabbtn').forEach(x => x.classList.toggle('active', x.dataset.tab === t));
  document.querySelectorAll('.need-cfg').forEach(x => x.classList.toggle('hidden', !!cfg));
  document.querySelectorAll('.has-cfg').forEach(x => x.classList.toggle('hidden', !cfg));
  if (t === 'learn' && cfg) renderLearn();
  if (t === 'rev' && cfg) renderRev();
  if (t === 'read') renderRead();
  if (t === 'cal') renderCal();
  if (t === 'set') renderSettings();
  renderStreak();
  lucide.createIcons();
  window.scrollTo(0, 0);
}

/* ---------- Tâches du hifz ---------- */
const TASK = {
  n: { t: 'Apprendre', icon: 'book-open', cls: 'k-n', d: 'Ta nouvelle portion' },
  s: { t: 'Révision récente', icon: 'repeat', cls: 'k-s', d: 'Ce que tu as appris cette semaine, et tes sourates à renforcer' },
  m: { t: 'Révision ancienne', icon: 'library', cls: 'k-m', d: 'Un morceau de ce que tu sais bien, pour ne rien oublier' },
  f: { t: 'Révision complète', icon: 'award', cls: 'k-f', d: 'Un juz par jour pour tout relier' },
};
function taskText(k, t) {
  if (k === 'n') return t.parts.map(x => `Page ${x.p} · ${x.l1 === 1 && x.l2 === x.L ? 'page entière' : (x.l1 === x.l2 ? `ligne ${x.l1}` : `lignes ${x.l1} à ${x.l2}`)}`).join('<br>') +
    `<small>${esc(surahLabel(t.pages))} · ${t.lines} lignes</small>`;
  if (k === 'f') return `Juz ${t.juz} en entier<small>${pagesText(t.pages)} · ${esc(surahLabel(t.pages))}</small>`;
  return `${pagesText(t.pages)}<small>${esc(surahLabel(t.pages))} · ${plural(t.pages.length, 'page')}</small>`;
}
// gros bouton bien visible pour cocher une tâche
function doneBtn(on, attr, label = 'C\'est fait') {
  return `<button class="check big-check ${on ? 'on' : ''}" ${attr}><i data-lucide="${on ? 'square-check-big' : 'square'}"></i><span>${on ? 'Fait, MachaAllah' : label}</span>${on ? '<small>toucher pour annuler</small>' : ''}</button>`;
}
function tasksHtml(tasks, done, editable, keys) {
  if (tasks.end) return '<p class="end">MachaAllah, tu as terminé tout le programme. Qu\'Allah le garde dans ton cœur.</p>';
  keys = (keys || ['n', 's', 'm', 'f']).filter(k => tasks[k]);
  return keys.map(k => `<div class="task ${TASK[k].cls} ${done && done[k] ? 'ok' : ''}">
      <span class="t-ic"><i data-lucide="${TASK[k].icon}"></i></span>
      <div class="t-body"><b>${TASK[k].t}</b><em>${TASK[k].d}</em><p>${taskText(k, tasks[k])}</p></div>
      ${editable ? doneBtn(done && done[k], `data-k="${k}"`) :
        (done && done[k] ? '<span class="check static"><i data-lucide="check"></i></span>' : '')}
    </div>`).join('');
}
function todayTasks() {
  const d = todayStr();
  if (records[d]) return records[d].tasks;
  return genDay(d, stateFrom(records, d), cfg, ord(), cfg.L);
}
function bindChecks(box, tasks, after) {
  const d = todayStr();
  box.querySelectorAll('.check').forEach(b => b.onclick = () => {
    records[d] = records[d] || { tasks, done: {} };
    records[d].done[b.dataset.k] = !records[d].done[b.dataset.k];
    if (b.dataset.k === 'n') delete records[d].v;
    if (records[d].pg) delete records[d].pg[b.dataset.k];
    if (!Object.values(records[d].done).some(Boolean)) delete records[d]; // rien de coché : le jour reste libre
    saveAll(); after(); renderStreak(); lucide.createIcons();
    if (navigator.vibrate && records[d] && records[d].done[b.dataset.k]) navigator.vibrate(40);
  });
}
const notStarted = () => todayStr() < cfg.start;

/* ---------- COURS À LA MOSQUÉE ---------- */
const isClassDay = d => cfg && cfg.classDay != null && cfg.classDay !== -1 && weekday(d) === cfg.classDay;
function dayTasksOf(d) { return records[d] ? { tasks: records[d].tasks, done: records[d].done } : (d >= todayStr() && sim().days[d] ? { tasks: sim().days[d], done: { n: 1, s: 1, m: 1 } } : null); }
// ce que j'ai appris et révisé depuis le dernier cours (les 6 jours d'avant)
function classContent(d) {
  const parts = [], rev = new Set();
  for (let k = 6; k >= 1; k--) {
    const x = dayTasksOf(addDays(d, -k)); if (!x) continue;
    if (x.tasks.n && x.done.n) parts.push(...x.tasks.n.parts);
    ['s', 'm'].forEach(t => { if (x.tasks[t] && x.done[t]) x.tasks[t].pages.forEach(p => rev.add(p)); });
  }
  return { parts, rev: [...rev].sort((a, b) => a - b) };
}
function learnedText(parts) {
  const a = parts[0], b = parts[parts.length - 1];
  const from = a.l1 === 1 ? `page ${a.p}` : `page ${a.p}, ligne ${a.l1}`, to = b.l2 === b.L ? `fin de la page ${b.p}` : `page ${b.p}, ligne ${b.l2}`;
  return `De la ${from} à la ${to}<small>${esc(surahLabel([...new Set(parts.map(x => x.p))]))}</small>`;
}
function classHtml(d, editable) {
  const c = classContent(d), done = classes[d];
  let body = c.parts.length ? `<p class="cls-what"><b>Ce que tu as appris cette semaine</b><br>${learnedText(c.parts)}</p>`
    : '<p class="cls-what">Pas encore de nouveau cette semaine : récite à ta prof ce que tu as révisé.</p>';
  if (c.rev.length) body += `<p class="cls-rev">Si elle te demande plus : ce que tu as révisé (${pagesText(c.rev).replace(/^P/, 'p')}).</p>`;
  return `<section class="card cls ${done ? 'ok' : ''}">
    <div class="cls-head"><span class="t-ic"><i data-lucide="landmark"></i></span><div><b>Cours à la mosquée</b><em>À réciter à ta prof aujourd'hui</em></div>
    ${!editable && done ? '<span class="check static"><i data-lucide="check"></i></span>' : ''}</div>
    ${editable ? doneBtn(done, 'id="cls-check"', 'J\'ai récité à ma prof') : ''}
    ${body}
    <p class="cls-rev"><b>Ce soir, après la mosquée :</b> ta portion et tes révisions du jour, comme d'habitude.</p>
    ${editable && done ? '<p class="bravo">MachaAllah ! Note les remarques de ta prof et retravaille-les cette semaine.</p>' : ''}
  </section>`;
}
function renderClass() {
  const d = todayStr();
  $('class-card').innerHTML = isClassDay(d) && d >= cfg.start ? classHtml(d, true) : '';
  const b = $('cls-check'); if (b) b.onclick = () => { if (classes[d]) delete classes[d]; else classes[d] = true; saveAll(); renderClass(); lucide.createIcons(); };
  // la veille : préparer la récitation
  const tom = addDays(d, 1);
  $('rev-class').innerHTML = isClassDay(tom) && tom > cfg.start ? `<p class="cls-tip"><i data-lucide="landmark"></i><span><b>Demain, cours à la mosquée.</b> Récite une fois en entier ce que tu as appris cette semaine, comme devant ta prof.</span></p>` : '';
}

/* ---------- Versets de la portion (texte du mushaf de Médine, ligne par ligne) ---------- */
const pageCache = JSON.parse(localStorage.getItem('pageVerses') || '{}');
async function versesOfPage(p) {
  if (pageCache[p]) return pageCache[p];
  const r = await fetch(`https://api.quran.com/api/v4/verses/by_page/${p}?words=true&word_fields=text_uthmani,line_number,page_number&per_page=50`);
  const j = await r.json();
  const out = j.verses.map(v => {
    const ws = v.words, last = ws[ws.length - 1];
    return { k: v.verse_key, p2: last.page_number, l2: last.line_number, t: ws.filter(w => w.char_type_name === 'word').map(w => w.text_uthmani).join(' ') };
  });
  pageCache[p] = out;
  try { localStorage.setItem('pageVerses', JSON.stringify(pageCache)); } catch (e) {}
  return out;
}
// un verset fait partie de la portion si sa fin tombe dans les lignes de la portion
async function versesOfPortion(parts) {
  const res = [];
  for (const x of parts) {
    const vs = [...(x.l1 === 1 && x.p > 1 ? await versesOfPage(x.p - 1) : []), ...await versesOfPage(x.p)];
    vs.forEach(v => { if (v.p2 === x.p && v.l2 >= x.l1 && v.l2 <= x.l2 && !res.some(y => y.k === v.k)) res.push(v); });
  }
  return res;
}
async function renderVerses(tasks) {
  const d = todayStr(), box = $('verses'); if (!box) return;
  let vs;
  try { vs = await versesOfPortion(tasks.n.parts); } catch (e) { box.innerHTML = '<p class="hint">Les versets s\'afficheront quand tu auras internet.</p>'; return; }
  if (!vs.length) { box.innerHTML = ''; return; }
  const r = records[d], ticked = {};
  vs.forEach(v => { ticked[v.k] = !!(r && ((r.v && r.v[v.k]) || (r.done.n && !r.v))); }); // « Toute la portion » coche tous les versets
  const nb = vs.filter(v => ticked[v.k]).length;
  dayBar('learn-daybar', nb / vs.length, `encore ${vs.length - nb} verset${vs.length - nb > 1 ? 's' : ''} sur ${vs.length}`);
  box.innerHTML = vs.map(v => `<button class="verse ${ticked[v.k] ? 'on' : ''}" data-k="${v.k}"><i data-lucide="${ticked[v.k] ? 'square-check-big' : 'square'}"></i><span class="v-n">${v.k.split(':')[1]}</span><span class="v-t" dir="rtl" lang="ar">${v.t}</span></button>`).join('');
  box.querySelectorAll('.verse').forEach(b => b.onclick = () => {
    records[d] = records[d] || { tasks, done: {} };
    const rr = records[d]; if (!rr.v) { rr.v = {}; vs.forEach(v => { rr.v[v.k] = ticked[v.k]; }); }
    rr.v[b.dataset.k] = !rr.v[b.dataset.k];
    const all = vs.every(v => rr.v[v.k]);
    rr.done.n = all;   // tous les versets cochés = portion apprise
    if (!Object.values(rr.done).some(Boolean) && !Object.values(rr.v).some(Boolean)) delete records[d];
    saveAll(); renderLearn(); renderStreak();
    if (navigator.vibrate && rr.v[b.dataset.k]) navigator.vibrate(30);
  });
  lucide.createIcons();
}

// « Al-Baqara 70 à 76 » : ce qu'il y a sur une page du mushaf
function pageLabel(p) {
  const [a, b] = pageRange(p), sa = surahOfGlobal(a), sb = surahOfGlobal(b);
  const va = a - MUSHAF.surahStart[sa], vb = b - MUSHAF.surahStart[sb], nm = i => MUSHAF.surahs[i][0];
  return sa === sb ? `${nm(sa)} ${va} à ${vb}` : `${nm(sa)} ${va} → ${nm(sb)} ${vb}`;
}
function pageRow(p, on, attr) {
  return `<button class="verse prow ${on ? 'on' : ''}" ${attr}><i data-lucide="${on ? 'square-check-big' : 'square'}"></i><span class="pr-p">Page ${p}</span><span class="pr-s">${esc(pageLabel(p))}</span></button>`;
}
// barre « aujourd'hui » en pourcentage, en bas de chaque onglet
function dayBar(id, f, rest) {
  const pct = Math.round(f * 100);
  $(id).innerHTML = `<div class="db-top"><b>Aujourd'hui : ${pct} %</b><span>${pct >= 100 ? 'terminé, MachaAllah' : rest}</span></div><div class="bar"><div class="bar-in" style="width:${Math.max(2, pct)}%"></div></div>`;
}

/* ---------- APPRENDRE ---------- */
function renderLearn() {
  const d = todayStr(); $('learn-date').textContent = fmt(d);
  if (notStarted()) {
    $('learn-tasks').innerHTML = `<p class="muted">Ton programme commence le <b>${fmt(cfg.start)}</b>.</p>`; $('learn-msg').innerHTML = '';
  } else {
    const tasks = todayTasks(), done = (records[d] && records[d].done) || {};
    if (tasks.n) {
      $('learn-tasks').innerHTML = tasksHtml(tasks, done, true, ['n']);
      // les versets de la portion, à cocher un par un, juste avant le bouton « C'est fait »
      $('learn-tasks').querySelector('.big-check').insertAdjacentHTML('beforebegin', '<div id="verses" class="verses"><p class="hint">Chargement des versets…</p></div>');
      $('learn-tasks').querySelector('.big-check span').textContent = done.n ? 'Fait, MachaAllah' : 'Toute la portion est apprise';
      bindChecks($('learn-tasks'), tasks, renderLearn);
      dayBar('learn-daybar', done.n ? 1 : 0, 'coche tes versets au fur et à mesure');
      renderVerses(tasks);
      $('learn-msg').innerHTML = done.n ? '<p class="bravo">MachaAllah, ta portion est apprise ! Pense à la réciter dans ta prière.</p>' : '';
    } else if (tasks.f || tasks.end) {
      $('learn-tasks').innerHTML = tasks.end ? tasksHtml(tasks) : '<p class="bravo">Tout est appris, MachaAllah ! Tu es dans le mois de révision complète : va dans l\'onglet Réviser.</p>';
      $('learn-msg').innerHTML = '';
    } else {
      $('learn-tasks').innerHTML = '<p class="rest">Aujourd\'hui, pas de nouveau : c\'est un jour de <b>révision</b>. Va dans l\'onglet Réviser.</p>';
      $('learn-msg').innerHTML = '';
    }
  }
  if (!(todayTasks().n) || notStarted()) $('learn-daybar').innerHTML = '';
  renderClass(); renderProgress(); renderNextLearn();
}
function renderProgress() {
  const o = ord(), st = stateFrom(records, addDays(todayStr(), 1));
  const full = new Set([...o.known, ...o.consol, ...fullPagesLearned(o.seq, st.learned)]);
  const partPage = {}; let acc = 0;
  for (const p of o.seq) { const L = linesOf(p); if (acc < st.learned && acc + L > st.learned) partPage[p] = (st.learned - acc) / L; acc += L; }
  const pages = full.size + Object.values(partPage).reduce((a, x) => a + x, 0);
  const pct = Math.floor(pages / TOTAL_PAGES * 1000) / 10;
  $('bar').style.width = Math.max(pct, 0.6) + '%';
  const pd = Math.floor(pages * 10) / 10;
  $('pages-done').textContent = String(pd).replace('.', ','); $('pages-word').textContent = pd >= 2 ? 'pages' : 'page';
  $('pct').textContent = String(pct).replace('.', ',') + ' %';
  const order = cfg.direction === 'fatiha' ? [...Array(30)].map((_, i) => i + 1) : [...Array(30)].map((_, i) => 30 - i);
  $('frise').innerHTML = order.map(j => {
    const ps = juzPages(j), f = ps.reduce((a, p) => a + (full.has(p) ? 1 : (partPage[p] || 0)), 0) / ps.length;
    return `<div class="fz ${f >= 1 ? 'done' : f > 0 ? 'part' : ''}" title="Juz ${j}"><div class="fz-in" style="height:${Math.round(f * 100)}%"></div><span>${j}</span></div>`;
  }).join('');
  const learnDays = Object.values(records).filter(r => r.tasks.n && r.done.n).length;
  const S = sim(), late = S.end && cfg.goal ? diffDays(cfg.goal, S.end) : 0;
  $('stats').innerHTML = `
    <div class="stat"><b>${learnDays}</b><span>${learnDays > 1 ? 'portions apprises' : 'portion apprise'}</span></div>
    <div class="stat"><b>${streak()}</b><span>${streak() > 1 ? 'jours' : 'jour'} d'affilée</span></div>
    <div class="stat"><b>${cfg.L}</b><span>lignes / jour</span></div>
    <div class="forecast">${S.end ? `Tout le Coran appris et révisé le <b>${fmtLong(S.end)}</b>` : ''}
      ${cfg.mode === 'duree' ? `<br><span class="muted small">Objectif : ${fmtLong(cfg.goal)}${late > 0 ? ` · <span class="late">${plural(late, 'jour')} de retard</span>` : late < 0 ? ` · <span class="ahead">${plural(-late, 'jour')} d'avance</span>` : ''}</span>` : ''}
      ${cfg.mode === 'duree' && late > 3 ? `<button class="small-btn" id="catchup">Rattraper : passer à ${neededL()} lignes / jour</button>` : ''}
    </div>`;
  const cu = $('catchup'); if (cu) cu.onclick = () => { cfg.L = neededL(); saveAll(); renderLearn(); lucide.createIcons(); };
}
function renderNextLearn() {
  const S = sim(), t = todayStr(), list = [];
  for (const d of Object.keys(S.days)) { if (d <= t) continue; if (S.days[d].n) list.push([d, S.days[d].n]); if (list.length >= 5) break; }
  $('next-learn').innerHTML = list.length ? list.map(([d, n]) => `<div class="next"><span class="cap">${fmtShort(d)}</span><b>${n.parts.map(x => `p. ${x.p}${x.l1 === 1 && x.l2 === x.L ? '' : ` l. ${x.l1}-${x.l2}`}`).join(' + ')}</b><small>${esc(surahLabel(n.pages))}</small></div>`).join('')
    : '<p class="muted">Plus rien à apprendre : place à la révision complète.</p>';
}
function neededL() {
  const o = ord(), st = stateFrom(records, addDays(todayStr(), 1));
  const from = records[todayStr()] ? addDays(todayStr(), 1) : todayStr();
  return linesPerDayFor(cfg, totalLines(o.seq) - st.learned, from);
}
function streak() {
  let d = todayStr(), n = 0;
  const ok = x => records[x] && isComplete(records[x].tasks, records[x].done);
  if (!ok(d)) d = addDays(d, -1);
  while (ok(d)) { n++; d = addDays(d, -1); }
  return n;
}
function renderStreak() {
  const s = cfg ? streak() : 0;
  $('streak').innerHTML = s ? `<i data-lucide="flame"></i> ${s} j` : '';
}

/* ---------- RÉVISER ---------- */
function renderRev() {
  const d = todayStr(); $('rev-date').textContent = fmt(d);
  if (notStarted()) { $('rev-tasks').innerHTML = `<p class="muted">Ton programme commence le <b>${fmt(cfg.start)}</b>.</p>`; $('rev-msg').innerHTML = ''; $('rev-ring').innerHTML = ''; }
  else {
    const tasks = todayTasks(), done = (records[d] && records[d].done) || {};
    const keys = ['s', 'm', 'f'].filter(k => tasks[k]), nb = keys.filter(k => done[k]).length;
    if (tasks.end) $('rev-tasks').innerHTML = tasksHtml(tasks);
    else if (!keys.length) $('rev-tasks').innerHTML = '<p class="rest">Rien à réviser pour l\'instant : apprends ta première portion, elle viendra ici dès demain.</p>';
    else {
      $('rev-tasks').innerHTML = tasksHtml(tasks, done, true, ['s', 'm', 'f']);
      const pg = (records[d] && records[d].pg) || {};
      const isOn = (k, p) => !!(done[k] || (pg[k] && pg[k][p]));
      $('rev-tasks').querySelectorAll('.big-check').forEach(btn => {
        const k = btn.dataset.k;
        btn.insertAdjacentHTML('beforebegin', `<div class="verses">${tasks[k].pages.map(p => pageRow(p, isOn(k, p), `data-rk="${k}" data-p="${p}"`)).join('')}</div>`);
        btn.querySelector('span').textContent = done[k] ? 'Fait, MachaAllah' : 'Tout est révisé';
      });
      $('rev-tasks').querySelectorAll('.prow').forEach(b => b.onclick = () => {
        const k = b.dataset.rk, p = +b.dataset.p;
        records[d] = records[d] || { tasks, done: {} };
        const r = records[d]; r.pg = r.pg || {};
        if (!r.pg[k]) { r.pg[k] = {}; tasks[k].pages.forEach(x => { r.pg[k][x] = !!r.done[k]; }); }
        r.pg[k][p] = !r.pg[k][p];
        r.done[k] = tasks[k].pages.every(x => r.pg[k][x]);
        saveAll(); renderRev(); renderStreak(); lucide.createIcons();
      });
      bindChecks($('rev-tasks'), tasks, renderRev);
    }
    $('rev-ring').innerHTML = keys.length ? ring(nb / keys.length, `${nb}/${keys.length}`, '#b8892d') : '';
    const pg = (records[d] && records[d].pg) || {}, allP = keys.reduce((a, k) => a + tasks[k].pages.length, 0);
    const doneP = keys.reduce((a, k) => a + tasks[k].pages.filter(p => done[k] || (pg[k] && pg[k][p])).length, 0);
    if (keys.length) dayBar('rev-daybar', doneP / allP, `encore ${allP - doneP} page${allP - doneP > 1 ? 's' : ''} à réviser`); else $('rev-daybar').innerHTML = '';
    $('rev-msg').innerHTML = keys.length && nb === keys.length ? '<p class="bravo">MachaAllah, tes révisions sont faites !</p>' : '';
  }
  renderClass(); renderCycle(); renderFresh();
}
function renderCycle() {
  const o = ord(), st = stateFrom(records, addDays(todayStr(), 1));
  const pool = oldKnown(o, cfg, todayStr()).length + fullPagesLearned(o.seq, st.learned).length;
  if (!pool) { $('cycle-bar').style.width = '0%'; $('cycle-txt').textContent = 'Pas encore de pages apprises.'; return; }
  const tours = Math.floor(st.mpos / pool), inTour = st.mpos % pool;
  $('cycle-bar').style.width = Math.max(1, inTour / pool * 100) + '%';
  $('cycle-txt').innerHTML = `<b>${inTour}</b> pages revues sur <b>${pool}</b> dans ce tour${tours ? ` · <b>${plural(tours, 'tour')}</b> complet${tours > 1 ? 's' : ''}` : ''}`;
}
function lastRevisions() {
  // pour chaque page : date de la dernière révision (ou du jour où elle a été apprise)
  const last = {};
  Object.keys(records).sort().forEach(d => {
    const r = records[d];
    ['n', 's', 'm', 'f'].forEach(k => { if (r.tasks[k] && r.done[k]) r.tasks[k].pages.forEach(p => { last[p] = d; }); });
  });
  return last;
}
function renderFresh() {
  const o = ord(), st = stateFrom(records, addDays(todayStr(), 1)), t = todayStr();
  const known = new Set([...o.known, ...o.consol, ...fullPagesLearned(o.seq, st.learned)]), last = lastRevisions();
  $('fresh').innerHTML = [...Array(30)].map((_, i) => {
    const j = i + 1, ps = juzPages(j).filter(p => known.has(p));
    if (!ps.length) return `<div class="fj none"><b>${j}</b><small>—</small></div>`;
    const age = Math.max(...ps.map(p => last[p] ? diffDays(last[p], t) : Infinity));
    const cls = age <= 7 ? 'ok' : age <= 30 ? 'mid' : 'old';
    const txt = age === Infinity ? 'à revoir' : age === 0 ? "aujourd'hui" : `il y a ${age} j`;
    return `<div class="fj ${cls}" title="Juz ${j} : ${ps.length} pages sues"><b>${j}</b><small>${txt}</small></div>`;
  }).join('');
}
function ring(f, label, color = '#1f5f4a') {
  const r = 26, c = 2 * Math.PI * r;
  return `<svg viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="${r}" fill="none" stroke="#e8e0cf" stroke-width="7"/>
    <circle cx="32" cy="32" r="${r}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${c * f} ${c}" transform="rotate(-90 32 32)"/>
    <text x="32" y="37" text-anchor="middle" font-size="15" font-weight="700" fill="${color}">${label}</text></svg>`;
}

/* ---------- LECTURE ---------- */
function nextUnread(n, exclude = []) {
  const set = new Set([...reading.read, ...exclude]), out = [];
  for (let p = 1; p <= TOTAL_PAGES && out.length < n; p++) if (!set.has(p)) out.push(p);
  return out;
}
function readingToday() {
  const d = todayStr();
  if (!reading.day || reading.day.date !== d) { reading.day = { date: d, pages: nextUnread(reading.perDay) }; saveAll(); }
  return reading.day.pages;
}
function renderRead() {
  $('read-date').textContent = fmt(todayStr());
  $('read-goal').value = String(reading.perDay);
  const pages = readingToday(), set = new Set(reading.read), nb = pages.filter(p => set.has(p)).length;
  if (reading.read.length >= TOTAL_PAGES) {
    $('read-pages').innerHTML = '';
    $('read-msg').innerHTML = `<p class="bravo">MachaAllah, tu as terminé ta khatma ! Qu'Allah l'accepte.</p><button class="big" id="new-khatm">Commencer une nouvelle khatma</button>`;
    $('new-khatm').onclick = () => { reading.khatms.push({ start: reading.started, end: todayStr() }); reading.read = []; reading.started = todayStr(); reading.day = null; saveAll(); renderRead(); };
  } else {
    $('read-pages').innerHTML = pages.map(p => pageRow(p, set.has(p), `data-p="${p}"`).replace('class="verse prow', 'class="verse prow rp')).join('') +
      `<button class="rp all" id="read-all">${nb === pages.length ? 'Tout décocher' : 'Tout cocher'}</button>`;
    $('read-pages').querySelectorAll('.rp[data-p]').forEach(b => b.onclick = () => { toggleRead(+b.dataset.p); renderRead(); });
    $('read-all').onclick = () => { const all = nb === pages.length; pages.forEach(p => { if (all === set.has(p)) toggleRead(p); }); renderRead(); };
    $('read-msg').innerHTML = nb === pages.length ? `<p class="bravo">MachaAllah, ta lecture du jour est faite !</p><button class="small-btn wide" id="read-more">Lire encore ${reading.perDay} pages</button>` : '';
    const more = $('read-more'); if (more) more.onclick = () => { reading.day.pages.push(...nextUnread(reading.perDay, reading.day.pages)); saveAll(); renderRead(); };
  }
  $('read-ring').innerHTML = ring(pages.length ? nb / pages.length : 1, `${nb}/${pages.length}`, '#8a4f9e');
  if (pages.length) dayBar('read-daybar', nb / pages.length, `encore ${pages.length - nb} page${pages.length - nb > 1 ? 's' : ''} à lire`); else $('read-daybar').innerHTML = '';
  const done = reading.read.length, pct = Math.floor(done / TOTAL_PAGES * 1000) / 10;
  $('khatm-num').textContent = `n° ${reading.khatms.length + 1}`;
  $('read-bar').style.width = Math.max(pct, 0.6) + '%';
  const next = nextUnread(1)[0];
  $('read-txt').innerHTML = `<b>${done}</b> ${done > 1 ? 'pages lues' : 'page lue'} sur 604 · <b>${String(pct).replace('.', ',')} %</b>${next ? ` · tu es au juz ${juzOfPage(next)}` : ''}`;
  const left = TOTAL_PAGES - done, todayLeft = pages.length - nb;
  const endDate = left ? addDays(todayStr(), Math.ceil(Math.max(0, left - todayLeft) / reading.perDay) + (todayLeft ? 0 : 0)) : null;
  $('read-stats').innerHTML = `
    <div class="stat"><b>${reading.khatms.length}</b><span>khatma${reading.khatms.length > 1 ? 's' : ''} finie${reading.khatms.length > 1 ? 's' : ''}</span></div>
    <div class="stat"><b>${readStreak()}</b><span>${readStreak() > 1 ? 'jours' : 'jour'} d'affilée</span></div>
    <div class="stat"><b>${reading.perDay}</b><span>pages / jour</span></div>
    <div class="forecast">${left ? `Fin de cette khatma prévue le <b>${fmtLong(endDate)}</b>` : 'Khatma terminée !'}</div>`;
  lucide.createIcons();
}
function toggleRead(p) {
  const d = todayStr(), i = reading.read.indexOf(p);
  reading.log[d] = reading.log[d] || [];
  if (i >= 0) { reading.read.splice(i, 1); reading.log[d] = reading.log[d].filter(x => x !== p); }
  else { reading.read.push(p); reading.log[d].push(p); }
  if (!reading.log[d].length) delete reading.log[d];
  saveAll();
}
function readStreak() {
  let d = todayStr(), n = 0;
  const ok = x => reading.log[x] && reading.log[x].length;
  if (!ok(d)) d = addDays(d, -1);
  while (ok(d)) { n++; d = addDays(d, -1); }
  return n;
}
$('read-goal').onchange = () => {
  reading.perDay = +$('read-goal').value;
  // la lecture d'aujourd'hui s'adapte (on garde les pages déjà cochées)
  const set = new Set(reading.read), kept = (reading.day ? reading.day.pages : []).filter(p => set.has(p));
  reading.day = { date: todayStr(), pages: [...kept, ...nextUnread(Math.max(0, reading.perDay - kept.length), kept)] };
  saveAll(); renderRead();
};

/* ---------- CALENDRIER ---------- */
$('cal-prev').onclick = () => { calMonth.setMonth(calMonth.getMonth() - 1); renderCal(); };
$('cal-next').onclick = () => { calMonth.setMonth(calMonth.getMonth() + 1); renderCal(); };
function dayInfo(d) {
  if (!cfg) return null;
  const t = todayStr();
  if (d < cfg.start) return null;
  if (d < t) {
    const r = records[d];
    if (!r) return { cls: 'miss', tasks: null };
    return { cls: isComplete(r.tasks, r.done) ? 'done' : 'part', tasks: r.tasks, done: r.done };
  }
  const tasks = sim().days[d]; if (!tasks || tasks.end) return d === sim().end ? { cls: 'fin', tasks } : null;
  const r = records[d];
  return { cls: (r && isComplete(r.tasks, r.done) ? 'done ' : '') + (d === t ? 'today' : 'future'), tasks, done: r && r.done };
}
function renderCal() {
  if (!calMonth) { const d = parse(todayStr()); calMonth = new Date(d.getFullYear(), d.getMonth(), 1, 12); }
  $('cal-title').textContent = calMonth.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const first = new Date(calMonth), lead = (first.getDay() + 6) % 7;
  const nDays = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  let h = ''; for (let i = 0; i < lead; i++) h += '<span></span>';
  for (let k = 1; k <= nDays; k++) {
    const d = ymd(new Date(first.getFullYear(), first.getMonth(), k, 12)), info = dayInfo(d);
    const type = info && info.tasks ? (info.tasks.n ? 'learn' : 'rev') : '';
    const rd = reading.log[d] && reading.log[d].length;
    h += `<button class="cd ${info ? info.cls : (d === todayStr() ? 'today' : 'off')} ${d === selDate ? 'sel' : ''}" data-d="${d}">${k}<span class="dots">${type ? `<i class="dot ${type}"></i>` : ''}${rd ? '<i class="dot read"></i>' : ''}${isClassDay(d) && cfg && d >= cfg.start ? '<i class="dot cls"></i>' : ''}</span></button>`;
  }
  $('cal').innerHTML = h;
  $('cal').querySelectorAll('.cd').forEach(b => b.onclick = () => { selDate = b.dataset.d; renderCal(); });
  renderDetail(selDate || todayStr());
  lucide.createIcons();
}
function renderDetail(d) {
  const info = dayInfo(d), box = $('cal-detail');
  let h = `<h3 class="cap">${fmt(d)}</h3>`;
  if (cfg) {
    if (!info) h += `<p class="muted">${d < cfg.start ? 'Avant le début de ton programme de hifz.' : 'Après la fin de ton programme de hifz.'}</p>`;
    else if (info.cls === 'miss') h += '<p class="muted">Hifz pas fait. Pas de souci : le programme a continué le jour suivant.</p>';
    else { if (d > todayStr()) h += '<p class="muted small">Prévu, si tu suis le programme chaque jour.</p>'; h += tasksHtml(info.tasks, info.done, false); }
  }
  if (isClassDay(d) && d >= cfg.start) h += classHtml(d, false).replace("À réciter à ta prof aujourd'hui", d < todayStr() ? (classes[d] ? 'Récité à ta prof' : 'Pas coché') : 'À réciter à ta prof');
  const rd = reading.log[d];
  if (rd && rd.length) h += `<div class="task k-r ok"><span class="t-ic"><i data-lucide="book-open-text"></i></span><div class="t-body"><b>Lecture</b><p>${pagesText(rd)}<small>${plural(rd.length, 'page')} lue${rd.length > 1 ? 's' : ''}</small></p></div></div>`;
  box.innerHTML = h;
}

/* ---------- RÉGLAGES : 4 étapes ---------- */
let draft = null, step = 1, ptype = 'old', pkind = 's';
// nom traditionnel de chaque juz (ses premiers mots)
const JUZ_NAMES = ['Alif Lam Mim', 'Sayaqoul', 'Tilka r-rousoul', 'Lan tanaalou', 'Wal-mouhsanaat', 'La youhibbou-llah', 'Wa idha sami\'ou', 'Wa law annana', 'Qala l-mala\'', 'Wa\'lamou', 'Ya\'tadhirouna', 'Wa ma min dabbah', 'Wa ma oubarri\'ou', 'Roubama', 'Soubhana', 'Qala alam', 'Iqtaraba', 'Qad aflaha', 'Wa qala lladhina', 'Amman khalaqa', 'Outlou ma ouhiya', 'Wa man yaqnout', 'Wa ma liya', 'Fa man adhlamou', 'Ilayhi youraddou', 'Ha Mim', 'Qala fa ma khatboukoum', 'Qad sami\'a', 'Tabarak', '\'Amma'];
function juzRange(j) { const a = MUSHAF.pageStart[MUSHAF.juzPage[j - 1] - 1]; return [a, j < 30 ? MUSHAF.pageStart[MUSHAF.juzPage[j] - 1] - 1 : 6236]; }
function juzPassages(j, t) { // le juz découpé par sourate
  const [a, b] = juzRange(j), out = [];
  for (let s = surahOfGlobal(a); s <= surahOfGlobal(b); s++) {
    const st = MUSHAF.surahStart[s];
    out.push({ s, a1: Math.max(1, a - st), a2: Math.min(ayahCount(s), b - st), t });
  }
  return out;
}
const STEPS = ['Ce que je sais', 'Où j\'en suis', 'Mon rythme', 'Ma journée'];
const surahOptions = () => MUSHAF.surahs.map((x, i) => `<option value="${i}">${i + 1}. ${esc(x[0])} · ${x[1]}</option>`).join('');
function renderSettings() {
  draft = JSON.parse(JSON.stringify(cfg || DEF));
  draft.passages = draft.passages || []; draft.startAt = draft.startAt || { s: 1, a: 1 };
  step = 1;
  // étape 1 : formulaire d'ajout
  $('p-surah').innerHTML = surahOptions();
  const fillRange = () => { const n = ayahCount(+$('p-surah').value); $('p-a1').value = 1; $('p-a2').value = n; $('p-a1').max = $('p-a2').max = n; };
  $('p-surah').onchange = fillRange;
  $('p-whole').onchange = () => $('p-range').classList.toggle('hidden', $('p-whole').checked);
  $('p-open').onclick = () => { setKind('s'); $('p-form').classList.remove('hidden'); $('p-open').classList.add('hidden'); $('p-whole').checked = true; $('p-range').classList.add('hidden'); fillRange(); };
  $('p-cancel').onclick = () => { $('p-form').classList.add('hidden'); $('p-open').classList.remove('hidden'); };
  $('p-juz').innerHTML = JUZ_NAMES.map((n, i) => { const [a, b] = juzRange(i + 1); return `<option value="${i + 1}">Juz ${i + 1} · ${n} (${esc(MUSHAF.surahs[surahOfGlobal(a)][0])} → ${esc(MUSHAF.surahs[surahOfGlobal(b)][0])})</option>`; }).join('');
  const setKind = k => { pkind = k; $('p-kind').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === k));
    $('p-juz').classList.toggle('hidden', k !== 'j'); $('p-surah').classList.toggle('hidden', k === 'j'); $('p-whole-l').classList.toggle('hidden', k === 'j');
    $('p-range').classList.toggle('hidden', k === 'j' || $('p-whole').checked); };
  $('p-kind').querySelectorAll('button').forEach(b => b.onclick = () => setKind(b.dataset.v));
  $('p-type').querySelectorAll('button').forEach(b => b.onclick = () => { ptype = b.dataset.v; $('p-type').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
  $('p-add').onclick = () => {
    if (pkind === 'j') {
      const add = juzPassages(+$('p-juz').value, ptype);
      add.forEach(y => { draft.passages = draft.passages.filter(x => !(x.s === y.s && x.a1 >= y.a1 && x.a2 <= y.a2)); });
      draft.passages.push(...add); draft.passages.sort((x, y) => x.s - y.s || x.a1 - y.a1);
      $('p-cancel').onclick(); renderPassages(); return;
    }
    const s = +$('p-surah').value, n = ayahCount(s);
    let a1 = 1, a2 = n;
    if (!$('p-whole').checked) { a1 = Math.max(1, Math.min(n, +$('p-a1').value || 1)); a2 = Math.max(1, Math.min(n, +$('p-a2').value || n)); if (a1 > a2) [a1, a2] = [a2, a1]; }
    draft.passages = draft.passages.filter(x => !(x.s === s && x.a1 >= a1 && x.a2 <= a2)); // remplace un passage plus petit de la même sourate
    draft.passages.push({ s, a1, a2, t: ptype }); draft.passages.sort((x, y) => x.s - y.s || x.a1 - y.a1);
    $('p-cancel').onclick(); renderPassages();
  };
  // étape 2
  $('start-surah').innerHTML = surahOptions();
  $('start-surah').value = draft.startAt.s; $('start-ayah').value = draft.startAt.a;
  $('start-surah').onchange = () => { draft.startAt = { s: +$('start-surah').value, a: 1 }; $('start-ayah').value = 1; };
  $('start-ayah').onchange = () => { const n = ayahCount(draft.startAt.s); draft.startAt.a = Math.max(1, Math.min(n, +$('start-ayah').value || 1)); $('start-ayah').value = draft.startAt.a; };
  // étape 3
  const chips = (id, key) => $(id).querySelectorAll('button').forEach(b => b.onclick = () => { draft[key] = +b.dataset.v; renderRythme(); });
  chips('lines', 'lines'); chips('goal-months', 'months');
  $('mode-switch').onclick = () => { draft.mode = draft.mode === 'duree' ? 'rythme' : 'duree'; renderRythme(); };
  const DN = [[1, 'L'], [2, 'M'], [3, 'M'], [4, 'J'], [5, 'V'], [6, 'S'], [0, 'D']];
  $('days').innerHTML = DN.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('');
  $('days').querySelectorAll('button').forEach(b => b.onclick = () => {
    const v = +b.dataset.v; draft.days = draft.days.includes(v) ? draft.days.filter(x => x !== v) : [...draft.days, v];
    if (!draft.days.length) draft.days = [v];
    renderRythme();
  });
  if (draft.classDay === undefined) draft.classDay = 2;
  const CD = [[-1, 'Aucun'], [1, 'L'], [2, 'M'], [3, 'M'], [4, 'J'], [5, 'V'], [6, 'S'], [0, 'D']];
  $('class-day').innerHTML = CD.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('');
  $('class-day').querySelectorAll('button').forEach(b => b.onclick = () => { draft.classDay = +b.dataset.v; renderRythme(); });
  $('st-prev').onclick = () => { if (step > 1) { step--; renderStep(); } else if (cfg) show('learn'); };
  $('st-next').onclick = () => { if (step < 4) { step++; renderStep(); } else saveSettings(); };
  renderPassages(); renderRythme(); renderStep();
}
function renderStep() {
  document.querySelectorAll('.step').forEach(x => x.classList.toggle('hidden', +x.dataset.step !== step));
  $('steps').innerHTML = STEPS.map((t, i) => `<button class="${i + 1 === step ? 'on' : i + 1 < step ? 'past' : ''}" data-i="${i + 1}"><b>${i + 1}</b><span>${t}</span></button>`).join('');
  $('steps').querySelectorAll('button').forEach(b => b.onclick = () => { step = +b.dataset.i; renderStep(); });
  $('st-prev').textContent = step === 1 ? (cfg ? 'Fermer' : 'Retour') : 'Retour';
  $('st-prev').classList.toggle('invisible', step === 1 && !cfg);
  $('st-next').textContent = step < 4 ? 'Suivant' : (cfg ? 'Enregistrer' : "C'est parti !");
  $('backup-card').classList.toggle('hidden', step !== 4);
  if (step === 4) renderDayType();
  lucide.createIcons(); window.scrollTo(0, 0);
}
function renderPassages() {
  const whole = x => x.a1 === 1 && x.a2 === ayahCount(x.s), groups = [];
  draft.passages.forEach((x, i) => {
    const g = groups[groups.length - 1], prev = g && draft.passages[g[g.length - 1]];
    if (g && whole(x) && whole(prev) && prev.t === x.t && x.s === prev.s + 1) g.push(i); else groups.push([i]);
  });
  const nm = i => esc(MUSHAF.surahs[i][0]);
  $('passages').innerHTML = groups.length ? groups.map((g, gi) => {
    const x = draft.passages[g[0]], y = draft.passages[g[g.length - 1]];
    const title = g.length > 1 ? `${nm(x.s)} → ${nm(y.s)}` : `${nm(x.s)} <span class="ar">${MUSHAF.surahs[x.s][1]}</span>`;
    const what = g.length > 1 ? `${g.length} sourates` : whole(x) ? 'toute la sourate' : `versets ${x.a1} à ${x.a2}`;
    return `<div class="pass ${x.t}">
      <div class="pass-top"><div><b>${title}</b><small>${what}</small></div><button class="p-del" data-g="${gi}" aria-label="Enlever"><i data-lucide="trash-2"></i></button></div>
      <div class="pills"><button class="old ${x.t === 'old' ? 'on' : ''}" data-g="${gi}" data-v="old">Bien mémorisée</button><button class="rec ${x.t === 'recent' ? 'on' : ''}" data-g="${gi}" data-v="recent">À renforcer</button></div>
    </div>`;
  }).join('') : '<p class="hint">Rien pour l\'instant. Si tu débutes, passe à l\'étape suivante.</p>';
  $('passages').querySelectorAll('.p-del').forEach(b => b.onclick = () => { const g = new Set(groups[+b.dataset.g]); draft.passages = draft.passages.filter((_, i) => !g.has(i)); renderPassages(); });
  $('passages').querySelectorAll('.pills button').forEach(b => b.onclick = () => { groups[+b.dataset.g].forEach(i => { draft.passages[i].t = b.dataset.v; }); renderPassages(); });
  lucide.createIcons();
}
function renderRythme() {
  $('rythme-box').classList.toggle('hidden', draft.mode !== 'rythme');
  $('duree-box').classList.toggle('hidden', draft.mode !== 'duree');
  $('mode-switch').textContent = draft.mode === 'rythme' ? 'Je préfère choisir une date de fin' : 'Je préfère choisir combien j\'apprends par jour';
  $('lines').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === draft.lines));
  $('goal-months').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === draft.months));
  $('days').querySelectorAll('button').forEach(b => b.classList.toggle('on', draft.days.includes(+b.dataset.v)));
  $('class-day').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === draft.classDay));
  const c = JSON.parse(JSON.stringify(draft)), keep = finalize(c), S = simulate(c, keep, c.L), o = learnOrder(c);
  let h = '';
  if (draft.mode === 'duree') h += `<p>Il te faut <b>${c.L} lignes par jour</b> (≈ ${(c.L / 15).toFixed(1).replace('.', ',').replace(',0', '')} page).</p>`;
  if (S.end) h += `<p>Il te reste <b>${o.seq.length} pages</b> à apprendre.<br>Tout le Coran appris et révisé vers <b>${fmt(S.end, { month: 'long', year: 'numeric' })}</b>.</p>`;
  if (c.L > 25) h += '<p class="late">C\'est beaucoup par jour : prends plus de temps.</p>';
  $('result').innerHTML = h;
}
function renderDayType() {
  const c = JSON.parse(JSON.stringify(draft)), keep = finalize(c), o = learnOrder(c);
  let d = c.start; while (!c.days.includes(weekday(d))) d = addDays(d, 1); // un jour où on apprend
  const tasks = genDay(d, stateFrom(keep, d), c, o, c.L);
  $('day-type').innerHTML = tasksHtml(tasks, {}, false) + '<p class="hint">Exemple pour ton premier jour d\'apprentissage.</p>';
}
const sortKey = x => JSON.stringify([...(x || [])].sort((a, b) => a - b));
const sameBase = (a, b) => a.direction === b.direction && sortKey(a.known) === sortKey(b.known) && JSON.stringify(a.passages || []) === JSON.stringify(b.passages || []) && JSON.stringify(a.startAt || null) === JSON.stringify(b.startAt || null);
function finalize(c) {
  c.start = cfg && sameBase(c, cfg) ? cfg.start : todayStr();
  c.goal = addDays(c.start, Math.round(c.months * 30.44));
  const o = learnOrder(c), keep = cfg && sameBase(c, cfg) ? records : {};
  const from = c.start > todayStr() ? c.start : todayStr();
  const st = stateFrom(keep, from);
  c.L = c.mode === 'duree' ? linesPerDayFor(c, totalLines(o.seq) - st.learned, from) : c.lines;
  return keep;
}
function saveSettings() {
  const c = JSON.parse(JSON.stringify(draft));
  if (cfg && !sameBase(c, cfg) && Object.keys(records).length && !confirm('Tu as changé ce que tu sais ou où tu en es : les cases déjà cochées du hifz repartent de zéro (ta lecture ne change pas). Continuer ?')) return;
  records = finalize(c); cfg = c; saveAll(); show('learn');
}

/* ---------- Sauvegarde ---------- */
$('export').onclick = () => {
  const blob = new Blob([JSON.stringify({ cfg, records, reading }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `programme-hifz-${todayStr()}.json`; a.click();
};
$('import').onchange = async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text());
    if (!d.cfg && !d.reading) throw 0;
    cfg = d.cfg || null; records = d.records || {}; if (d.reading) reading = d.reading;
    saveAll(); alert('Ta sauvegarde est restaurée.'); show('learn');
  } catch { alert('Ce fichier n\'est pas une sauvegarde valide.'); }
};

/* ---------- Démarrage ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// pas encore de programme : on le prépare tout de suite, sans passer par les réglages
if (!cfg) { const c = JSON.parse(JSON.stringify(DEF)); records = finalize(c); cfg = c; saveAll(); }
show('learn');
