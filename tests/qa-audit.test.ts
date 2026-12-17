import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {handleWork, openCabinetActors, type WorkConfig} from '../lib/work-api.ts';
import {installationTerms} from '../lib/workflow.ts';
import {testDatabase, type TestDB} from './test-db.ts';

const openConfig: WorkConfig = {botId: '99999', ownerId: '10001', openCabinets: true};
const bridgeKey = 'qa-bridge-key-do-not-log-7f3c';

function database() {
 const sqlite = new DatabaseSync(':memory:');
 for (const file of ['0001_silent_maria_hill', '0002_great_bullseye', '0003_rich_kulan_gath', '0004_short_magdalene', '0005_useful_groot', '0007_tidy_nextwave', '0008_staff_role_requests']) {
  sqlite.exec(readFileSync(new URL('../drizzle/' + file + '.sql', import.meta.url), 'utf8'));
 }
 return testDatabase(sqlite);
}

function req(path: string, body?: unknown, token = '') {
 return new Request('https://crm.test/api/work/' + path, {
  method: body === undefined ? 'GET' : 'POST',
  headers: {origin: 'https://crm.test', 'content-type': 'application/json', ...(token ? {authorization: 'Bearer ' + token} : {})},
  body: body === undefined ? undefined : JSON.stringify(body),
 });
}

async function call(db: TestDB, path: string, body?: unknown, token = '', cfg = openConfig) {
 return handleWork(req(path, body, token), path.split('/').filter(Boolean), db, cfg);
}

async function session(db: TestDB, role: string) {
 const response = await call(db, 'open-session', {role});
 assert.equal(response.status, 200, await response.clone().text());
 const data = await response.json() as {session: string; member: {role: string}; isOwner: boolean};
 assert.equal(data.member.role, role);
 assert.equal(data.session.length, 72);
 return data;
}

const deal = {
 title: 'Окна для ООО «Ромашка»',
 client: 'ООО «Ромашка»',
 address: 'Москва, улица Примерная, дом 1',
 system: 'Тёплый алюминий',
 quantity: 2,
 area: 24.5,
 due: '2026-12-20',
 phone: '+7 (900) 000-00-01',
 email: 'client@example.invalid',
 source: 'Звонок',
};

test('переключатель ролей пускает в кабинет без входа, а бухгалтера сразу выкидывает', async () => {
 const db = database();
 try {
  const status = await (await call(db, 'status')).json() as {openCabinets?: boolean; actors?: {role: string}[]};
  assert.equal(status.openCabinets, true);
  assert.equal(status.actors?.some(actor => actor.role === 'customer' || actor.role === 'partner'), false);
  assert.equal((await call(db, 'open-session', {role: 'partner'})).status, 400);
  assert.equal((await call(db, 'open-session', {role: 'customer'})).status, 400);
  assert.equal((await call(db, 'overview')).status, 401);

  const accountant = await session(db, 'accountant');
  const me = await call(db, 'me', undefined, accountant.session);
  assert.equal(me.status, 403);
  assert.match((await me.json() as {error: string}).error, /бухгалтера/);
  assert.equal((await call(db, 'overview', undefined, accountant.session)).status, 403);
  assert.equal((await call(db, 'accounting', undefined, accountant.session)).status, 403);
 } finally { db.sqlite.close(); }
});

