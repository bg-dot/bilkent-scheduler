// STARS public offering tables. No student account or browser automation.
const home = 'https://stars.bilkent.edu.tr/homepage/';
// Course prefixes published under the academic units (some units list multiple codes).
const codes =
  'CTIS,THM,ARCH,COMD,FA,PNT,GRA,IAED,LAUD,ADA,EMBA,MAN,MBA,ECON,HCIV,HIST,HISTR,IR,POLS,SOC,PSYC,EDU,CI,TEFL,CS,EE,EEE,IE,ME,AMER,HART,CINT,FRP,SFL,TRIN,ELIT,PHIL,EDEB,HUM,TURK,LAW,MSC,MSG,MUS,MUSS,DIR,THEA,THR,CHEM,MATH,MBG,PHYS,ELS,ENG,IELTS,PREP,TOEFL,GE,FRE,FRL,GER,ITA,JAP,LNG,RUS,SPA,TRK,MSN,NSC';
const escapeMap = { nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };
function clean(input = '') {
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(nbsp|amp|quot|apos|lt|gt|#\d+);/gi, (_, x) =>
      x.startsWith('#') ? String.fromCharCode(Number(x.slice(1))) : escapeMap[x.toLowerCase()],
    )
    .replace(/\s+/g, ' ')
    .trim();
}
const rows = (s) => [...s.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => m[1]);
const cells = (s) => [...s.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
export function catalog(html) {
  const result = [];
  for (const row of rows(html)) {
    const c = cells(row).map((m) => clean(m[2]));
    if (c.length < 9 || !/^[A-Z0-9]+ \d{3}[A-Z]?$/.test(c[0])) continue;
    result.push({ code: c[0], title: c[1], credit: parseFloat(c[7]) || 0 });
  }
  return result;
}
export function sections(html, code) {
  return rows(html).flatMap((row) => {
    const c = cells(row);
    const label = clean(c[0]?.[2]);
    if (!label.startsWith(code + '-')) return [];
    const no = Number(label.split('-').pop());
    if (!no) return [];
    const names = [...c[1][2].matchAll(/<div[^>]*>([^<]+)<\/div>/gi)]
      .map((m) => clean(m[1]))
      .filter(Boolean);
    return [{ no, label, teacher: names.join(', ') || clean(c[1][2]) || 'Henüz belli değil' }];
  });
}
export function schedule(html) {
  const meetings = [];
  let found = false;
  for (const row of rows(html)) {
    const c = cells(row);
    const match = clean(c[0]?.[2]).match(/^(\d\d?):30\s+(\d\d?):20/);
    if (!match || c.length !== 8) continue;
    found = true;
    c.slice(1).forEach(([, attr, body], day) => {
      const kind = attr.match(/cl_(?:ders|lab)_([A-Z]+)/)?.[1];
      if (!kind) return;
      const room = clean(body);
      meetings.push({
        day,
        slot: Number(match[1]) - 8,
        kind,
        room: room.replace(/\s*\(S\)/, '').trim(),
        spare: /\(S\)/.test(room),
      });
    });
  }
  if (!found) throw Error('STARS saat tablosu okunamadı.');
  return meetings;
}

// Bound traffic across all requests, including when many courses are opened.
let active = 0;
const waiting = [];
async function page(path, query = {}) {
  const url = new URL(path, home);
  url.search = new URLSearchParams(query);
  if (active >= 3) await new Promise((resolve) => waiting.push(resolve));
  else active++;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw Error('STARS ' + res.status);
    return await res.text();
  } finally {
    setTimeout(() => {
      if (waiting.length) waiting.shift()();
      else active--;
    }, 210);
  }
}
export async function getCatalog(term) {
  const data = catalog(await page('ajax/offerings.list.php', { CRSCODES: codes, SEMESTER: term }));
  if (!data.length) throw Error('Ders listesi alınamadı.');
  return data;
}
export async function getCourse(term, code) {
  const html = await page('ajax/course.sections.php', { COURSE: code, SEMESTER: term });
  const group = sections(html, code);
  if (!group.length && !html.includes("id='sections'")) throw Error('Şubeler alınamadı.');
  const result = await Promise.allSettled(
    group.map(async ({ no, teacher, label }) => {
      const html = await page('ajax/schedule.php', {
        COURSE: label,
        SEMESTER: term,
        LIMIT: 'null',
        QUOTA: 'null',
        type: 'null',
      });
      return { no, teacher, meetings: schedule(html) };
    }),
  );
  const ok = result.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (group.length && !ok.length) throw Error('Saat bilgileri okunamadı.');
  return { sections: ok, failed: group.length - ok.length, updated: new Date().toISOString() };
}

