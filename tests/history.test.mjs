import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, termName, defaultTerm, nextTerm } from '../web/history.mjs';
import { parseCalendar, parseGrades, parseTerms } from '../stars.mjs';
import { calendar } from '../web/export.mjs';

test('current term follows the selected option, not the future term at the top', () => {
  const info = parseTerms(
    "<select name='SEMESTER'><option value='20281'>Fall</option><option title='E' value='20273' selected>Summer</option></select>",
  );
  assert.deepEqual(info, { current: '20273', terms: ['20281', '20273'] });
  assert.equal(termName('20273'), '27-28 Yaz');
  assert.equal(termName('20281'), '28-29 Güz');
  assert.equal(termName('20282'), '28-29 Bahar');
  assert.equal(termName('20284'), '');
  assert.equal(nextTerm('20272', '20272', info.current), '20273');
  assert.equal(nextTerm('20281', '20272', info.current), '20281');
  assert.equal(nextTerm(null, null, info.current), '20273');
  assert.throws(() => parseTerms('<html></html>'));
});
test('prefer the nearest published semester, preserve manual choices and fall back to current', () => {
  const info = {current:'20261', terms:['20271','20262','20261']};
  assert.equal(termName('20261'), '26-27 Güz');
  assert.equal(termName('20262'), '26-27 Bahar');
  assert.equal(termName('20263'), '26-27 Yaz');
  const upcoming = defaultTerm(info);
  assert.equal(upcoming, '20262');
  assert.equal(nextTerm(null, null, upcoming), '20262');
  assert.equal(nextTerm('20261', '20261', upcoming), '20262');
  assert.equal(nextTerm('20261', '20262', upcoming), '20261');
  assert.equal(defaultTerm({current:'20262', terms:['20261','20262']}), '20262');
  assert.equal(defaultTerm({current:'20263', terms:['20263','20271']}), '20271');
});
test('weighted section GPA, excluding missing grades, other instructors, old and current terms', () => {
  const row = (year, n, name, count, gpa) =>
    '<tr><td>' +
    year +
    '-' +
    (+year + 1) +
    '&nbsp;Fall</td><td>EEE 342-' +
    n +
    '</td><td><div>' +
    name +
    '</div></td><td>' +
    count +
    '</td><td>' +
    gpa +
    '</td><td>3.91</td></tr>';
  const html =
    "<table id='sections'><tr><td>Section GPA</td></tr>" +
    row(2025, 1, 'Öz Bay', 30, 2) +
    row(2025, 1, 'Öz Bay', 30, 2) +
    row(2021, 1, 'Öz Bay', 10, 3) +
    row(2020, 1, 'Öz Bay', 200, 4) +
    row(2026, 1, 'Öz Bay', 200, 1) +
    row(2025, 2, 'Öz Bay', 50, '') +
    row(2025, 3, 'Öz Bay', 0, 4) +
    row(2025, 4, 'Öz Bay', 1, 5) +
    row(2025, 5, 'Öz', 80, 4) +
    '</table>';
  const records = parseGrades(html, 'EEE 342');
  const stats = aggregate(records, 'öz bay', '20261');
  assert.equal(stats.gpa, 2.25);
  assert.equal(stats.sections, 2);
  assert.equal(stats.students, 40);
  assert.equal(stats.periods[0].term, '20251');
  assert.equal(aggregate(records, 'Unknown', '20261'), null);
  assert.equal(aggregate(records, 'Öz', '20261').gpa, 4);
  assert.throws(() => parseGrades('', 'EEE 342'));
});
test('future calendars include multi-day holidays and half days but skip prep dates', () => {
  const html = [
    '15 September 2029 Classes begin',
    '1 December 2029 Last day of classes',
    '1 February 2030 Classes begin',
    '5 March 2030 Half day holiday',
    '7 March 2030 - 9 March 2030 Feast holiday',
    '10 March 2030 No classes for English Preparatory Program',
    '25 May 2030 Last day of classes',
    '11 June 2030 Classes begin',
    '20 July 2030 Last day of classes',
  ]
    .map((s) => '<tr><td>' + s + '</td></tr>')
    .join('');
  const range = parseCalendar(html, '20292');
  assert.deepEqual(range, [
    '2030-02-01',
    '2030-05-25',
    ['20300307', '20300308', '20300309'],
    ['20300305'],
  ]);
  const ical = calendar(
    [
      {
        code: 'ABC 123',
        no: 1,
        room: 'EB',
        day: 4,
        from: 1,
        length: 1,
        kind: 'DY',
        spares: [],
        teacher: 'T',
      },
    ],
    '20292',
    range,
  );
  assert.match(ical, /DTSTART:20300201/);
  assert.doesNotMatch(ical, /DTSTART:20300308/);
  assert.throws(() => parseCalendar(html, '20302'));
});
