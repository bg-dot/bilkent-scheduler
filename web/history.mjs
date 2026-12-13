export function termName(term) {
  if (!/^20\d\d[123]$/.test(term)) return '';
  const season = Number(term[4]);
  const start = term.slice(2, 4);
  const end = String(Number(term.slice(0, 4)) + 1).slice(-2);
  return start + '-' + end + ' ' + ['', 'Güz', 'Bahar', 'Yaz'][season];
}

export function defaultTerm({ current, terms }) {
  return terms.filter((t) => termName(t) && t > current).sort()[0] || current;
}

export function nextTerm(selected, previousDefault, upcoming) {
  return !termName(selected) || selected === previousDefault ? upcoming : selected;
}

// Match the same instructor (or teaching team) on this course, without fuzzy name matching.
const normalize = (s) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
export function aggregate(records, teacher, term) {
  if (!teacher || teacher === 'Henüz belli değil') return null;
  let total = 0,
    students = 0,
    sections = 0;
  const periods = new Map();
  const name = normalize(teacher);
  for (const row of records) {
    if (row.term >= term || row.term < Number(term) - 50 || normalize(row.teacher) !== name) continue;
    const part = periods.get(row.term) || { term: row.term, sections: 0, students: 0, total: 0 };
    part.total += row.gpa * row.count;
    part.sections++;
    part.students += row.count;
    periods.set(row.term, part);
    total += row.gpa * row.count;
    students += row.count;
    sections++;
  }
  if (!students) return null;
  return {
    gpa: total / students,
    students,
    sections,
    periods: [...periods.values()].sort((a, b) => b.term - a.term),
  };
}
