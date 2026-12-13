// One bit per STARS period. Seven masks allow labs and weekend classes too.
export const key = (day, slot) => day * 14 + slot;
export const clock = (slot) => String(slot + 8).padStart(2, '0') + ':30';
export const end = (slot) => String(slot + 9).padStart(2, '0') + ':20';
export const days = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const isLab = (kind) => kind.startsWith('L');
export const kindName = (k) =>
  ({ LO: 'Çevrim içi lab', DD: 'Çevrim içi', DR: 'Uygulama' })[k] || (isLab(k) ? 'Lab' : 'Ders');

// One STARS period per tile, list entry and calendar event.
export function periods(meetings, spares = true) {
  return meetings
    .filter((m) => spares || !m.spare)
    .sort((a, b) => key(a.day, a.slot) - key(b.day, b.slot))
    .map((m) => ({
      day: m.day,
      from: m.slot,
      length: 1,
      room: m.room,
      kind: m.kind,
      spares: m.spare ? [m.slot] : [],
    }));
}

// Older saves and shared links use scalar values for single selections.
export const selections = (value) => Array.isArray(value) ? value : value == null ? [] : [value];

function stats(masks) {
  let early = 0,
    days = 0,
    free = 5,
    gaps = 0,
    late = 0,
    hours = 0;
  for (let day = 0; day < 7; day++) {
    const mask = masks[day];
    if (!mask) continue;
    days++;
    if (day < 5) free--;
    if (mask & 1) early++;
    if (mask >> 8) late++;
    let n = 0;
    for (let m = mask; m; m &= m - 1) n++;
    hours += n;
    gaps += Math.clz32(mask & -mask) - Math.clz32(mask) + 1 - n;
  }
  return { early, days, free, gaps, late, hours };
}
export function solve(
  courses,
  { blocked = [], locks = {}, teachers = {}, prefs = {} } = {},
  { limit = 500, budget = 1800000 } = {},
) {
  const busy = new Int32Array(7),
    occupied = new Int32Array(7);
  for (const id of blocked) busy[Math.floor(id / 14)] |= 1 << (id % 14);
  const sets = courses
    .map(({ code, sections }, index) => {
      const choices = [];
      const numbers = selections(locks[code]);
      const names = selections(teachers[code]);
      for (const s of sections) {
        if (numbers.length && !numbers.includes(s.no)) continue;
        if (names.length && !names.includes(s.teacher)) continue;
        const masks = new Int32Array(7);
        for (const m of s.meetings) if (!m.spare || prefs.spares !== false) masks[m.day] |= 1 << m.slot;
        if (!masks.some(Boolean) || masks.some((v, i) => v & busy[i])) continue;
        choices.push({ masks, no: s.no });
      }
      return { index, code, choices };
    })
    .sort((a, b) => a.choices.length - b.choices.length);
  let total = 0,
    visited = 0,
    truncated = false,
    withoutFree = 0;
  const plans = [],
    choice = new Array(sets.length);
  function walk(depth) {
    if (++visited > budget) {
      truncated = true;
      return;
    }
    if (depth === sets.length) {
      const info = stats(occupied);
      if (prefs.free && !info.free) {
        withoutFree++;
        return;
      }
      // Lexicographic priorities: mornings, late finishes, idle periods.
      const score =
        (prefs.early ? info.early * 10000 : 0) +
        (prefs.late ? info.late * 100 : 0) +
        (prefs.gaps ? info.gaps : 0);
      total++;
      if (plans.length === limit && score >= plans.at(-1).score) return;
      let l = 0,
        r = plans.length;
      while (l < r) {
        const m = (l + r) >> 1;
        if (plans[m].score <= score) l = m + 1;
        else r = m;
      }
      plans.splice(l, 0, { choice: choice.slice(), score, ...info });
      if (plans.length > limit) plans.pop();
      return;
    }
    const set = sets[depth];
    for (const opt of set.choices) {
      if (opt.masks.some((m, i) => m & occupied[i])) continue;
      choice[set.index] = opt.no;
      for (let i = 0; i < 7; i++) occupied[i] |= opt.masks[i];
      walk(depth + 1);
      for (let i = 0; i < 7; i++) occupied[i] ^= opt.masks[i];
      if (truncated) return;
    }
  }
  if (sets.length) walk(0);
  let conflict = [];
  if (!total && !truncated && !withoutFree) {
    const empty = sets.find((s) => !s.choices.length);
    if (empty) conflict = [empty.code];
    else
      for (const a of sets) {
        const b = sets.find(
          (b) =>
            a !== b &&
            !a.choices.some((x) => b.choices.some((y) => !x.masks.some((m, i) => m & y.masks[i]))),
        );
        if (b) {
          conflict = [a.code, b.code];
          break;
        }
      }
  }
  return { plans, total, truncated, conflict, withoutFree };
}
