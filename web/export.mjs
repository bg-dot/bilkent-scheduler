import { isLab } from './solver.mjs';
// https://w3.bilkent.edu.tr/en/academic-calendar-2026-2027/
// Sessions are exported individually so holidays and half days work in any calendar.
export const terms = {
  20261: ['2026-09-16', '2026-12-25', ['20261029', '20261030'], ['20261028']],
  20262: [
    '2027-02-01',
    '2027-05-21',
    [
      '20270309',
      '20270310',
      '20270311',
      '20270312',
      '20270422',
      '20270423',
      '20270501',
      '20270516',
      '20270517',
      '20270518',
      '20270519',
    ],
    ['20270308', '20270515'],
  ],
  20263: ['2027-06-10', '2027-07-29', ['20270715'], []],
};
const escape = (s) =>
  String(s)
    .replaceAll('\\', '\\\\')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;')
    .replace(/\r?\n/g, '\\n');
const pad = (n) => String(n).padStart(2, '0');
function fold(s) {
  const encoder = new TextEncoder();
  let length = 0,
    out = '';
  for (const ch of s) {
    const n = encoder.encode(ch).length;
    if (length + n > 75) {
      out += '\r\n ';
      length = 1;
    }
    out += ch;
    length += n;
  }
  return out;
}
export function calendar(items, term, range = terms[term]) {
  const [first, last, off, half] = range;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BG.DOT//Bilkent Scheduler//TR',
    'CALSCALE:GREGORIAN',
  ];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  for (let d = new Date(first); d <= new Date(last); d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10).replaceAll('-', '');
    if (off.includes(date)) continue;
    for (const m of items) {
      if ((d.getUTCDay() + 6) % 7 !== m.day) continue;
      const stop = Math.min(m.from + m.length, half.includes(date) ? 4 : 14);
      if (stop <= m.from) continue;
      // Ankara is UTC+3 throughout the academic year.
      const start = date + 'T' + pad(5 + m.from) + '3000Z';
      const end = date + 'T' + pad(5 + stop) + '2000Z';
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + term + '-' + m.code.replace(' ', '') + '-' + m.no + '-' + start + '@bilkent-scheduler',
        'DTSTAMP:' + stamp,
        'DTSTART:' + start,
        'DTEND:' + end,
        'SUMMARY:' + escape(m.code + '-' + m.no + (isLab(m.kind) ? ' Lab' : '')),
        'LOCATION:' + escape(m.room),
        'DESCRIPTION:' +
          escape(
            m.teacher +
              (m.spares.length ? ' · Spare hour: ' + m.spares.map((s) => pad(8 + s) + ':30').join(', ') : ''),
          ),
        'END:VEVENT',
      );
    }
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
export function downloadCalendar(items, term, range) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([calendar(items, term, range)], { type: 'text/calendar;charset=utf-8' }),
  );
  a.download = 'bilkent-' + term + '.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
