import { getCatalog, getCourse } from './stars.mjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const [term, ...selected] = process.argv.slice(2);
if (!/^20\d\d[123]$/.test(term)) throw Error('Specify a STARS term, e.g. 20261');
const file = new URL('./web/data/' + term + '.json', import.meta.url);
const old = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
const data = {
  term,
  updated: new Date().toISOString(),
  courses: await getCatalog(term),
  detail: old.detail || {},
};
console.log(term, data.courses.length, 'courses');
writeFileSync(file, JSON.stringify(data));
for (const c of selected) {
  const code = data.courses.find((r) => r.code.replace(' ', '') === c)?.code;
  if (!code) {
    console.log('Not offered', c);
    continue;
  }
  try {
    const info = await getCourse(term, code);
    console.log(
      code,
      info.sections.length,
      info.failed,
      info.sections.map((s) => s.meetings.length).join(','),
    );
    if (!info.failed || !data.detail[code]) data.detail[code] = info;
    writeFileSync(file, JSON.stringify(data));
  } catch (e) {
    console.error(code, e.message);
  }
}
