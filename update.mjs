// Добавляет сегодняшний замер в data.json через официальный API AUTO.RIA
import { readFile, writeFile } from 'node:fs/promises';
const key = process.env.RIA_API_KEY;
if (!key) throw new Error('Нет секрета RIA_API_KEY');
async function api(path, params) {
  const url = new URL('https://developers.ria.com' + path);
  url.search = new URLSearchParams({ api_key: key, ...params });
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`); // URL с ключом в лог не выводим
  return r.json();
}
const found = await api('/auto/search', {
  category_id: 1, 'marka_id[0]': 79, 'model_id[0]': 715, 's_yers[0]': 2018, 'po_yers[0]': 2020,
  // фильтр по топливу не задаём: продавцы иногда указывают его неверно
  'state[0]': 11, 'city[0]': 11, countpage: 100,
});
const ids = found?.result?.search_result?.ids;
if (!ids?.length) throw new Error('Поиск вернул пустой список, замер не записан');
const items = [];
for (const id of ids) {
  const a = await api('/auto/info', { auto_id: id });
  const year = a?.autoData?.year, price = a?.USD;
  if (a?.autoData?.isSold || !year || !price || year < 2019 || year > 2020) continue;
  // гибрид: по полю топлива или по тексту на русском, украинском, английском
  const text = [a.title, a.autoData.fuelName, a.autoData.version, a.autoData.description].join(' ');
  if (!/hybrid|гибрид|гібрид/i.test(text)) continue;
  items.push({ id: String(id), year, trim: a.autoData.version || '', price, km: a.autoData.raceInt ?? '',
    accident: Boolean(a.autoInfoBar?.damage), note: '', url: 'https://auto.ria.com' + (a.linkToView || '') });
}
if (!items.length) throw new Error('Нет подходящих объявлений, замер не записан');
const date = new Date().toISOString().slice(0, 10);
const data = JSON.parse(await readFile('data.json', 'utf8')).filter(s => s.date !== date);
data.push({ date, items });
await writeFile('data.json', JSON.stringify(data, null, 1));
console.log(`${date}: ${items.length} объявлений`);