test('чужая роль не читает и не меняет чужие деньги, даже прямым запросом', async () => {
 const db = database();
 try {
  const director = await session(db, 'director');
  const manager = await session(db, 'manager');
  const engineer = await session(db, 'engineer');
  const installer = await session(db, 'installer');
  const lawyer = await session(db, 'lawyer');
  const marketing = await session(db, 'marketing');
  const production = await session(db, 'production');
  const logistician = await session(db, 'logistician');
  const deputy = await session(db, 'deputy');
  assert.equal(director.isOwner, true);
  assert.equal(deputy.isOwner, false);

  const created = await call(db, 'create', {...deal, managerId: 'tg-10002', installationMode: 'with', installationFee: 15000}, director.session);
  assert.equal(created.status, 200, await created.clone().text());
  const {id} = await created.json() as {id: string};
  assert.equal((await call(db, 'commercial', {orderId: id, quote: 100000, contract: 100000, revision: 1}, director.session)).status, 200);

  const own = await (await call(db, 'overview', undefined, manager.session)).json() as {orders: {id: string; contract?: number; client?: string}[]; payments?: unknown[]};
  assert.deepEqual(own.orders.map(order => order.id), [id]);
  assert.equal(own.orders[0].contract, undefined);
  assert.equal('paid' in own.orders[0], false);
  assert.deepEqual(own.payments, []);

  const hidden = await call(db, 'create', {...deal, title: 'Чужая сделка', client: 'Скрытый клиент', managerId: 'tg-10001'}, director.session);
  const hiddenId = (await hidden.json() as {id: string}).id;
  const managerAgain = await (await call(db, 'overview', undefined, manager.session)).json() as {orders: {id: string; client?: string}[]};
  assert.equal(managerAgain.orders.some(order => order.id === hiddenId || order.client === 'Скрытый клиент'), false);

   for (const [token, path, body] of [
   [manager.session, 'payment', {orderId: id, amount: 100, requestId: crypto.randomUUID(), revision: 2}],
   [manager.session, 'team', undefined],
   [manager.session, 'approve', {telegramId: '10004', role: 'engineer'}],
   [engineer.session, 'payment', {orderId: id, amount: 100, requestId: crypto.randomUUID(), revision: 2}],
   [engineer.session, 'commercial', {orderId: id, quote: 1, contract: 1, revision: 2}],
   [installer.session, 'team', undefined],
   [lawyer.session, 'payment', {orderId: id, amount: 100, requestId: crypto.randomUUID(), revision: 2}],
   [marketing.session, 'accounting', undefined],
   [production.session, 'commercial', {orderId: id, quote: 1, contract: 1, revision: 2}],
   [logistician.session, 'create', deal],
   [deputy.session, 'team', undefined],
   [deputy.session, 'approve', {telegramId: '10004', role: 'engineer'}],
  ] as const) {
   const response = await call(db, path, body, token);
   assert.ok(response.status === 403 || response.status === 404, path + ' ' + response.status + ' ' + await response.clone().text());
  }

  const deputyView = await (await call(db, 'overview', undefined, deputy.session)).json() as {orders: {id: string; contract?: number}[]};
  assert.equal(deputyView.orders.length, 2);
  assert.ok(deputyView.orders.every(order => order.contract === 100000 || order.contract === 0));
  assert.equal((await call(db, 'payment', {orderId: id, amount: 100, requestId: crypto.randomUUID(), revision: 2}, deputy.session)).status, 200);

  const marketingOrders = await (await call(db, 'overview', undefined, marketing.session)).json() as {orders: unknown[]};
  assert.deepEqual(marketingOrders.orders, []);
  const lawyerOrders = await (await call(db, 'overview', undefined, lawyer.session)).json() as {orders: unknown[]};
  assert.deepEqual(lawyerOrders.orders, []);
 } finally { db.sqlite.close(); }
});

