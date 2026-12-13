import { days, clock, end, key, periods, selections, kindName, isLab, solve } from './solver.mjs';
import { icon, cat } from './art.mjs';
import { termName, defaultTerm, nextTerm, aggregate } from './history.mjs';
import { terms, downloadCalendar } from './export.mjs';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
document
  .querySelectorAll('[data-icon]')
  .forEach((el) =>
    el.replaceWith(document.createRange().createContextualFragment(icon(el.dataset.icon))),
  );
const blank = () => ({
  codes: [],
  locks: {},
  teachers: {},
  blocked: [],
  prefs: { early: true, free: false, gaps: true, late: false, spares: true },
  choice: [],
});
const examples = {
  20261: ['EEE 342', 'EEE 351', 'MATH 255', 'ECON 107', 'ENG 401'],
  20262: ['EEE 342', 'EEE 351', 'EEE 429', 'CS 342', 'MATH 242'],
};
const read = (k, def) => {
  try {
    return JSON.parse(localStorage.getItem('bs2:' + k)) ?? def;
  } catch {
    return def;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem('bs2:' + k, JSON.stringify(v));
  } catch {
    say('Bu tarayıcı değişiklikleri saklayamıyor.');
  }
};
let term = read('term', null),
  state = blank(),
  courses = [],
  catalog = [],
  data = {},
  backup,
  results,
  idx = 0,
  stamp = 0;
let saved = read('saved', []),
  pending = false,
  live = false,
  toastTimer,
  previousState;
const current = () => results?.plans[idx];
const number = (n) => String(n).padStart(2, '0');
const symbol = (c) =>
  c.startsWith('MATH')
    ? 'sum'
    : c.startsWith('CS')
      ? 'code'
      : c.startsWith('ECON')
        ? 'chart'
        : c === 'EEE 351'
          ? 'radio'
          : c.startsWith('EEE')
            ? 'wave'
            : 'book';
