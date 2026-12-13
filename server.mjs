import { createServer } from 'node:http';
import { readFileSync, readdirSync, createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, extname } from 'node:path';
import { getCourse, getCatalog, getTerms, getGrades, getCalendar } from './stars.mjs';

import { terms } from './web/export.mjs';
const root = fileURLToPath(new URL('./web/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
};
const memory = new Map(),
  pending = new Map();
const termData = new Map();
for (const file of readdirSync(join(root, 'data'))) {
  if (/^20\d\d[123]\.json$/.test(file))
    termData.set(file.slice(0, 5), JSON.parse(readFileSync(join(root, 'data', file))));
}
const grades = JSON.parse(readFileSync(join(root, 'data', 'grades.json')));
const fallback = { current: '20261', terms: [...termData.keys()].reverse(), offline: true };
async function discovery() {
  return cached('terms', getTerms).catch(() => ({
    ...(memory.get('terms')?.data || fallback),
    offline: true,
  }));
}
async function validTerm(term) {
  if (!/^20\d\d[123]$/.test(term)) return false;
  return termData.has(term) || (await discovery()).terms.includes(term);
}
async function cached(name, read, refresh, ttl = 3600000) {
  if (pending.has(name)) return pending.get(name);
  const entry = memory.get(name);
  if (entry && Date.now() - entry.time < (refresh ? 60000 : ttl)) return entry.data;
  if (pending.size >= 10) throw Error('Busy');
  const result = read()
    .then((data) => {
      if (memory.size > 1500) memory.delete(memory.keys().next().value);
      memory.set(name, { time: Date.now(), data });
      return data;
    })
    .finally(() => pending.delete(name));
  pending.set(name, result);
  return result;
}
function reply(res, data, status = 200) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}
async function getIndex(term, refresh = false) {
  return cached(
    term,
    async () => ({ courses: await getCatalog(term), updated: new Date().toISOString() }),
    refresh,
  ).catch(() => memory.get(term)?.data || termData.get(term));
}
async function api(res, params) {
  const term = params.get('term'),
    code = params.get('code'),
    refresh = params.has('refresh');
  if (!(await validTerm(term))) return reply(res, {}, 400);
  const bundled = termData.get(term);
  const index = await getIndex(term, refresh);
  if (!index) return reply(res, {}, 503);
  if (!code) return reply(res, { courses: index.courses, updated: index.updated });
  if (!index.courses.some((c) => c.code === code)) return reply(res, {}, 404);
  const key = term + ':' + code;
  const sectionData = await cached(key, () => getCourse(term, code), refresh).catch(
    () => memory.get(key)?.data || bundled?.detail[code],
  );
  if (!sectionData) return reply(res, {}, 503);
  return reply(res, sectionData);
}
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/terms') {
      const { current, terms, offline } = await discovery();
      return reply(res, {
        current,
        bundled: [...termData.keys()],
        terms: terms.slice(0, Math.max(5, terms.indexOf(current) + 1)),
        offline,
      });
    }
    if (url.pathname === '/api/grades') {
      const code = url.searchParams.get('code');
      const term = url.searchParams.get('term') || fallback.current;
      if (!/^[A-Z0-9]{2,8} \d{3}[A-Z]?$/.test(code) || !(await validTerm(term)))
        return reply(res, {}, 400);
      const index = memory.get(term)?.data || termData.get(term) || (await getIndex(term));
      if (!index?.courses.some((c) => c.code === code)) return reply(res, {}, 404);
      const key = 'grades:' + code;
      const local = term >= '20261' ? grades[code] : undefined;
      if (local && Date.now() - Date.parse(local.updated) < 86400000) return reply(res, local);
      const info = await cached(key, () => getGrades(code), false, 86400000).catch(
        () => memory.get(key)?.data || local,
      );
      return info ? reply(res, info) : reply(res, {}, 503);
    }
    if (url.pathname === '/api/calendar') {
      const term = url.searchParams.get('term');
      if (!(await validTerm(term))) return reply(res, {}, 400);
      const range = await cached('calendar:' + term, () => getCalendar(term), false, 86400000).catch(
        () => memory.get('calendar:' + term)?.data || terms[term],
      );
      if (!range) return reply(res, {}, 503);
      return reply(res, range);
    }
    if (url.pathname === '/api/stars') return await api(res, url.searchParams);
    const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const type = types[extname(path)];
    if (!/^[a-zA-Z0-9_/-]+\.[a-z0-9]+$/.test(path) || !type) return res.writeHead(404).end();
    const file = join(root, path);
    if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res);
  } catch {
    if (!res.headersSent) reply(res, {}, 503);
    else res.destroy();
  }
});
server.listen(Number(process.env.PORT || 4173), process.env.HOST || '127.0.0.1', () => {
  console.log('Bilkent Scheduler: http://localhost:' + server.address().port);
});
