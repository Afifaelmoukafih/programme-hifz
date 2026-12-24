/* Mon programme de hifz — écrans, cases à cocher, calendrier, progression */
const $ = id => document.getElementById(id);
const DEF = { mode: 'duree', months: 24, lines: 8, start: todayStr(), days: [1, 2, 3, 4, 5, 6], direction: 'nas', known: [], cycle: 10 };
let cfg = JSON.parse(localStorage.getItem('cfg') || 'null');
let records = JSON.parse(localStorage.getItem('records') || '{}');
let simCache = null, calMonth = null, selDate = null;
const saveAll = () => { localStorage.setItem('cfg', JSON.stringify(cfg)); localStorage.setItem('records', JSON.stringify(records)); simCache = null; };
const fmt = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => parse(s).toLocaleDateString('fr-FR', o);
const fmtLong = s => fmt(s, { day: 'numeric', month: 'long', year: 'numeric' });
const ord = () => learnOrder(cfg);
const sim = () => simCache || (simCache = simulate(cfg, records, cfg.L));
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/* ---------- Navigation ---------- */
document.querySelectorAll('.tabbtn').forEach(b => b.onclick = () => show(b.dataset.tab));
function show(t) {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x.id === 'tab-' + t));
  document.querySelectorAll('.tabbtn').forEach(x => x.classList.toggle('active', x.dataset.tab === t));
  if (t === 'today') renderToday();
  if (t === 'cal') renderCal();
  if (t === 'set') renderSettings();
  window.scrollTo(0, 0);
}

/* ---------- Tâches d'un jour ---------- */
const TASK = {
  n: { t: 'Apprendre', icon: 'book-open', cls: 'k-n' },
  s: { t: 'Révision récente', icon: 'repeat', cls: 'k-s' },
  m: { t: 'Révision ancienne', icon: 'library', cls: 'k-m' },
  f: { t: 'Révision complète', icon: 'award', cls: 'k-f' },
};
function taskText(k, t) {
  if (k === 'n') return t.parts.map(x => `Page ${x.p} · ${x.l1 === 1 && x.l2 === x.L ? 'page entière' : (x.l1 === x.l2 ? `ligne ${x.l1}` : `lignes ${x.l1} à ${x.l2}`)}`).join('<br>') +
    `<small>${esc(surahLabel(t.pages))} · ${t.lines} lignes</small>`;
  if (k === 'f') return `Juz ${t.juz} en entier<small>${pagesText(t.pages)} · ${esc(surahLabel(t.pages))}</small>`;
  return `${pagesText(t.pages)}<small>${esc(surahLabel(t.pages))} · ${t.pages.length} page${t.pages.length > 1 ? 's' : ''}</small>`;
}
function tasksHtml(tasks, done, editable) {
  if (tasks.end) return '<p class="end">MachaAllah, tu as terminé tout le programme. Qu\'Allah le garde dans ton cœur.</p>';
  const keys = ['n', 's', 'm', 'f'].filter(k => tasks[k]);
  if (!keys.length) return '<p class="muted">Rien de prévu ce jour-là.</p>';
  return keys.map(k => `<div class="task ${TASK[k].cls} ${done && done[k] ? 'ok' : ''}">
      <span class="t-ic"><i data-lucide="${TASK[k].icon}"></i></span>
      <div class="t-body"><b>${TASK[k].t}</b><p>${taskText(k, tasks[k])}</p></div>
      ${editable ? `<button class="check" data-k="${k}" aria-label="Cocher"><i data-lucide="${done && done[k] ? 'check' : 'circle'}"></i></button>` :
        (done && done[k] ? '<span class="check static"><i data-lucide="check"></i></span>' : '')}
    </div>`).join('');
}