const slotName = (m) => clock(m.from) + '–' + end(m.from + m.length - 1);
function say(text, undo = false) {
  clearTimeout(toastTimer);
  $('toast').innerHTML = esc(text) + (undo ? ' <button id="undo">Geri al</button>' : '');
  $('toast').hidden = false;
  if (undo)
    $('undo').onclick = () => {
      state = previousState;
      compute(true);
      $('toast').hidden = true;
    };
  toastTimer = setTimeout(() => ($('toast').hidden = true), undo ? 6400 : 3600);
}
function modal(title, body) {
  $('dialog-h').textContent = title;
  $('body').innerHTML = body;
  if (!$('dialog').open) $('dialog').showModal();
  $('dialog').scrollTop = 0;
}
const close = () => $('dialog').close();
$('close').onclick = close;
$('dialog').onclick = (e) => {
  if (e.target === $('dialog')) {
    const b = $('dialog').getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) close();
  }
};
const snapshot = () => structuredClone({ ...state, term });
function commit(text) {
  if (text) {
    previousState = snapshot();
    say(text, true);
  } else $('toast').hidden = true;
}
function persist() {
  state.choice = current()?.choice || [];
  write('term', term);
  write(term, state);
}
function compute(restore = false) {
  courses = state.codes.map((code) => ({
    ...catalog.find((c) => c.code === code),
    ...data[code],
    code,
  }));
  results = solve(courses, state);
  idx = restore
    ? Math.max(
        0,
        results.plans.findIndex((p) => p.choice.join() === state.choice?.join()),
      )
    : 0;
  draw();
}
function navigate(i) {
  if (!current() || pending) return;
  idx = (i + results.plans.length) % results.plans.length;
  draw();
}
const api = async (url, ms = 18000) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw Error('Veri alınamadı.');
  return res.json();
};
async function detail(code, refresh = false, termId = term, restore = false) {
  if (data[code] && !refresh) return data[code];
  const back = backup?.detail[code];
  const recent = read('detail:' + termId + ':' + code, null);
  if (restore && !refresh && (recent || back))
    return recent && (!back || recent.updated > back.updated) ? recent : back;
  if (
    !refresh &&
    recent &&
    (!back || recent.updated > back.updated) &&
    Date.now() - Date.parse(recent.updated) < 3600000
  )
    return recent;
  if (back && !refresh && Date.now() - Date.parse(back.updated) < 3600000) return back;
  const res = await api(
    'api/stars?term=' + termId + '&code=' + encodeURIComponent(code) + (refresh ? '&refresh' : ''),
    60000,
  ).catch(() => recent || back);
  if (!Array.isArray(res?.sections)) throw Error('Şube bilgisi alınamadı.');
  write('detail:' + termId + ':' + code, res);
  return res;
}
function busy(value, label = 'Dersler yükleniyor…') {
  pending = value;
  $('query').disabled = value;
  for (const container of [
    document.querySelector('.board'),
    document.querySelector('nav'),
    $('prefs'),
    $('courses'),
    $('extra'),
  ])
    container.inert = value;
  $('query').placeholder = value ? label : 'Ders kodu veya adı ara';
  $('term').disabled = value;
  document.body.classList.toggle('pending', value);
  if (!value && document.body.classList.contains('show-side')) side(true);
}
async function load(next, requested, refresh = false) {
  if (pending) return;
  $('toast').hidden = true;
  side(false);
  busy(true);
  dismiss();
  close();
  const old = { term, state, catalog, data, backup, stamp, live };
  try {
    term = next;
    showTerms(term);
    backup = bundledTerms.includes(term) ? await api('data/' + term + '.json').catch(() => null) : null;
    const cached = read('catalog:' + term, null);
    const local = cached && (!backup || cached.updated > backup.updated) ? cached : backup;
    const needsUpdate = refresh || !local;
    const index = needsUpdate
      ? await api('api/stars?term=' + term + (refresh ? '&refresh' : ''), 9000).catch(() => local)
      : local;
    if (!index?.courses?.length) throw Error();
    catalog = index.courses;
    stamp = index.updated;
    data = {};
    if (index !== local) write('catalog:' + term, { courses: catalog, updated: stamp });
    const initial = blank();
    if (examples[term]?.every((code) => catalog.some((c) => c.code === code))) {
      initial.codes = [...examples[term]];
      initial.prefs.free = true;
    }
    state = requested || read(term, initial);
    state.teachers ??= {};
    const known = state.codes.filter((c) => catalog.some((x) => x.code === c));
    if (known.length !== state.codes.length) throw Error();
    // Limit parallel work, especially while restoring a long saved list.
    for (let n = 0; n < state.codes.length; n += 3) {
      const batch = state.codes.slice(n, n + 3);
      const fetched = await Promise.allSettled(batch.map((code) => detail(code, refresh, term, true)));
      fetched.forEach((result, index) => {
        if (result.status !== 'fulfilled') throw result.reason;
        data[batch[index]] = result.value;
      });
    }
    live = refresh || !backup;
    compute(true);
    write('visited', [...new Set([...read('visited', []), term])]);
    const stale = [stamp, ...courses.map((c) => c.updated)].some(
      (date) => Date.now() - Date.parse(date) > 3600000,
    );
    if (stale && !refresh) {
      checkedAt = 0;
      setTimeout(autoSync, 100);
    }
    if (refresh) {
      say(
        stale
          ? 'Bazı bilgiler yenilenemedi. Son kayıtlar gösteriliyor.'
          : 'Ders listesi ve seçili şubeler güncellendi.',
      );
    }
  } catch {
    term = old.term;
    state = old.state;
    catalog = old.catalog;
    data = old.data;
    backup = old.backup;
    stamp = old.stamp;
    live = old.live;
    if (!catalog.length && !requested && next !== activeTerm) {
      busy(false);
      await load(activeTerm);
      return say(termName(next) + ' yüklenemedi. Aktif dönem açıldı.');
    }
    if (!catalog.length && !requested?.fallback) {
      const stored = read('20261', null);
      busy(false);
      await load('20261', { ...blank(), fallback: true });
      if (stored) write('20261', stored);
      write('term', next);
      checkedAt = 0;
      return say('Kayıtlı liste yüklenemedi. STARS bağlantısını kontrol et.');
    }
    showTerms(term);
    say(termName(next) + ' için dönem veya şube bilgileri alınamadı. STARS erişimini kontrol et.');
  } finally {
    busy(false);
  }
}
function dismiss() {
  $('matches').hidden = true;
  $('query').value = '';
  highlight = -1;
}
let highlight = -1;
const norm = (s) => s.toLowerCase().replace(/[\s.-]/g, '');
function search() {
  const q = norm($('query').value);
  const rank = (c) => (norm(c.code).startsWith(q) ? 0 : 1);
  const list = catalog
    .filter((c) => norm(c.code + ' ' + c.title).includes(q) && !state.codes.includes(c.code))
    .sort((a, b) =>
      q ? rank(a) - rank(b) : Number(!!backup?.detail[b.code]) - Number(!!backup?.detail[a.code]),
    )
    .slice(0, 50);
  $('matches').innerHTML =
    list
      .map(
        (c) =>
          `<button data-add="${esc(c.code)}"><span><strong>${esc(c.code)}</strong><small>${esc(c.title)}</small></span>${icon('plus')}</button>`,
      )
      .join('') || '<p>Eşleşen başka ders yok.</p>';
  $('matches').hidden = false;
  $('matches').scrollTop = 0;
  highlight = -1;
}
$('query').onfocus = $('query').oninput = $('query').onclick = search;
$('query').onkeydown = (e) => {
  const buttons = [...$('matches').querySelectorAll('button')];
  if (e.key === 'Escape') {
    dismiss();
    $('query').blur();
    return;
  }
  if (!buttons.length || $('matches').hidden) return;
  if (e.key === 'Enter') buttons[Math.max(0, highlight)].click();
  if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  highlight =
    highlight < 0 && e.key === 'ArrowUp'
      ? buttons.length - 1
      : (highlight + (e.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
  buttons.forEach((b, i) => b.classList.toggle('active', i === highlight));
  buttons[highlight].scrollIntoView({ block: 'nearest' });
};
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.search')) dismiss();
});
document.querySelector('.search').addEventListener('focusout', (e) => {
  if (!e.currentTarget.contains(e.relatedTarget)) $('matches').hidden = true;
});
$('matches').onclick = async (e) => {
  const code = e.target.closest('button')?.dataset.add;
  if (!code || pending) return;
  if (state.codes.length >= 12) return say('En fazla 12 ders ekleyebilirsin.');
  dismiss();
  busy(true, code + ' şubeleri alınıyor…');
  try {
    const info = await detail(code, live && !data[code]);
    if (!info.sections.some((s) => s.meetings.length))
      return say(code + ' için henüz saat açıklanmamış.');
    data[code] = info;
    commit();
    state.codes.push(code);
    compute();
    if (info.failed) say(info.failed + ' şubenin saati alınamadı.');
  } catch {
    say('Şubeler alınamadı. Sunucu ve STARS bağlantısını kontrol et.');
  } finally {
    busy(false);
  }
};
$('term').onchange = (e) => load(e.target.value);
function side(open) {
  document.body.classList.toggle('show-side', open);
  $('shade').hidden = !open;
  if (open) $('close-side').focus();
  if (!pending) {
    document.querySelector('.board').inert = open;
    document.querySelector('.top').inert = open;
  }
}
$('mobile-menu').onclick = () => side(true);
$('shade').onclick = $('close-side').onclick = () => side(false);