test('путь от обращения до оплаты, и что форма пропускает пустые и кривые значения', async () => {
 const db = database();
 try {
  const director = await session(db, 'director');
  const manager = await session(db, 'manager');
  const engineer = await session(db, 'engineer');
  const inquiryId = crypto.randomUUID();
  const created = await call(db, 'inquiry-create', {
   id: inquiryId, client: 'Иван Петров', phone: '+7 900 111-22-33', source: 'Сайт',
   subject: 'Нужны окна на дачу', status: 'Новое', callback: '', note: 'Клиент просил перезвонить после обеда',
  }, manager.session);
  assert.equal(created.status, 200, await created.clone().text());
  const converted = await call(db, 'inquiry-convert', {
   id: inquiryId, revision: 1, title: 'Дача Петрова', address: 'Московская область, деревня Пример',
   system: 'Окна', quantity: 3, area: 18.25, due: '2026-12-25',
  }, manager.session);
  assert.equal(converted.status, 200, await converted.clone().text());
  const orderId = (await converted.json() as {id: string}).id;
  assert.equal((await call(db, 'commercial', {orderId, quote: 250000, contract: 250000, revision: 1}, manager.session)).status, 403);
  assert.equal((await call(db, 'commercial', {orderId, quote: 250000, contract: 250000, revision: 1}, director.session)).status, 200);
  assert.equal((await call(db, 'commercial', {orderId, quote: 250000.5, contract: 250000, revision: 2}, director.session)).status, 400);
  assert.equal((await call(db, 'payment', {orderId, amount: 100.5, requestId: crypto.randomUUID(), revision: 2}, director.session)).status, 400);
  assert.equal((await call(db, 'payment', {orderId, amount: -1, requestId: crypto.randomUUID(), revision: 2}, director.session)).status, 400);
  assert.equal((await call(db, 'payment', {orderId, amount: 0, requestId: crypto.randomUUID(), revision: 2}, director.session)).status, 400);
  const paid = await call(db, 'payment', {orderId, amount: 100000, requestId: crypto.randomUUID(), revision: 2}, director.session);
  assert.equal(paid.status, 200, await paid.clone().text());
  const task = await call(db, 'task-create', {
   orderId, id: crypto.randomUUID(), title: 'Согласовать замер', due: '2026-12-21T11:00:00+03:00', assigneeId: 'tg-10002', revision: 3,
  }, manager.session);
  assert.equal(task.status, 200, await task.clone().text());

  const board = await (await call(db, 'overview', undefined, director.session)).json() as {orders: {id: string; paid: number; contract: number}[]; payments: {amount: number}[]};
  const saved = board.orders.find(order => order.id === orderId)!;
  assert.equal(saved.contract, 250000);
  assert.equal(saved.paid, 100000);
  assert.equal(board.payments.reduce((sum, payment) => sum + payment.amount, 0), 100000);

  const bad = {
   empty: {...deal, client: '   '},
   date: {...deal, due: '2026-02-31'},
   area: {...deal, area: -5},
   quantity: {...deal, quantity: 1.5},
   title: {...deal, title: 'А'.repeat(161)},
   email: {...deal, email: 'не-почта'},
  };
  for (const body of Object.values(bad)) assert.equal((await call(db, 'create', body, director.session)).status, 400);

  const loose = await call(db, 'create', {...deal, title: 'Без телефона', phone: 'абвгде', area: 0}, director.session);
  assert.equal(loose.status, 200, await loose.clone().text());
  const looseId = (await loose.json() as {id: string}).id;
  const listed = await (await call(db, 'overview', undefined, director.session)).json() as {orders: {id: string; phone?: string; area?: number}[]};
  const looseOrder = listed.orders.find(order => order.id === looseId)!;
  assert.equal(looseOrder.phone, 'абвгде');
  assert.equal(looseOrder.area, 0);

  const tiny = await call(db, 'create', {...deal, title: 'Крошечная площадь', area: 0.004, installationMode: 'with', installationFee: 1.005}, director.session);
  assert.equal(tiny.status, 200, await tiny.clone().text());
  const tinyId = (await tiny.json() as {id: string}).id;
  const after = await (await call(db, 'overview', undefined, director.session)).json() as {orders: {id: string; area?: number; installationFee?: number}[]};
  const tinyOrder = after.orders.find(order => order.id === tinyId)!;
  assert.equal(tinyOrder.area, 0);
  assert.equal(tinyOrder.installationFee, 1);
  assert.equal(installationTerms({installationMode: 'with', installationFee: 1.005}).installationFee, 1);

  const engineering = await (await call(db, 'engineering', undefined, engineer.session)).json() as {objects: {title: string; phone?: string; client?: string}[]};
  assert.ok(engineering.objects.some(object => object.client === 'Иван Петров' && object.phone === '+7 900 111-22-33'));
 } finally { db.sqlite.close(); }
});

