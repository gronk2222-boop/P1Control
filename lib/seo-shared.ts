export const seoEngines = {
  chatgpt: 'ChatGPT',
  copilot: 'Microsoft Copilot',
  gemini: 'Google Gemini',
  alice: 'Алиса',
  perplexity: 'Perplexity',
  deepseek: 'DeepSeek',
} as const;

export const seoStatuses = {
  cited: 'Сайт процитирован',
  mentioned: 'Бренд упомянут',
  absent: 'Упоминаний нет',
  unavailable: 'Проверка недоступна',
} as const;

export type SeoEngine = keyof typeof seoEngines;
export type SeoStatus = keyof typeof seoStatuses;
export type SeoQuery = {id: number; direction: string; audience: string; query: string; url: string};
export type SeoResult = {
  id: string;
  queryId: number;
  engine: SeoEngine;
  status: SeoStatus;
  citation: string;
  competitors: string;
  evidence: string;
  checkedAt: string;
  period: string;
  visits: number | null;
  leads: number | null;
};
export type SeoData = {queries: SeoQuery[]; results: SeoResult[]};