const histories = new Map();
const historyKey = (code) => term + '|' + code;
const gpaText = (n) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function gradeFor(code, teacher) {
  const data = histories.get(historyKey(code));
  return data?.records ? aggregate(data.records, teacher, term) : null;
}
function fillGrades(code) {
  const data = histories.get(historyKey(code));
  for (const el of document.querySelectorAll('[data-grade]')) {
    if (el.dataset.grade !== code) continue;
    const grade = gradeFor(code, el.dataset.teacher);
    const short = el.classList.contains('gpa');
    if (grade) {
      const value = gpaText(grade.gpa);
      el.textContent = short ? value : value + ' / 4';
      el.title = 'Şube not ortalaması · ' + grade.sections + ' şube · ' + grade.students + ' öğrenci';
      el.setAttribute('aria-label', el.title + ' · ' + value);
    } else {
      el.textContent = data === undefined ? '…' : short ? '—' : data?.records ? 'Veri yok' : 'Alınamadı';
      el.title =
        data === undefined
          ? 'Geçmiş notlar alınıyor'
          : data?.records
            ? 'Geçmiş şube notu yok'
            : 'STARS’a ulaşılamadı';
    }
  }
  const panel = $('grade-table');
  if (panel?.dataset.code !== code) return;
  if (!data?.records) {
    panel.textContent = data === undefined ? 'Şube notları alınıyor…' : 'STARS verisi alınamadı.';
    return;
  }
  const c = courses.find((c) => c.code === code);
  if (!c) return;
  const teachers = [...new Set(c.sections.map((s) => s.teacher))];
  panel.innerHTML =
    teachers
      .map((name) => {
        const g = gradeFor(code, name);
        if (!g) return '<p>' + esc(name) + ' · Geçmiş not yok</p>';
        return (
          '<details><summary><b>' +
          esc(name) +
          '</b><strong>' +
          gpaText(g.gpa) +
          '</strong><small>' +
          g.periods.length +
          ' dönem · ' +
          g.sections +
          ' şube · ' +
          g.students +
          ' öğrenci</small></summary>' +
          g.periods
            .map(
              (p) =>
                '<div class="period">' +
                termName(p.term) +
                '<span>' +
                p.sections +
                ' şube · ' +
                p.students +
                ' öğrenci</span><b>' +
                gpaText(p.total / p.students) +
                '</b></div>',
            )
            .join('') +
          '</details>'
        );
      })
      .join('') +
    '<small>Veri tarihi · ' +
    new Date(data.updated).toLocaleDateString('tr-TR') +
    '</small>';
}
const fetchingGrades = new Set();
async function grades(code) {
  const id = historyKey(code);
  fillGrades(code);
  if (
    fetchingGrades.has(id) ||
    Date.now() - (histories.get(historyKey(code))?.checkedAt || 0) <
      (histories.get(historyKey(code))?.records ? 86400000 : 60000)
  )
    return;
  fetchingGrades.add(id);
  try {
    const info = await api('api/grades?term=' + term + '&code=' + encodeURIComponent(code));
    histories.set(id, { ...info, checkedAt: Date.now() });
  } catch {
    histories.set(id, { ...histories.get(id), checkedAt: Date.now() });
  } finally {
    fetchingGrades.delete(id);
    if (id === historyKey(code)) fillGrades(code);
  }
}
function gradeLabel(code, teacher, short = false) {
  return (
    '<span class="' +
    (short ? 'gpa' : 'option-gpa') +
    '" data-grade="' +
    esc(code) +
    '" data-teacher="' +
    esc(teacher) +
    '">…</span>'
  );
}