export function parseTerms(html) {
  const select = html.match(/<select\b[^>]*\bname=['"]SEMESTER['"][^>]*>([\s\S]*?)<\/select>/i)?.[1];
  if (!select) throw Error('Dönem listesi bulunamadı.');
  const options = [...select.matchAll(/<option\b[^>]*\bvalue=['"](20\d{2}[123])['"][^>]*>/gi)];
  const current = options.find(([tag]) => /\bselected\b/i.test(tag))?.[1];
  if (!current) throw Error('Aktif dönem bulunamadı.');
  const terms = [...new Set(options.map((m) => m[1]))].sort().reverse();
  return { current, terms };
}
export const getTerms = async () => parseTerms(await page('offerings.php', { COURSE_CODE: 'EEE' }));

export function parseGrades(html, code) {
  const table = html.match(/<table\b[^>]*\bid=['"]sections['"][^>]*>([\s\S]*?)<\/table>/i)?.[1];
  if (!table || !/Section GPA/i.test(table)) throw Error('Şube ortalamaları bulunamadı.');
  const records = new Map();
  for (const row of rows(table)) {
    const c = cells(row).map((m) => clean(m[2]));
    const match = c[0]?.match(/^(20\d\d)-\d{4}\s+(Fall|Spring|Summer)$/i);
    if (!match || !c[1]?.startsWith(code + '-') || !c[2]) continue;
    const term = match[1] + { fall: 1, spring: 2, summer: 3 }[match[2].toLowerCase()];
    const count = Number(c[3]),
      gpa = Number(c[4]?.replace(',', '.'));
    if (!Number.isInteger(count) || count <= 0 || !c[4] || !Number.isFinite(gpa) || gpa < 0 || gpa > 4)
      continue;
    const teachers = [...cells(row)[2][2].matchAll(/<div[^>]*>([^<]+)<\/div>/gi)]
      .map((m) => clean(m[1]))
      .filter(Boolean);
    const teacher = teachers.join(', ') || c[2];
    records.set(term + ':' + c[1], { term, teacher, count, gpa });
  }
  return [...records.values()];
}
export async function getGrades(code) {
  const html = await page('ajax/courses.oldOfferings.php', { COURSE: code });
  return { records: parseGrades(html, code), updated: new Date().toISOString() };
}

// English academic calendar, excluding preparatory program dates.
export function parseCalendar(html, term) {
  const spans = [],
    holidays = new Set(),
    half = new Set();
  let first;
  for (const row of rows(html)) {
    const description = clean(row);
    if (/preparatory/i.test(description)) continue;
    const dates = [...description.matchAll(/\b(\d{1,2} [A-Za-z]+ 20\d\d)\b/g)]
      .map((m) => Date.parse(m[1] + ' UTC'))
      .filter(Number.isFinite);
    if (!dates.length) continue;
    if (/\bClasses begin$/i.test(description)) first = dates[0];
    if (/\bLast day of classes$/i.test(description) && first && dates[0] > first) {
      spans.push([first, dates[0]]);
      first = null;
    }
    if (/holiday|no classes/i.test(description)) {
      const list = /half day|12:30/i.test(description) ? half : holidays;
      for (
        let date = dates[0];
        date <= dates.at(-1) && date <= dates[0] + 31 * 86400000;
        date += 86400000
      )
        list.add(date);
    }
  }
  if (spans.length !== 3) throw Error('Akademik takvim eksik.');
  const [start, end] = spans[Number(term[4]) - 1];
  const iso = (d) => new Date(d).toISOString().slice(0, 10);
  if (+iso(start).slice(0, 4) !== Number(term.slice(0, 4)) + (term[4] === '1' ? 0 : 1))
    throw Error('Takvim yılı uyuşmuyor.');
  const within = (set) =>
    [...set].filter((d) => d >= start && d <= end).map((d) => iso(d).replaceAll('-', ''));
  return [iso(start), iso(end), within(holidays), within(half)];
}
export async function getCalendar(term) {
  const year = Number(term.slice(0, 4));
  const res = await fetch(
    'https://w3.bilkent.edu.tr/en/academic-calendar-' + year + '-' + (year + 1) + '/',
    { signal: AbortSignal.timeout(9000) },
  );
  if (!res.ok) throw Error('Takvim alınamadı.');
  return parseCalendar(await res.text(), term);
}