test('монтажник видит адреса свободных объектов, а корпоративная почта открыта любой роли', async () => {
 const db = database();
 try {
  const director = await session(db, 'director');
  const installer = await session(db, 'installer');
  const created = await call(db, 'create', {...deal, title: 'Секретный адрес', address: 'Скрытый переулок, 7', installationMode: 'with', installationFee: 80000, phone: '+79000000077'}, director.session);
  assert.equal(created.status, 200, await created.clone().text());
  const jobs = await (await call(db, 'installation-objects', undefined, installer.session)).json() as {objects: {title: string; address: string; phone: string; installationFee?: number}[]};
  assert.equal(jobs.objects.some(object => object.address === 'Скрытый переулок, 7' && object.phone === ''), true);
  assert.equal(jobs.objects.some(object => object.installationFee === 80000), true);

  const mail = await (await call(db, 'corporate-mail', undefined, installer.session)).json() as {party?: {account?: string; name?: string}};
  assert.match(mail.party?.account || '', /^\d{20}$/);
  const form = new FormData();
  form.set('id', crypto.randomUUID());
  form.set('to', 'client@example.invalid');
  form.set('subject', 'Проверка прав');
  form.set('body', 'Письмо не должно уйти с роли монтажника');
  form.set('requisites', 'no');
  const sent = await handleWork(new Request('https://crm.test/api/work/corporate-mail-send', {
   method: 'POST', headers: {origin: 'https://crm.test', authorization: 'Bearer ' + installer.session}, body: form,
  }), ['corporate-mail-send'], db, openConfig);
  assert.notEqual(sent.status, 403);
  assert.equal(sent.status, 400);
 } finally { db.sqlite.close(); }
});

test('биржа, почтовый планировщик и импорт заявок не собираются в рабочую цепочку', async () => {
 const db = database();
 try {
  const director = await session(db, 'director');
  const placed = await call(db, 'market-create', {kind: 'windows', region: 'Москва', quantity: 2, area: 20, due: '2026-12-28'}, director.session);
  assert.equal(placed.status, 200, await placed.clone().text());
  const listing = await placed.json() as {id: string; revision: number};
  assert.equal((await call(db, 'market-respond', {requestId: listing.id, amount: 1000, days: 10, revision: listing.revision}, director.session)).status, 403);
  assert.equal((await call(db, 'open-session', {role: 'partner'})).status, 400);

  const clock = new Request('https://crm.test/api/work/inbox-clock', {method: 'POST', headers: {origin: 'https://crm.test', 'content-type': 'application/json', 'x-p1-clock': 'not-a-real-scheduler-key'}, body: '{}'});
  assert.equal((await handleWork(clock, ['inbox-clock'], db, openConfig)).status, 403);

  const blocked = await call(db, 'telegram-sales-import', {leads: []});
  assert.equal(blocked.status, 403);
  const wired = new Request('https://crm.test/api/work/telegram-sales-import', {
   method: 'POST',
   headers: {origin: 'https://crm.test', 'content-type': 'application/json', authorization: 'Bearer ' + bridgeKey},
   body: JSON.stringify({leads: []}),
  });
  const crashed = await handleWork(wired, ['telegram-sales-import'], db, {...openConfig, salesBridgeKey: bridgeKey});
  const crashedText = await crashed.text();
  assert.equal(crashed.status, 500);
  assert.equal(crashedText.includes(bridgeKey), false);

  const route = readFileSync(new URL('../app/api/work/[...path]/route.ts', import.meta.url), 'utf8');
  assert.equal(route.includes('salesBridgeKey'), false);
  assert.match(route, /openCabinets:\s*true/);
  assert.equal(existsSync('.env.example'), false);
  const migrations = readdirSync(new URL('../drizzle/', import.meta.url)).filter(name => name.endsWith('.sql')).map(name => readFileSync(new URL('../drizzle/' + name, import.meta.url), 'utf8')).join('\n');
  assert.equal(migrations.includes('FOREIGN KEY'), false);
  assert.equal(openCabinetActors.some(actor => actor.role === 'accountant'), true);
 } finally { db.sqlite.close(); }
});