function draw() {
  persist();
  const p = current(),
    n = courses.length;
  $('count').textContent = n;
  $('saved-count').textContent = saved.length;
  $('clear').disabled = !n && !state.blocked.length;
  $('unblock').hidden = !state.blocked.length;
  $('courses').innerHTML =
    courses
      .map((c, i) => {
        const nos = selections(state.locks[c.code]), names = selections(state.teachers[c.code]);
        const filter = [names.length && names.length + ' hoca', nos.length && nos.length + ' şube'].filter(Boolean).join(' · ');
        const section = c.sections.find((s) => s.no === (p?.choice[i] || (nos.length === 1 ? nos[0] : null)));
        const teacher = section?.teacher || (names.length === 1 ? names[0] : '');
        return `<div class="course c${i % 8}">
      <button class="details" data-open="${i}" title="${esc(c.title)} · Hoca ve şube filtreleri">
        <span class="subject">${icon(symbol(c.code), 20)}</span>
        <span class="course-copy"><strong>${esc(c.code)} ${section ? '<span class="section-no">· ' + number(section.no) + '</span>' : ''} ${filter ? '<span class="filter-badge">' + icon('tune', 13) + esc(filter) + '</span>' : ''}</strong>
        <small>${esc(c.title)}</small>
        <span class="instructor">${esc(teacher || 'Hoca ve şube seç')} ${icon('tune', 14)}</span></span>
        ${teacher ? gradeLabel(c.code, teacher, true) : ''}
      </button><button data-remove="${i}" aria-label="${esc(c.code)} dersini çıkar">${icon('x', 16)}</button></div>`;
      })
      .join('') || '<p class="empty">Arama kutusundan ilk dersini ekle.</p>';
  document
    .querySelectorAll('[data-pref]')
    .forEach((b) => b.setAttribute('aria-checked', state.prefs[b.dataset.pref]));
  for (const id of ['previous', 'next', 'page']) $(id).disabled = results.plans.length < 2;
  for (const id of ['save', 'share', 'export']) $(id).disabled = !p;
  $('save').setAttribute(
    'aria-pressed',
    saved.some((s) => equal(s, state)),
  );
  $('save').title = $('save').ariaLabel =
    $('save').getAttribute('aria-pressed') === 'true' ? 'Kayıttan çıkar' : 'Programı kaydet';
  $('page').title = (results.truncated ? 'En az ' : '') + results.total + ' uygun program';
  $('page').innerHTML = `<strong>${p ? idx + 1 : 0}</strong><span>/</span>${results.plans.length}`;
  const credits = courses.reduce((sum, c) => sum + c.credit, 0);
  $('summary').innerHTML = [
    n + ' ders',
    credits + ' kredi',
    ...(p ? [p.days + ' gün', p.early + ' erken ders', p.gaps + ' saat ara'] : []),
  ]
    .map((s) => '<span>' + s + '</span>')
    .join('');
  const warning = [];
  if (results.truncated)
    warning.push('Arama sınırına ulaşıldı. Daha kesin sonuç için bazı şubeleri sabitle.');
  if (results.total > results.plans.length)
    warning.push(
      results.total.toLocaleString('tr-TR') +
        ' sonuçtan en iyi ' +
        results.plans.length +
        ' program gösteriliyor.',
    );
  if (courses.some((c) => c.failed)) warning.push('Bazı şubelerin saatleri eksik.');
  if (n && !p) {
    if (results.withoutFree)
      warning.push(
        'Bir günü boş bırakan program yok. <button data-relax="free">Beş günü de kullan</button>',
      );
    else if (results.conflict.length === 2)
      warning.push(esc(results.conflict.join(' ve ')) + ' şubeleri çakışıyor.');
    else if (results.conflict.length)
      warning.push(esc(results.conflict[0]) + ' için uygun şube kalmadı.');
    else warning.push('Bu dersler ve kısıtlarla çakışmasız program bulunamadı.');
    if (state.blocked.length) warning.push('<button data-relax="blocked">Saatleri aç</button>');
    if (Object.keys(state.locks).length || Object.keys(state.teachers).length)
      warning.push('<button data-relax="locks">Hoca ve şube filtrelerini kaldır</button>');
  }
  if (courses.some((c) => Date.now() - Date.parse(c.updated) > 86400000))
    warning.push('Bazı şubeler için arşivdeki saatler gösteriliyor. STARS’tan güncelleyebilirsin.');
  $('notice').hidden = !warning.length;
  $('notice').innerHTML = warning.join(' ');
  $('source').innerHTML =
    icon('refresh', 14) +
    ' STARS · ' +
    new Date(stamp).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
  drawGrid();
  for (const c of courses) grades(c.code);
}
function equal(s, t) {
  return (
    s.term === term &&
    s.codes.join() === t.codes.join() &&
    s.choice.join() === t.choice.join() &&
    s.prefs.spares === t.prefs.spares
  );
}
function items() {
  return current()
    ? courses.flatMap((c, i) => {
        const s = c.sections.find((s) => s.no === current().choice[i]);
        return periods(s.meetings, state.prefs.spares).map((m) => ({
          ...m,
          code: c.code,
          teacher: s.teacher,
          no: s.no,
          i,
        }));
      })
    : [];
}
function drawGrid() {
  const all = items(),
    grid = $('calendar');
  const columns = Math.max(
    5,
    ...all.map((m) => m.day + 1),
    ...state.blocked.map((x) => 1 + Math.floor(x / 14)),
  );
  const rows = Math.max(10, ...all.map((m) => m.from + m.length));
  grid.classList.toggle('weekdays', columns === 5);
  grid.style.setProperty('--cols', columns);
  grid.style.setProperty('--rows', rows);
  const pos = (x, y, n = 1) => `style="grid-column:${x + 2};grid-row:${y + 2}/span ${n}"`;
  let out = '<div class="head time">' + icon('clock', 17) + '</div>';
  for (let d = 0; d < columns; d++) {
    const free = current() && !all.some((m) => m.day === d);
    const full = state.blocked.filter((v) => Math.floor(v / 14) === d).length === 14;
    out += `<button class="head ${full ? 'locked' : ''}" ${pos(d, -1)} data-day="${d}" title="${days[d]} gününü ${full ? 'aç' : 'kapat'}">${full ? icon('lock', 13) : ''}<span>${days[d]}</span><span class="short">${['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'][d]}</span></button>`;
    if (free && !state.blocked.some((v) => Math.floor(v / 14) === d))
      out += `<div class="day-off" ${pos(d, 0, rows)}>${cat}<span>Boş gün</span></div>`;
  }
  for (let h = 0; h < rows; h++) {
    out += `<button class="time" ${pos(-1, h)} data-hour="${h}" title="Hafta içi bu saati aç / kapat">${clock(h)}</button>`;
    for (let d = 0; d < columns; d++) {
      const k = key(d, h),
        no = state.blocked.includes(k);
      out += `<button tabindex="-1" class="slot ${no ? 'blocked' : ''}" data-slot="${k}" ${pos(d, h)} aria-label="${days[d]} ${clock(h)} ${no ? 'aç' : 'kapat'}">${no ? icon('x', 14) : ''}</button>`;
    }
  }
  for (const m of all) {
    const lab = isLab(m.kind);
    const where = lab ? ['Lab', m.room].filter(Boolean).join(' · ') : m.room || (kindName(m.kind) === 'Ders' ? '' : kindName(m.kind));
    const label = [
      m.code + '-' + number(m.no),
      m.teacher,
      days[m.day] + ' ' + slotName(m),
      kindName(m.kind) + ' · ' + (m.room || 'Derslik henüz açıklanmadı'),
      ...m.spares.map((s) => 'Spare hour ' + clock(s)),
    ].join('\n');
    out += `<button class="meeting c${m.i % 8} len${m.length}${lab ? ' lab' : ''}" ${pos(m.day, m.from, m.length)} data-open="${m.i}" data-time="${key(m.day, m.from)}" data-length="1" title="${esc(label)}" aria-label="${esc(label)}">
      <strong>${esc(m.code)}<span><i>-</i>${number(m.no)}</span></strong>
      <small class="place"><span>${slotName(m)}</span>${where ? '<span class="room">' + esc(where) + '</span>' : ''}</small>
    </button>`;
  }
  grid.innerHTML = out;
  drawAgenda(all, columns);
}
function drawAgenda(all, columns) {
  $('agenda').innerHTML = !current()
    ? '<p class="empty">Ders ve tercihlerini seçtiğinde programın burada görünecek.</p>'
    : days
        .slice(0, columns)
        .map((day, d) => {
          const meetings = all.filter((m) => m.day === d).sort((a, b) => a.from - b.from);
          return (
            '<section><h3>' +
            day +
            (meetings.length ? '' : '<span>Boş gün</span>') +
            '</h3>' +
            meetings
              .map(
                (
                  m,
                ) => `<button class="lesson c${m.i % 8}${isLab(m.kind) ? ' lab' : ''}" data-open="${m.i}" data-time="${key(m.day, m.from)}" data-length="1">
        <span class="lesson-time">${clock(m.from)}<small>${end(m.from + m.length - 1)}</small></span>
        <span class="lesson-copy"><strong>${esc(m.code)} · ${number(m.no)}</strong>
        <span>${esc(courses[m.i].title)}</span><span class="lesson-meta">${esc(m.teacher)}</span></span>
        <span class="lesson-room">${icon('pin', 15)}${esc(m.room || 'Derslik —')}${kindName(m.kind) !== 'Ders' ? ' · ' + esc(kindName(m.kind)) : ''}${m.spares.length ? ' · Spare hour' : ''}</span>
        </button>`,
              )
              .join('') +
            '</section>'
          );
        })
        .join('');
}
function toggleAgenda(on) {
  document.body.classList.toggle('agenda-on', on);
  $('switch-view').setAttribute('aria-pressed', on);
  $('switch-view').innerHTML = on ? icon('calendar', 16) + 'Çizelge' : icon('list', 17) + 'Liste';
}
$('switch-view').onclick = () => {
  const on = !document.body.classList.contains('agenda-on');
  toggleAgenda(on);
  write('agenda', on);
};
toggleAgenda(read('agenda', false));
function toggleSlots(ids) {
  commit();
  const set = new Set(state.blocked),
    remove = ids.every((x) => set.has(x));
  ids.forEach((x) => (remove ? set.delete(x) : set.add(x)));
  state.blocked = [...set];
  compute();
}
$('agenda').onclick = $('calendar').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || pending) return;
  const { slot, day, hour, open } = b.dataset;
  if (slot != null) toggleSlots([+slot]);
  if (day != null) toggleSlots(Array.from({ length: 14 }, (_, i) => key(+day, i)));
  if (hour != null) toggleSlots(Array.from({ length: 5 }, (_, i) => key(i, +hour)));
  if (open != null) sections(+open, +b.dataset.time);
};
$('courses').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || pending) return;
  if (b.dataset.open != null) {
    sections(+b.dataset.open);
    if (e.target.closest('.gpa')) $('body').querySelector('.history').open = true;
    return;
  }
  const j = +b.dataset.remove,
    c = state.codes[j];
  commit(c + ' çıkarıldı.');
  state.codes.splice(j, 1);
  delete state.locks[c];
  delete state.teachers[c];
  compute();
};
$('clear').onclick = () => {
  commit('Dersler ve engeller temizlendi.');
  state = { ...blank(), prefs: state.prefs };
  compute();
};
$('unblock').onclick = () => {
  commit('Saat engelleri kaldırıldı.');
  state.blocked = [];
  compute();
};
$('notice').onclick = (e) => {
  const k = e.target.dataset.relax;
  if (!k) return;
  commit('Kısıt kaldırıldı.');
  if (k === 'free') state.prefs.free = false;
  else if (k === 'locks') {
    state.locks = {};
    state.teachers = {};
  } else state.blocked = [];
  compute();
};