/* ---------- AUJOURD'HUI ---------- */
function todayTasks() {
  const d = todayStr();
  if (records[d]) return records[d].tasks;
  return genDay(d, stateFrom(records, d), cfg, ord(), cfg.L);
}
function renderToday() {
  const d = todayStr();
  $('today-date').textContent = fmt(d);
  if (d < cfg.start) {
    $('today-title').textContent = 'Bientôt';
    $('tasks').innerHTML = `<p class="muted">Ton programme commence le <b>${fmt(cfg.start)}</b>. Tu peux regarder le calendrier en attendant.</p>`;
    $('ring').innerHTML = ''; $('today-msg').innerHTML = '';
  } else {
    const tasks = todayTasks(), done = (records[d] && records[d].done) || {};
    const keys = ['n', 's', 'm', 'f'].filter(k => tasks[k]), nb = keys.filter(k => done[k]).length;
    $('today-title').textContent = `Jour ${diffDays(cfg.start, d) + 1}`;
    $('tasks').innerHTML = tasksHtml(tasks, done, true);
    $('ring').innerHTML = keys.length ? ring(nb / keys.length, `${nb}/${keys.length}`) : '';
    $('tasks').querySelectorAll('.check').forEach(b => b.onclick = () => {
      records[d] = records[d] || { tasks, done: {} };
      records[d].done[b.dataset.k] = !records[d].done[b.dataset.k];
      if (!Object.values(records[d].done).some(Boolean)) delete records[d]; // rien de coché : le jour reste libre
      saveAll(); renderToday();
      if (records[d] && isComplete(records[d].tasks, records[d].done) && navigator.vibrate) navigator.vibrate(60);
    });
    let msg = '';
    if (keys.length && nb === keys.length) msg = '<p class="bravo">MachaAllah, ta journée est faite ! Qu\'Allah te facilite.</p>';
    else {
      const y = addDays(d, -1);
      if (y >= cfg.start && !(records[y] && isComplete(records[y].tasks, records[y].done)) && Object.keys(records).length)
        msg = '<p class="muted small">Hier n\'a pas été terminé : ce n\'est pas grave, le programme reprend là où tu t\'es arrêtée.</p>';
    }
    $('today-msg').innerHTML = msg;
  }
  renderProgress();
  lucide.createIcons();
}
function ring(f, label) {
  const r = 26, c = 2 * Math.PI * r;
  return `<svg viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="${r}" fill="none" stroke="#e8e0cf" stroke-width="7"/>
    <circle cx="32" cy="32" r="${r}" fill="none" stroke="#1f5f4a" stroke-width="7" stroke-linecap="round" stroke-dasharray="${c * f} ${c}" transform="rotate(-90 32 32)"/>
    <text x="32" y="37" text-anchor="middle" font-size="15" font-weight="700" fill="#1f5f4a">${label}</text></svg>`;
}

