import {Denied} from './model.ts';
import queries from './seo-queries.json' with {type:'json'};
import {seoEngines, seoStatuses, type SeoResult} from './seo-shared.ts';

function validCount(value: unknown) {
  return value === null || typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export async function seoMonitoring(db: D1Database, body?: Record<string, unknown>) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS work_seo_checks (
    id TEXT PRIMARY KEY, query_id INTEGER NOT NULL, engine TEXT NOT NULL,
    status TEXT NOT NULL, citation TEXT NOT NULL, competitors TEXT NOT NULL,
    evidence TEXT NOT NULL, checked_at TEXT NOT NULL,
    period TEXT NOT NULL, visits INTEGER, leads INTEGER
  )`).run();

  if (body) {
    const {id, queryId, engine, status, citation, competitors, evidence, period, visits, leads} = body;
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id) ||
        !queries.some(query => query.id === queryId) ||
        typeof engine !== 'string' || !Object.hasOwn(seoEngines, engine) ||
        typeof status !== 'string' || !Object.hasOwn(seoStatuses, status) ||
        typeof citation !== 'string' || citation.length > 1000 ||
        typeof competitors !== 'string' || competitors.length > 1000 ||
        typeof evidence !== 'string' || evidence.length > 2000 || !evidence.trim() ||
        typeof period !== 'string' || period.length > 120 || !validCount(visits) || !validCount(leads) ||
        ((visits !== null || leads !== null) && !period.trim())) {
      throw new Denied(400, 'Проверьте запрос, результат и источник. Для переходов и заявок укажите период.');
    }
    if ((citation && !URL.canParse(citation)) ||
        (citation && !['http:', 'https:'].includes(new URL(citation).protocol)) ||
        (status === 'cited' && !citation)) {
      throw new Denied(400, 'Для цитирования нужна ссылка на страницу сайта.');
    }
    await db.prepare(`INSERT INTO work_seo_checks
      (id, query_id, engine, status, citation, competitors, evidence, checked_at, period, visits, leads)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`)
      .bind(id, queryId, engine, status, citation.trim(), competitors.trim(), evidence.trim(), new Date().toISOString(), period.trim(), visits, leads)
      .run();
  }

  const results = await db.prepare(`SELECT id, query_id AS queryId, engine, status, citation,
    competitors, evidence, checked_at AS checkedAt, period, visits, leads FROM work_seo_checks
    WHERE rowid IN (SELECT MAX(rowid) FROM work_seo_checks GROUP BY query_id, engine)`).all<SeoResult>();
  return {queries, results: results.results};
}