function sections(i, slot) {
  const c = courses[i];
  const pickedNames = selections(state.teachers[c.code]);
  const pickedNos = selections(state.locks[c.code]);
  const teachers = [...new Set(c.sections.filter((s) => s.meetings.length).map((s) => s.teacher))];
  const teacherRows = teachers.map((name, index) => `
    <label class="filter-row">
      <input type="checkbox" data-teacher-id="${index}" ${pickedNames.includes(name) ? 'checked' : ''}>
      <span>${esc(name)}</span>
      ${gradeLabel(c.code, name)}
    </label>`).join('');
  const sectionRows = c.sections.map((s) => {
    const times = periods(s.meetings).map((m) =>
      `<small${isLab(m.kind) ? ' class="lab"' : ''}>${days[m.day]} ${slotName(m)}${m.room ? ' · ' + esc(m.room) : ''} · ${kindName(m.kind)}${m.spares.length ? ' · Spare hour' : ''}</small>`
    ).join('');
    return `<label class="filter-row section-row" data-owner="${teachers.indexOf(s.teacher)}">
      <input type="checkbox" data-section-no="${s.no}" ${pickedNos.includes(s.no) ? 'checked' : ''} ${times ? '' : 'disabled'}>
      <span><b>Şube ${number(s.no)} · ${esc(s.teacher)}</b>
        ${current()?.choice[i] === s.no ? '<em>Programda</em>' : ''}
        ${times || '<small>Saatler açıklanmadı</small>'}
      </span>
    </label>`;
  }).join('');
  modal(
    c.code,
    `<p>${esc(c.title)} · ${c.credit} kredi</p>
    ${slot != null ? `<div class="block-group"><button class="btn" id="block-time">${icon('clock', 16)}${days[Math.floor(slot / 14)]} ${clock(slot % 14)} saatini kapat</button></div>` : ''}
    <details class="history"><summary>Hocalara göre not ortalamaları</summary>
      <p class="fine">Bu derste, seçili dönemden önceki beş yılın şube notları öğrenci sayılarına göre ağırlıklandırılır. Ortalamalar 4 üzerindendir. Hoca adına dokunarak dönemleri görebilirsin.</p>
      <div id="grade-table" data-code="${esc(c.code)}"></div>
      <a class="external" href="https://stars.bilkent.edu.tr/homepage/ajax/courses.oldOfferings.php?COURSE=${encodeURIComponent(c.code)}" target="_blank" rel="noopener">STARS şube geçmişi ↗</a>
    </details>
    <form id="filters">
      <p>Bir veya birkaç hoca ve şube seçebilirsin. Boş bıraktığın grupta tüm seçenekler değerlendirilir.</p>
      <fieldset><legend>Hocalar</legend>${teacherRows}</fieldset>
      <fieldset><legend>Şubeler</legend>${sectionRows}</fieldset>
      <p class="fine">Kontenjan ve kayıt koşullarını <a class="external" target="_blank" rel="noopener" href="https://stars.bilkent.edu.tr/homepage/offerings.php?COURSE_CODE=${encodeURIComponent(c.code.split(' ')[0])}&SEMESTER=${term}">STARS’ta kontrol et ↗</a></p>
      <div class="filter-actions">
        <button type="button" class="sub" id="clear-filters">Sıfırla</button>
        <output id="filter-count" aria-live="polite"></output>
        <button type="submit" class="btn black" id="apply-filters">Uygula</button>
      </div>
    </form>`,
  );
  grades(c.code);
  if ($('block-time')) $('block-time').onclick = () => {
    close();
    toggleSlots([slot]);
  };
  const form = $('filters');
  const names = [...form.querySelectorAll('[data-teacher-id]')];
  const numbers = [...form.querySelectorAll('[data-section-no]')];
  const selectedNames = () => names.filter((input) => input.checked).map((input) => teachers[+input.dataset.teacherId]);
  const selectedNos = () => numbers.filter((input) => input.checked && !input.disabled).map((input) => +input.dataset.sectionNo);
  function update() {
    const chosen = selectedNames();
    let count = 0;
    for (const input of numbers) {
      const row = input.closest('label');
      row.hidden = chosen.length > 0 && !chosen.includes(teachers[+row.dataset.owner]);
      if (row.hidden) input.checked = false;
      else if (!input.disabled) count++;
    }
    const nos = selectedNos();
    $('filter-count').textContent = (nos.length || count) + ' / ' + numbers.length + ' şube';
    $('clear-filters').disabled = !nos.length && !chosen.length;
  }
  form.onchange = update;
  $('clear-filters').onclick = () => {
    for (const input of [...names, ...numbers]) input.checked = false;
    update();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    commit('Ders filtreleri güncellendi.');
    const chosen = selectedNames(), nos = selectedNos();
    if (chosen.length) state.teachers[c.code] = chosen;
    else delete state.teachers[c.code];
    if (nos.length) state.locks[c.code] = nos;
    else delete state.locks[c.code];
    close();
    compute();
  };
  update();
}
function expand(on) {
  document.body.classList.toggle('wide', on);
  $('expand').setAttribute('aria-pressed', on);
  $('expand').title = $('expand').ariaLabel = on ? 'Ders panelini aç' : 'Çizelgeyi genişlet';
}
$('expand').onclick = () => expand(!document.body.classList.contains('wide'));
const preference = (id, sym, name) =>
  `<button role="switch" data-pref="${id}">${icon(sym)}${name}<span></span></button>`;
