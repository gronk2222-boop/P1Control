'use client';

import {useEffect, useRef, useState, type FormEvent} from 'react';
import {clientId} from '../lib/client-id';
import {seoEngines, seoStatuses, type SeoData, type SeoEngine, type SeoQuery, type SeoStatus} from '../lib/seo-shared';
import WorkProfileDialog from './work-profile-dialog';

type Request = <T>(path: string, body?: unknown) => Promise<T>;
const engines = Object.keys(seoEngines) as SeoEngine[];
const statuses = Object.keys(seoStatuses) as SeoStatus[];
const pending = 'Ожидает проверки';

export default function WorkSeo({request, readOnly}: {request: Request; readOnly: boolean}) {
  const initialRequest = useRef(request);
  const [data, setData] = useState<SeoData>();
  const [query, setQuery] = useState<SeoQuery>();
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState('');
  const [engine, setEngine] = useState<SeoEngine>(engines[0]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState('');
  const [status, setStatus] = useState<SeoStatus>('mentioned');
  const results = data?.results ?? [];
  const directions = [...new Set(data?.queries.map(item => item.direction))];
  const filtered = data?.queries.filter(item =>
    (!direction || item.direction === direction) &&
    item.query.toLowerCase().includes(search.trim().toLowerCase()),
  ) ?? [];

  useEffect(() => {
    let active = true;
    initialRequest.current<SeoData>('seo-monitoring').then(
      next => { if (active) setData(next); },
      reason => { if (active) setError(reason.message); },
    );
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query || busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const next = await request<SeoData>('seo-monitoring', {
        id: requestId, queryId: query.id, engine, status,
        citation: String(fields.get('citation') ?? ''),
        competitors: String(fields.get('competitors') ?? ''),
        evidence: String(fields.get('evidence') ?? ''),
        period: String(fields.get('period') ?? ''),
        visits: fields.get('visits') ? Number(fields.get('visits')) : null,
        leads: fields.get('leads') ? Number(fields.get('leads')) : null,
      });
      setData(next);
      setQuery(undefined);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const selectedResult = results.find(result => result.queryId === query?.id && result.engine === engine);
  return <section className="p1-panel">
    <h2>SEO / AI-продвижение</h2>
    {data && <p>{data.queries.length} запросов · {engines.length} нейросетей · {results.filter(result => result.status !== 'unavailable').length} из {data.queries.length * engines.length} проверено</p>}
    {error && !query && <p role="alert" className="p1-error">{error}</p>}
    {!data && !error && <p role="status">Загружаем запросы…</p>}
    {data && <>
      <div className="p1-form">
        <label>Поиск по запросам<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label>Направление<select value={direction} onChange={event => setDirection(event.target.value)}>
          <option value="">Все направления</option>
          {directions.map(item => <option key={item}>{item}</option>)}
        </select></label>
      </div>
      <p>Найдено запросов: {filtered.length}</p>
      <div style={{overflowX: 'auto'}} tabIndex={0} role="region" aria-label="Результаты проверки запросов">
        <table style={{width: '100%', minWidth: '850px', borderSpacing: '0.6rem', textAlign: 'left'}}>
          <thead><tr><th scope="col">Запрос</th>{engines.map(item => <th scope="col" key={item}>{seoEngines[item]}</th>)}</tr></thead>
          <tbody>{filtered.map(item => <tr key={item.id}>
            <th scope="row"><button type="button" onClick={() => {
              setQuery(item);
              setEngine(engines[0]);
              setStatus('mentioned');
              setRequestId(clientId());
              setError('');
            }}>{item.query}</button></th>
            {engines.map(itemEngine => {
              const result = results.find(row => row.queryId === item.id && row.engine === itemEngine);
              return <td key={itemEngine}>{result ? seoStatuses[result.status] : pending}</td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
    </>}
    {query && <WorkProfileDialog title={query.query} busy={busy} error={error} onClose={() => {setError('');setQuery(undefined);}}>
      <p>{query.direction} · {query.audience}</p>
      <p>{query.url ? <a href={query.url} target="_blank" rel="noreferrer">Целевая страница</a> : 'Нужна посадочная страница'}</p>
      <div className="p1-form"><label>Нейросеть<select value={engine} disabled={busy} onChange={event => {
        setEngine(event.target.value as SeoEngine);
        setStatus('mentioned');
        setRequestId(clientId());
        setError('');
      }}>{engines.map(item => <option key={item} value={item}>{seoEngines[item]}</option>)}</select></label></div>
      {selectedResult ? <div>
        <p>{seoStatuses[selectedResult.status]} · {new Date(selectedResult.checkedAt).toLocaleString('ru-RU', {timeZone: 'Europe/Moscow'})} МСК</p>
        {selectedResult.citation && <p><a href={selectedResult.citation} target="_blank" rel="noreferrer">Цитируемая страница</a></p>}
        {selectedResult.competitors && <p>Конкуренты · {selectedResult.competitors}</p>}
        {selectedResult.period && <p>Период аналитики · {selectedResult.period} · переходы {selectedResult.visits ?? '—'} · заявки {selectedResult.leads ?? '—'}</p>}
        <p className="p1-preserve-text">{selectedResult.evidence}</p>
      </div> : <p>{pending}</p>}
      {!readOnly && <form key={engine} className="p1-form" onSubmit={save}>
        <label>Новый результат<select value={status} onChange={event => setStatus(event.target.value as SeoStatus)}>
          {statuses.map(item => <option value={item} key={item}>{seoStatuses[item]}</option>)}
        </select></label>
        <label>Цитируемая страница<input type="url" name="citation" required={status === 'cited'} maxLength={1000} /></label>
        <label>Конкуренты<input name="competitors" maxLength={1000} /></label>
        <details><summary>Подтверждённые переходы и заявки</summary>
          <label>Период и источник аналитики<input name="period" maxLength={120} /></label>
          <label>Переходы<input type="number" name="visits" min={0} step={1} /></label>
          <label>Заявки<input type="number" name="leads" min={0} step={1} /></label>
        </details>
        <label>Ссылка на ответ или выдержка<textarea name="evidence" required maxLength={2000} /></label>
        <button className="p1-primary" disabled={busy}>Сохранить проверку</button>
      </form>}
    </WorkProfileDialog>}
  </section>;
}
