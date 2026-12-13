import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { solve, key, periods } from '../web/solver.mjs';
import { calendar } from '../web/export.mjs';
import { catalog, sections, schedule } from '../stars.mjs';

const data = JSON.parse(readFileSync(new URL('../web/data/20261.json', import.meta.url)));
const examples = ['EEE 342', 'EEE 351', 'MATH 255', 'ECON 107', 'ENG 401'].map((code) => ({
  code,
  ...data.detail[code],
}));
const at = (day, slot, kind = 'DY') => ({ day, slot, kind, room: 'EE-01' });
const section = (no, ...meetings) => ({ no, meetings, teacher: 'T' + no });
const one = {
  code: 'A',
  sections: [section(1, at(0, 0), at(0, 4)), section(2, at(0, 1), at(0, 2)), section(3, at(0, 8))],
};
test('real five-course sample has no collisions and respects Monday–Friday free days', () => {
  const any = solve(examples, { prefs: { early: true } });
  assert.equal(any.total, 498);
  assert.equal(any.plans[0].early, 0);
  const free = solve(examples, { prefs: { early: true, free: true, gaps: true } });
  assert.equal(free.total, 58);
  assert.equal(free.plans[0].early, 2);
  for (const p of free.plans) {
    const slots = examples
      .flatMap((c, i) => c.sections.find((s) => s.no === p.choice[i]).meetings)
      .map((m) => key(m.day, m.slot));
    assert.equal(new Set(slots).size, slots.length);
    assert.ok(p.free >= 1);
  }
});
test('priorities, teacher, time blocks and fixed section', () => {
  assert.equal(solve([one], { prefs: { early: true, gaps: true } }).plans[0].choice[0], 2);
  assert.equal(solve([one], { prefs: { late: true } }).plans.at(-1).choice[0], 3);
  assert.equal(solve([one], { teachers: { A: 'T2' } }).total, 1);
  assert.equal(solve([one], { locks: { A: 1 } }).plans[0].gaps, 3);
  assert.deepEqual(solve([one], { locks: { A: 1 }, blocked: [0] }).conflict, ['A']);
  assert.equal(solve([one], { blocked: [0] }).total, 2);
});
test('weekend labs, recitations, empty hours and optional spare period', () => {
  const pair = [
    { code: 'X', sections: [section(1, at(6, 13, 'LL')), section(2)] },
    { code: 'Y', sections: [section(1, at(2, 0, 'DR'), { ...at(6, 13), spare: true })] },
  ];
  assert.deepEqual(solve(pair).conflict, ['X', 'Y']);
  const result = solve(pair, { prefs: { spares: false } });
  assert.equal(result.total, 1);
  assert.equal(result.plans[0].days, 2);
  assert.equal(result.plans[0].free, 4);
});
test('budget and top-k are explicit', () => {
  const r = solve([one], { prefs: { early: true } }, { limit: 1 });
  assert.equal(r.total, 3);
  assert.equal(r.plans.length, 1);
  assert.equal(r.plans[0].early, 0);
  assert.equal(solve([one], {}, { budget: 1 }).truncated, true);
});
test('adjacent periods stay separate, sorted and independently filterable', () => {
  const ms = [at(1, 1), { ...at(1, 0), spare: true }, at(1, 2, 'LL')];
  assert.deepEqual(periods(ms).map((m) => [m.from, m.length]), [[0, 1], [1, 1], [2, 1]]);
  assert.deepEqual(periods(ms, false).map((m) => m.from), [1, 2]);
  assert.deepEqual(periods(ms)[0].spares, [0]);
});
test('multiple instructors and sections intersect without weakening conflicts', () => {
  const choices = (filters) => solve([one], filters).plans.map((p) => p.choice[0]);
  assert.deepEqual(choices({teachers:{A:['T1','T2']}}), [1,2]);
  assert.deepEqual(choices({locks:{A:[2,3]}}), [2,3]);
  assert.deepEqual(choices({teachers:{A:['T1','T2']}, locks:{A:[2,3]}}), [2]);
  assert.deepEqual(choices({teachers:{A:['T1']}, locks:{A:[2,3]}}), []);
  assert.deepEqual(choices({locks:{A:[1,2]}, blocked:[0]}), [2]);
  assert.deepEqual(choices({teachers:{A:[]}, locks:{A:[]}}), [1,2,3]);
});
test('STARS tables preserve actual section numbers, days, credit and tags', () => {
  assert.deepEqual(
    catalog(
      '<tr><td>CS 101</td><td>A &amp; B</td>' + '<td>0</td>'.repeat(5) + '<td>4</td><td>6</td></tr>',
    ),
    [{ code: 'CS 101', title: 'A & B', credit: 4 }],
  );
  assert.equal(sections('<tr><td>CS 101-007</td><td><div>Ömer</div></td></tr>', 'CS 101')[0].no, 7);
  assert.deepEqual(
    schedule(
      '<tr><td><b>08:30 09:20</b></td><td></td><td class="cl_lab_LL">EE-01<br>(S)</td>' +
        '<td></td>'.repeat(5) +
        '</tr>',
    ),
    [{ ...at(1, 0, 'LL'), spare: true }],
  );
  assert.throws(() => schedule('no table'));
});
test('iCal excludes holidays, uses Turkish local time, and folds long UTF-8 names', () => {
  const text = calendar(
    periods([at(3, 0), at(3, 1)]).map((m) => ({ ...m, teacher: 'İ'.repeat(80), code: 'EEE 342', no: 2 })),
    '20261',
  );
  assert.match(text, /DTSTART:20260917T053000Z/);
  assert.match(text, /DTEND:20260917T062000Z/);
  assert.match(text, /DTSTART:20260917T063000Z/);
  assert.match(text, /DTEND:20260917T072000Z/);
  assert.doesNotMatch(text, /DTSTART:20261029/);
  assert.ok(text.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
});

test('calendar identifies labs and preserves the spare hour wording', () => {
  const meetings = periods([{ ...at(0, 0, 'LO'), spare: true }, at(0, 1, 'LL')]);
  const text = calendar(
    meetings.map((m) => ({ ...m, teacher: 'T', code: 'CS 101', no: 1 })),
    '20261',
    ['2026-09-21', '2026-09-21', [], []],
  );
  assert.equal(text.match(/SUMMARY:CS 101-1 Lab/g).length, 2);
  assert.equal(text.match(/Spare hour: 08:30/g).length, 1);
});