$('prefs').innerHTML =
  preference('early', 'sun', '08.30 derslerini azalt') +
  preference('free', 'coffee', 'En az bir gün boş bırak') +
  preference('gaps', 'gap', 'Ders aralarını kısalt');
$('extra').innerHTML =
  preference('late', 'moon', '16.30 ve sonrasını azalt') +
  preference('spares', 'clock', 'Spare hour (S) dahil et') +
  '<p class="fine">Boş gün koşulu hafta içi için zorunludur. Sıralamada önce erken dersler, sonra geç dersler ve aralar dikkate alınır. Gün veya saat başlığına tıklayarak da engel ekleyebilirsin.</p>';
document.querySelectorAll('[data-pref]').forEach(
  (b) =>
    (b.onclick = () => {
      commit();
      const pref = b.dataset.pref;
      state.prefs[pref] = !state.prefs[pref];
      compute();
    }),
);
$('more').onclick = () => {
  $('extra').hidden = !$('extra').hidden;
  $('more').setAttribute('aria-expanded', !$('extra').hidden);
};
$('reset').onclick = () => {
  commit('Tercihler sıfırlandı.');
  state.prefs = blank().prefs;
  compute();
};
$('previous').onclick = () => navigate(idx - 1);
$('next').onclick = () => navigate(idx + 1);
$('page').onclick = () => {
  modal(
    'Program seç',
    results.plans
      .map(
        (p, i) =>
          `<button class="option" data-page="${i}" aria-pressed="${idx === i}"><strong>${number(i + 1)}</strong><span>${p.days} gün · ${p.early} erken ders · ${p.gaps} saat ara<small>Şubeler: ${p.choice.map(number).join(' / ')}</small></span>${idx === i ? icon('check') : ''}</button>`,
      )
      .join(''),
  );
  document.querySelectorAll('[data-page]').forEach(
    (b) =>
      (b.onclick = () => {
        navigate(+b.dataset.page);
        close();
      }),
  );
  document.querySelector('[data-page][aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
};
$('save').onclick = () => {
  const i = saved.findIndex((s) => equal(s, state));
  if (i >= 0) saved.splice(i, 1);
  else saved.unshift(snapshot());
  write('saved', saved);
  draw();
  say(i >= 0 ? 'Kayıttan çıkarıldı.' : 'Program bu tarayıcıya kaydedildi.');
};
$('saved').onclick = () => {
  modal(
    'Kaydedilenler',
    saved.length
      ? saved
          .map(
            (s, i) =>
              `<div class="saved-row"><button class="option" data-load="${i}"><span><strong>${termName(s.term)} · ${s.codes.length} ders</strong><small>${s.codes.map((c, j) => esc(c) + '-' + number(s.choice[j])).join(' · ')}</small></span></button><button aria-label="Kaydı sil" data-delete="${i}">${icon('x')}</button></div>`,
          )
          .join('')
      : '<p>Henüz kayıt yok. Programın yanındaki yer imi simgesine dokunarak bu tarayıcıda saklayabilirsin.</p>',
  );
  document.querySelectorAll('[data-load]').forEach(
    (b) =>
      (b.onclick = () => {
        const s = structuredClone(saved[+b.dataset.load]);
        load(s.term, s);
      }),
  );
  document.querySelectorAll('[data-delete]').forEach(
    (b) =>
      (b.onclick = () => {
        saved.splice(+b.dataset.delete, 1);
        write('saved', saved);
        draw();
        $('saved').click();
      }),
  );
};
$('share').onclick = async () => {
  const url = new URL(location.href);
  url.hash = new URLSearchParams({
    t: term,
    s: state.codes.map((c, i) => c + '-' + current().choice[i]).join(','),
    sp: state.prefs.spares ? '1' : '0',
  }).toString();
  try {
    await navigator.clipboard.writeText(url.href);
    say('Program bağlantısı kopyalandı.');
  } catch {
    modal(
      'Programı paylaş',
      '<p>Bu bağlantı seçili şubeleri açar.</p><input readonly id="url" value="' + esc(url.href) + '">',
    );
    $('url').select();
  }
};
$('export').onclick = () => {
  modal(
    'Dışa aktar',
    `<button class="option" id="ical">${icon('calendar')}Takvime ekle (.ics)</button>
    <button class="option" id="print">${icon('print')}Yazdır veya PDF kaydet</button>
    <p class="fine">Takvim, Bilkent’in ${termName(term)} ders tarihlerini ve tatillerini kullanır. Telafi dersleri ve sınavlar dahil değildir.</p>`,
  );
  const button = $('ical');
  button.onclick = async () => {
    button.disabled = true;
    button.textContent = 'Akademik takvim alınıyor…';
    const range = await api('api/calendar?term=' + term, 6000).catch(() => terms[term]);
    if (!$('dialog').open || button !== $('ical')) return;
    if (!range) {
      button.textContent = 'Akademik takvim alınamadı. Tekrar dene';
      button.disabled = false;
      return;
    }
    downloadCalendar(items(), term, range);
    close();
  };
  $('print').onclick = () => {
    close();
    window.print();
  };
};
$('source').onclick = () => {
  modal(
    'Ders verileri',
    `<p>${termName(term)} · ${catalog.length} ders</p>
    <p>STARS’ta yayımlanmışsa bir sonraki dönem açılır. 26-27 Güz ve Bahar dönemlerinde örnek programlar var. Temizle ile kendi listeni oluşturabilirsin. Bu araç kayıt yapmaz veya kontenjanı kontrol etmez.</p>
    <p class="fine">Son kontrol · ${new Date(stamp).toLocaleString('tr-TR')}</p>
    ${courses.map((c) => `<div class="sync-info">${esc(c.code)}<span>${new Date(c.updated).toLocaleString('tr-TR')}</span></div>`).join('')}
    <button id="sync" class="btn black">${icon('refresh')}STARS’tan güncelle</button>
    <p class="fine">Erişim sorunu olursa mevcut veriler korunur.</p>`,
  );
  $('sync').onclick = () => load(term, snapshot(), true);
};
document.addEventListener('keydown', (e) => {
  if (
    pending ||
    $('dialog').open ||
    ['INPUT', 'SELECT'].includes(e.target.tagName) ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  if (e.key === 'ArrowLeft') navigate(idx - 1);
  if (e.key === 'ArrowRight') navigate(idx + 1);
  if (e.key === 'Escape') {
    side(false);
    expand(false);
  }
  if (e.key === '/') {
    e.preventDefault();
    if (innerWidth < 901) side(true);
    $('query').focus();
  }
});
matchMedia('(max-width: 900px)').addEventListener('change', () => side(false));
let activeTerm,
  knownTerms = [],
  bundledTerms = ['20261', '20262'];
function showTerms(selected) {
  const terms = [
    ...new Set([...knownTerms, selected, ...read('visited', []), ...saved.map((s) => s.term)]),
  ]
    .filter(termName)
    .sort()
    .reverse();
  $('term').replaceChildren(...terms.map((t) => new Option(termName(t), t)));
  $('term').value = selected;
}
async function discover() {
  const stored = read('discovery', null);
  const remote = await api('api/terms', 3500).catch(() => null);
  const info =
    remote && !remote.offline
      ? remote
      : stored
        ? { ...stored, offline: true }
        : remote || { current: '20261', terms: ['20262', '20261'], offline: true };
  if (remote && !remote.offline) write('discovery', remote);
  knownTerms = info.terms;
  activeTerm = info.current;
  bundledTerms = info.bundled || bundledTerms;
  return info;
}
async function start() {
  busy(true);
  const info = await discover();
  const upcoming = defaultTerm(info);
  term = nextTerm(term, read('defaultTerm', read('active', '20261')), upcoming);
  write('defaultTerm', upcoming);
  showTerms(term);
  busy(false);
}
let checkedAt = Date.now(),
  checking = false;
const idle = () =>
  !pending &&
  !$('dialog').open &&
  !$('query').matches(':focus') &&
  !document.hidden &&
  !document.body.classList.contains('show-side');
async function autoSync() {
  if (checking || !idle() || Date.now() - checkedAt < 3600000) return;
  checking = true;
  try {
    const info = await discover();
    if (!idle()) return;
    const upcoming = defaultTerm(info);
    const next = info.offline ? term : nextTerm(term, read('defaultTerm', null), upcoming);
    showTerms(term);
    if (next !== term) {
      await load(next);
      if (term !== next) return;
      say(termName(term) + ' açıldı. Önceki programın korunuyor.');
    } else {
      // Update in the background. Never replace edits made during the request.
      const before = JSON.stringify(snapshot());
      const updatingTerm = term;
      const index = await api('api/stars?term=' + updatingTerm);
      const fresh = {};
      for (const code of state.codes) {
        if (!index.courses.some((c) => c.code === code)) return;
        if (term !== updatingTerm || !idle()) return;
        fresh[code] = await detail(code, true, updatingTerm);
      }
      if (!idle() || before !== JSON.stringify(snapshot()) || Object.values(fresh).some((c) => c.failed))
        return;
      catalog = index.courses;
      stamp = index.updated;
      write('catalog:' + term, index);
      data = fresh;
      compute(true);
    }
    if (!info.offline) write('defaultTerm', upcoming);
    checkedAt = Date.now();
  } catch {
    /* Retain the last working plan and retry when visible. */
  } finally {
    checking = false;
  }
}
setInterval(autoSync, 300000);
document.addEventListener('visibilitychange', autoSync);
window.addEventListener('focus', autoSync);
await start();
const params = new URLSearchParams(location.hash.slice(1));
const shared = (params.get('s') || '').split(',');
if (
  termName(params.get('t')) &&
  shared.length <= 12 &&
  shared.every((s) => /^[A-Z0-9]{2,8} \d{3}[A-Z]?-\d{1,4}$/.test(s))
) {
  const sharedState = blank();
  sharedState.prefs.spares = params.get('sp') !== '0';
  shared.forEach((s) => {
    const [code, no] = s.split('-');
    sharedState.locks[code] = +no;
  });
  sharedState.codes = Object.keys(sharedState.locks);
  history.replaceState(null, '', location.pathname);
  modal(
    'Paylaşılan program',
    `<p>${termName(params.get('t'))} · ${esc(shared.join(' · '))}</p><p>Açarsan bu dönemdeki çalışma listen değişir. Kaydedilenler korunur.</p><button id="accept" class="btn black">Programı aç</button>`,
  );
  let accepted = false;
  $('accept').onclick = () => {
    accepted = true;
    close();
    load(params.get('t'), sharedState);
  };
  $('dialog').addEventListener(
    'close',
    () => {
      if (!accepted) load(term);
    },
    { once: true },
  );
} else load(term);