/* ---------- Progression ---------- */
function renderProgress() {
  const o = ord(), st = stateFrom(records, addDays(todayStr(), 1));
  const full = new Set([...o.known, ...fullPagesLearned(o.seq, st.learned)]);
  // page en cours (à moitié apprise)
  const partPage = {}; let acc = 0;
  for (const p of o.seq) { const L = linesOf(p); if (acc < st.learned && acc + L > st.learned) partPage[p] = (st.learned - acc) / L; acc += L; }
  const pages = full.size + Object.values(partPage).reduce((a, x) => a + x, 0);
  const pct = Math.floor(pages / TOTAL_PAGES * 1000) / 10;
  $('bar').style.width = Math.max(pct, 0.6) + '%';
  const pd = Math.floor(pages * 10) / 10; $('pages-done').textContent = String(pd).replace('.', ','); $('pages-word').textContent = pd >= 2 ? 'pages' : 'page';
  $('pct').textContent = String(pct).replace('.', ',') + ' %';
  // frise des 30 juz (dans l'ordre où tu apprends)
  const order = cfg.direction === 'fatiha' ? [...Array(30)].map((_, i) => i + 1) : [...Array(30)].map((_, i) => 30 - i);
  $('frise').innerHTML = order.map(j => {
    const ps = juzPages(j), f = ps.reduce((a, p) => a + (full.has(p) ? 1 : (partPage[p] || 0)), 0) / ps.length;
    return `<div class="fz ${f >= 1 ? 'done' : f > 0 ? 'part' : ''}" title="Juz ${j}"><div class="fz-in" style="height:${Math.round(f * 100)}%"></div><span>${j}</span></div>`;
  }).join('');
  // stats
  const doneDays = Object.values(records).filter(r => isComplete(r.tasks, r.done)).length;
  const s = streak(), S = sim();
  const late = S.end && cfg.goal ? diffDays(cfg.goal, S.end) : 0;
  $('streak').innerHTML = s ? `<i data-lucide="flame"></i> ${s} j` : '';
  $('stats').innerHTML = `
    <div class="stat"><b>${doneDays}</b><span>jours faits</span></div>
    <div class="stat"><b>${s}</b><span>jours d'affilée</span></div>
    <div class="stat"><b>${cfg.L}</b><span>lignes / jour</span></div>
    <div class="forecast">${S.end ? `Fin prévue : <b>${fmtLong(S.end)}</b>` : ''}
      ${cfg.mode === 'duree' ? `<br><span class="muted small">Objectif : ${fmtLong(cfg.goal)}${late > 0 ? ` · <span class="late">${late} jour${late > 1 ? 's' : ''} de retard</span>` : late < 0 ? ` · <span class="ahead">${-late} jours d'avance</span>` : ''}</span>` : ''}
      ${cfg.mode === 'duree' && late > 3 ? `<button class="small-btn" id="catchup">Rattraper : passer à ${neededL()} lignes / jour</button>` : ''}
    </div>`;
  const cu = $('catchup'); if (cu) cu.onclick = () => { cfg.L = neededL(); saveAll(); renderToday(); };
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

/* ---------- CALENDRIER ---------- */
$('cal-prev').onclick = () => { calMonth.setMonth(calMonth.getMonth() - 1); renderCal(); };
$('cal-next').onclick = () => { calMonth.setMonth(calMonth.getMonth() + 1); renderCal(); };
function dayInfo(d) {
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
    h += `<button class="cd ${info ? info.cls : 'off'} ${d === selDate ? 'sel' : ''}" data-d="${d}">${k}${type ? `<i class="dot ${type}"></i>` : ''}</button>`;
  }
  $('cal').innerHTML = h;
  $('cal').querySelectorAll('.cd').forEach(b => b.onclick = () => { selDate = b.dataset.d; renderCal(); });
  renderDetail(selDate || todayStr());
  lucide.createIcons();
}
function renderDetail(d) {
  const info = dayInfo(d), box = $('cal-detail');
  let h = `<h3>${fmt(d)}</h3>`;
  if (!info) h += `<p class="muted">${d < cfg.start ? 'Avant le début de ton programme.' : 'Après la fin de ton programme.'}</p>`;
  else if (info.cls === 'miss') h += '<p class="muted">Pas fait. Pas de souci : le programme a continué le jour suivant.</p>';
  else {
    if (d > todayStr()) h += '<p class="muted small">Prévu, si tu suis le programme chaque jour.</p>';
    h += tasksHtml(info.tasks, info.done, false);
  }
  box.innerHTML = h;
}

/* ---------- RÉGLAGES ---------- */
let draft = null;
function renderSettings() {
  draft = JSON.parse(JSON.stringify(cfg || DEF));
  $('welcome').classList.toggle('hidden', !!cfg);
  if (!cfg) draft.start = todayStr();
  const seg = (id, key) => {
    $(id).querySelectorAll('button').forEach(b => {
      b.classList.toggle('on', b.dataset.v === draft[key]);
      b.onclick = () => { draft[key] = b.dataset.v; renderSettingsUI(); };
    });
  };
  seg('mode', 'mode'); seg('direction', 'direction');
  $('goal-months').value = draft.months; $('lines').value = draft.lines; $('start').value = draft.start; $('cycle').value = draft.cycle;
  $('goal-months').onchange = () => { draft.months = +$('goal-months').value; summary(); };
  $('lines').onchange = () => { draft.lines = +$('lines').value; summary(); };
  $('start').onchange = () => { draft.start = $('start').value || todayStr(); summary(); };
  $('cycle').onchange = () => { draft.cycle = +$('cycle').value; summary(); };
  const DN = [[1, 'Lun'], [2, 'Mar'], [3, 'Mer'], [4, 'Jeu'], [5, 'Ven'], [6, 'Sam'], [0, 'Dim']];
  $('days').innerHTML = DN.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('');
  $('days').querySelectorAll('button').forEach(b => b.onclick = () => {
    const v = +b.dataset.v; draft.days = draft.days.includes(v) ? draft.days.filter(x => x !== v) : [...draft.days, v];
    if (!draft.days.length) draft.days = [v];
    renderSettingsUI();
  });
  $('known').innerHTML = [...Array(30)].map((_, i) => `<button data-v="${i + 1}">${i + 1}</button>`).join('');
  $('known').querySelectorAll('button').forEach(b => b.onclick = () => {
    const v = +b.dataset.v; draft.known = draft.known.includes(v) ? draft.known.filter(x => x !== v) : [...draft.known, v];
    renderSettingsUI();
  });
  renderSettingsUI();
}
function renderSettingsUI() {
  ['mode', 'direction'].forEach(id => $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === draft[id])));
  $('lbl-goal').classList.toggle('hidden', draft.mode !== 'duree');
  $('lbl-lines').classList.toggle('hidden', draft.mode !== 'rythme');
  $('days').querySelectorAll('button').forEach(b => b.classList.toggle('on', draft.days.includes(+b.dataset.v)));
  $('known').querySelectorAll('button').forEach(b => b.classList.toggle('on', draft.known.includes(+b.dataset.v)));
  summary();
}
function finalize(c) {
  c.goal = addDays(c.start, Math.round(c.months * 30.44));
  const o = learnOrder(c), keep = cfg && sameBase(c, cfg) ? records : {};
  const from = c.start > todayStr() ? c.start : todayStr();
  const st = stateFrom(keep, from);
  c.L = c.mode === 'duree' ? linesPerDayFor(c, totalLines(o.seq) - st.learned, from) : c.lines;
  return keep;
}
const sameBase = (a, b) => a.direction === b.direction && JSON.stringify([...a.known].sort()) === JSON.stringify([...b.known].sort()) && a.start === b.start;
function summary() {
  const c = JSON.parse(JSON.stringify(draft)), keep = finalize(c);
  const S = simulate(c, keep, c.L), o = learnOrder(c);
  const perWeek = c.days.length, pg = (c.L / 15).toFixed(1).replace('.', ',').replace(',0', '');
  const toLearn = o.seq.length;
  let h = `<h3>Ton programme</h3>
    <p><b>${c.L} lignes par jour</b> (≈ ${pg} page), ${perWeek} jour${perWeek > 1 ? 's' : ''} sur 7.</p>
    <p class="muted small">${toLearn} pages à apprendre${c.known.length ? ` (tu connais déjà ${c.known.length} juz)` : ''}.</p>`;
  if (S.end) {
    const months = Math.round(diffDays(c.start, S.end) / 30.44);
    h += `<p>Fin de l'apprentissage : <b>${S.learnEnd ? fmtLong(S.learnEnd) : '—'}</b>,<br>puis 30 jours de révision complète (1 juz par jour).</p>
      <p class="khatm">Tout le Coran appris et révisé le <b>${fmtLong(S.end)}</b><br><span class="muted small">soit environ ${months >= 12 ? `${Math.floor(months / 12)} an${months >= 24 ? 's' : ''}${months % 12 ? ` et ${months % 12} mois` : ''}` : `${months} mois`}</span></p>`;
  }
  if (c.L > 30) h += '<p class="late">C\'est beaucoup par jour. Choisis une durée plus longue ou plus de jours d\'apprentissage.</p>';
  if (cfg && !sameBase(draft, cfg) && Object.keys(records).length) h += '<p class="late small">Attention : en changeant la date de début, le sens ou ce que tu connais déjà, ta progression cochée repartira de zéro.</p>';
  $('summary').innerHTML = h;
}
$('save').onclick = () => {
  const c = JSON.parse(JSON.stringify(draft));
  if (cfg && !sameBase(c, cfg) && Object.keys(records).length && !confirm('Ta progression cochée va repartir de zéro. Continuer ?')) return;
  records = finalize(c); cfg = c; saveAll(); show('today');
};

/* ---------- Sauvegarde ---------- */
$('export').onclick = () => {
  const blob = new Blob([JSON.stringify({ cfg, records }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `programme-hifz-${todayStr()}.json`; a.click();
};
$('import').onchange = async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text());
    if (!d.cfg) throw 0;
    cfg = d.cfg; records = d.records || {}; saveAll(); alert('Ta sauvegarde est restaurée.'); show('today');
  } catch { alert('Ce fichier n\'est pas une sauvegarde valide.'); }
};

/* ---------- Démarrage ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
lucide.createIcons();
if (!cfg) show('set');
else show('today');
