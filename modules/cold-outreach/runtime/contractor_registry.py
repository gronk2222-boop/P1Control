"""Private 44-FZ sourcing queue and contractor registry.

Read the signed procurement and independently verified product summary as separate facts.
Existing lead notes, calls and uploaded estimates stay in their original tables.
"""
from datetime import date, timedelta
import io
import json
import math
import re
import sqlite3

CUTOFF = '2026-12-31'
SCHEMA = """
CREATE TABLE IF NOT EXISTS verified_wins(
 tender_id INTEGER PRIMARY KEY REFERENCES tenders(id), supplier_inn TEXT NOT NULL,
 contract_number TEXT NOT NULL DEFAULT '', contract_date TEXT NOT NULL DEFAULT '',
 contract_end TEXT NOT NULL DEFAULT '', completion_date TEXT NOT NULL DEFAULT '', relative_after_cutoff INTEGER NOT NULL DEFAULT 0,
 product_amount REAL, summary TEXT NOT NULL DEFAULT '', evidence TEXT NOT NULL DEFAULT '',
 deadline_note TEXT NOT NULL DEFAULT '', verified_at TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT '', company_source TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS registry_companies(
 inn TEXT PRIMARY KEY, company_id INTEGER NOT NULL REFERENCES companies(id),
 revenue REAL, revenue_year INTEGER, revenue_source TEXT NOT NULL DEFAULT '',
 contracts_count INTEGER, contracts_total REAL,
 company_source TEXT NOT NULL DEFAULT '', added_at TEXT NOT NULL,
 last_monitor TEXT NOT NULL DEFAULT '', monitor_note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS contractor_results(
 inn TEXT NOT NULL REFERENCES registry_companies(inn), number TEXT NOT NULL,
 outcome TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', result_date TEXT NOT NULL DEFAULT '',
 source TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
 PRIMARY KEY(inn,number)
);
CREATE INDEX IF NOT EXISTS verified_wins_inn ON verified_wins(supplier_inn);
CREATE INDEX IF NOT EXISTS contractor_result_inn ON contractor_results(inn,result_date);
"""

def val(x): return '' if x is None else str(x).strip()
def date_iso(x, *, required=False):
    s=val(x)
    if not s and not required:return ''
    try:return date.fromisoformat(s[:10]).isoformat()
    except ValueError:raise ValueError('Укажите дату в формате ГГГГ-ММ-ДД: '+s)
def money(x):
    if x is None or x=='':return None
    n=float(x)
    if not math.isfinite(n) or n<0:raise ValueError('Некорректная сумма')
    return n
def inn(x):
    s=val(x)
    if not re.fullmatch(r'\d{10}|\d{12}', s):raise ValueError('ИНН должен состоять из 10 или 12 цифр')
    return s
def public_url(x):
    from urllib.parse import urlsplit, parse_qsl, urlencode, urlunsplit
    s=val(x)
    if not s:return ''
    u=urlsplit(s)
    if u.scheme not in ('http','https') or not u.hostname or u.username or u.password:raise ValueError('Недопустимая ссылка')
    return urlunsplit((u.scheme,u.netloc,u.path,urlencode([(k,v) for k,v in parse_qsl(u.query) if not re.search(r'token|secret|apikey|authorization',k,re.I)]),u.fragment))
def init(c):
    c.executescript(SCHEMA)
    if 'completion_date' not in {r[1] for r in c.execute('PRAGMA table_info(verified_wins)')}:
        c.execute("ALTER TABLE verified_wins ADD COLUMN completion_date TEXT NOT NULL DEFAULT ''")
    sync_legacy(c)
def sync_legacy(c):
    # The source of a historical imported record is not proof of a currently open contract.
    c.execute("""INSERT OR IGNORE INTO registry_companies(inn,company_id,added_at)
        SELECT c.inn,MIN(c.id),? FROM companies c JOIN tenders t ON t.company_id=c.id
        WHERE t.law LIKE '44-ФЗ%' AND t.winner_inn=c.inn
        AND length(c.inn) IN (10,12) AND c.inn NOT GLOB '*[^0-9]*'
        AND COALESCE(t.winner_name,'')<>''
        GROUP BY c.inn""",(date.today().isoformat(),))

def classify(contract_end, relative, product_amount, relevant='', lead_status='', contract_status='', *, today=None, min_amount=300000):
    today=today or date.today().isoformat()
    threshold=max(CUTOFF,today)
    if contract_end and contract_end<=threshold:return 'archive'
    if relevant=='Неактуально' or lead_status in ('Отказ','Не звонить'):return 'archive'
    if re.search(r'расторг|отмен|исполнен|завершен|закрыт',val(contract_status).casefold()):return 'archive'
    if product_amount is not None and product_amount<min_amount:return 'archive'
    if product_amount is None:return 'review'
    if contract_end>threshold:return 'active'
    if relative and today<=CUTOFF:return 'active'
    return 'review'

def import_data(c, payload, add_company, *, preview=False):
    if isinstance(payload,list):payload={'records':payload}
    if not isinstance(payload,dict):raise ValueError('Ожидается JSON со списком records')
    records=payload.get('records',[]); monitoring=payload.get('monitoring',[])
    if not isinstance(records,list) or not isinstance(monitoring,list) or len(records)>10000 or len(monitoring)>10000:raise ValueError('Некорректный список')
    fallback=date_iso(payload.get('verified_at') or date.today().isoformat(),required=True)
    stats={'records':0,'new_contracts':0,'active':0,'archive':0,'review':0,'companies':0,'monitor_updates':0}
    seen=set()
    for r in records:
        if not isinstance(r,dict):raise ValueError('Некорректная запись')
        if r.get('law','44-ФЗ')!='44-ФЗ':raise ValueError('Этот импорт принимает только 44-ФЗ')
        n=val(r.get('number'))
        if not re.fullmatch(r'\d{19}',n):raise ValueError('Номер закупки 44-ФЗ: 19 цифр')
        supplier=inn(r.get('inn'));title=val(r.get('title'));name=val(r.get('company'))
        if not title or not name:raise ValueError('Укажите компанию и название закупки')
        if n in seen:raise ValueError('Дублирующий номер в файле: '+n)
        seen.add(n)
        end=date_iso(r.get('contract_end')); start=date_iso(r.get('contract_date'))
        checked=date_iso(r.get('checked') or r.get('verified_at') or fallback, required=True)
        amount=money(r.get('amount',r.get('contract_amount')))
        products=money(r.get('product_amount',r.get('profile_amount')))
        summary=val(r.get('summary',r.get('profile_summary')));evidence=val(r.get('evidence'))
        source=public_url(r.get('source')); company_source=public_url(r.get('company_source'))
        if products is not None and (not summary or not evidence or not source):raise ValueError('Для суммы изделий нужны выписка, доказательство и источник: '+n)
        relative=bool(r.get('confirmed_after_cutoff') is True or (r.get('active') is True and not end))
        period=val(r.get('period'))
        if relative and not end and not period:raise ValueError('Укажите подтверждённый относительный срок: '+n)
        status=val(r.get('status') or 'Контракт заключён')
        completion=date_iso(r.get('completion_date'))
        if completion: status='Исполнен'
        contract=val(r.get('contract_number'))
        if not re.fullmatch(r'\d{19}',contract):raise ValueError('Укажите реестровый номер подписанного контракта (19 цифр): '+n)
        revenue=money(r.get('revenue',r.get('revenue_2025')))
        revenue_year=r.get('revenue_year',2025 if revenue is not None else None)
        if revenue_year is not None:
            revenue_year=int(revenue_year)
            if not 2000<=revenue_year<=date.today().year:raise ValueError('Неверный год выручки')
        revenue_source=public_url(r.get('revenue_source'))
        contracts_count=r.get('contracts_count');contracts_count=int(contracts_count) if contracts_count is not None else None
        contracts_total=money(r.get('contracts_total'))
        if contracts_count is not None and contracts_count<0:raise ValueError('Отрицательное количество контрактов')
        previous=c.execute("SELECT v.verified_at FROM verified_wins v JOIN tenders t ON t.id=v.tender_id WHERE t.number=? ORDER BY v.verified_at DESC LIMIT 1",(n,)).fetchone()
        if previous and previous['verified_at']>checked:continue
        cid=add_company(c,{'company':name,'inn':supplier,'legal':val(r.get('legal')) or ('ИП' if len(supplier)==12 else name),
            'phone':val(r.get('phone')),'email':val(r.get('email')),'role':val(r.get('role')),
            'source':company_source,'extra_source':source,'checked':checked,'geography':val(r.get('region'))})
        # Normalize duplicate representations of the same public phone/mail, prefer verified form.
        company_row=c.execute('SELECT phone,email FROM companies WHERE id=?',(cid,)).fetchone()
        def distinct_contacts(raw, existing, is_phone):
            found={}
            for part in (val(raw)+';'+val(existing)).split(';'):
                v=part.strip()
                if not v:continue
                if is_phone:
                    key=re.sub(r'\D','',v)
                    if len(key)==11 and key.startswith('8'):key='7'+key[1:]
                else:
                    v=re.sub(r'^mailto:','',v,flags=re.I);key=v.lower()
                if key:found.setdefault(key,v)
            return '; '.join(found.values())
        c.execute('UPDATE companies SET phone=?,email=? WHERE id=?',(distinct_contacts(r.get('phone'),company_row['phone'],True),distinct_contacts(r.get('email'),company_row['email'],False),cid))
        c.execute('INSERT OR IGNORE INTO leads(company_id,funnel) VALUES(?,?)',(cid,'fz'))
        c.execute("""INSERT INTO registry_companies(inn,company_id,revenue,revenue_year,revenue_source,contracts_count,contracts_total,company_source,added_at)
           VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(inn) DO UPDATE SET
           company_id=excluded.company_id,
           revenue=CASE WHEN excluded.revenue IS NOT NULL AND COALESCE(excluded.revenue_year,0)>=COALESCE(registry_companies.revenue_year,0) THEN excluded.revenue ELSE registry_companies.revenue END,
           revenue_year=MAX(COALESCE(registry_companies.revenue_year,0),COALESCE(excluded.revenue_year,0)),
           revenue_source=CASE WHEN excluded.revenue IS NOT NULL AND COALESCE(excluded.revenue_year,0)>=COALESCE(registry_companies.revenue_year,0) THEN excluded.revenue_source ELSE registry_companies.revenue_source END,
           contracts_count=COALESCE(excluded.contracts_count,registry_companies.contracts_count),contracts_total=COALESCE(excluded.contracts_total,registry_companies.contracts_total),
           company_source=COALESCE(NULLIF(excluded.company_source,''),registry_companies.company_source)
           """,(supplier,cid,revenue,revenue_year,revenue_source,contracts_count,contracts_total,company_source,checked))
        old=c.execute("SELECT id FROM tenders WHERE number=? AND COALESCE(NULLIF(lot,''),'1')='1' ORDER BY id LIMIT 1",(n,)).fetchone()
        if old:
            tid=old['id']
            c.execute("""UPDATE tenders SET company_id=?,winner_name=?,winner_inn=?,law='44-ФЗ',
               title=?,source=COALESCE(NULLIF(?,''),source),period=COALESCE(NULLIF(?,''),period),
               amount=COALESCE(?,amount),result=?,watch=0,stage='Есть контракт',region=COALESCE(NULLIF(?,''),region),
               customer=COALESCE(NULLIF(?,''),customer) WHERE id=?""",
                (cid,name,supplier,title,source,period,amount,status,val(r.get('region')),val(r.get('customer')),tid))
        else:
            tid=c.execute("""INSERT INTO tenders(identity,number,lot,law,title,customer,source,period,amount,result,winner_name,winner_inn,company_id,watch,stage,region)
                  VALUES(?,?,'1','44-ФЗ',?,?,?,?,?,?,?,?,?,0,'Есть контракт',?)""",
                  ('number:'+n+':1',n,title,val(r.get('customer')),source,period,amount,status,name,supplier,cid,val(r.get('region')))).lastrowid
        if not c.execute('SELECT 1 FROM verified_wins WHERE tender_id=?',(tid,)).fetchone():stats['new_contracts']+=1
        c.execute("""INSERT INTO verified_wins(tender_id,supplier_inn,contract_number,contract_date,contract_end,completion_date,relative_after_cutoff,product_amount,summary,evidence,deadline_note,verified_at,status,company_source)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(tender_id) DO UPDATE SET
                   supplier_inn=excluded.supplier_inn,contract_number=excluded.contract_number,contract_date=excluded.contract_date,
                   contract_end=excluded.contract_end,completion_date=excluded.completion_date,relative_after_cutoff=excluded.relative_after_cutoff,product_amount=excluded.product_amount,
                   summary=excluded.summary,evidence=excluded.evidence,deadline_note=excluded.deadline_note,
                   verified_at=excluded.verified_at,status=excluded.status,company_source=excluded.company_source
                   WHERE excluded.verified_at>=verified_wins.verified_at""",(tid,supplier,contract,start,end,completion,int(relative),products,summary,evidence,val(r.get('deadline_note')),checked,status,company_source))
        c.execute("""INSERT INTO contractor_results(inn,number,outcome,title,result_date,source,note) VALUES(?,?,'won',?,?,?,?)
            ON CONFLICT(inn,number) DO UPDATE SET outcome=excluded.outcome,title=excluded.title,result_date=excluded.result_date,source=excluded.source,note=excluded.note""",
            (supplier,n,title,start,source,status))
        stats[classify(end,relative,products,contract_status=status)]+=1;stats['records']+=1
    for m in monitoring:
        supplier=inn(m.get('inn'))
        if not c.execute('SELECT 1 FROM registry_companies WHERE inn=?',(supplier,)).fetchone():raise ValueError('Компания для мониторинга ещё не известна: '+supplier)
        checked=date_iso(m.get('checked_at'),required=True)
        if c.execute('SELECT last_monitor FROM registry_companies WHERE inn=?',(supplier,)).fetchone()[0]>checked:continue
        # A failed/incomplete scan is not a successful check and must not advance due date.
        if m.get('complete') is not True:continue
        for e in m.get('results',[]):
            n=val(e.get('number'));outcome=e.get('outcome')
            if not re.fullmatch(r'\d{19}',n) or outcome not in ('won','lost','pending'):raise ValueError('Неверный результат участия')
            source=public_url(e.get('source'))
            if not source:raise ValueError('Укажите подтверждающий источник результата')
            c.execute("""INSERT INTO contractor_results(inn,number,outcome,title,result_date,source,note) VALUES(?,?,?,?,?,?,?)
                ON CONFLICT(inn,number) DO UPDATE SET outcome=excluded.outcome,title=excluded.title,result_date=excluded.result_date,source=excluded.source,note=excluded.note""",
                (supplier,n,outcome,val(e.get('title')),date_iso(e.get('date')),source,val(e.get('note'))))
        c.execute("""UPDATE registry_companies SET last_monitor=?,monitor_note=? WHERE inn=? AND last_monitor<=?""",
            (checked,val(m.get('note')),supplier,checked));stats['monitor_updates']+=1
    stats['companies']=len({val(r.get('inn')) for r in records})
    return stats

WIN_SQL="""SELECT t.id tender_id,t.number,t.title,t.customer,t.source,t.period,t.amount,t.region,
v.*, c.id company_id,c.name,c.inn,c.legal,c.phone,c.email,c.role, l.id lead_id,l.status lead_status,
l.relevance,l.last_call,l.next_call,l.note,l.contact,r.revenue,r.revenue_year,r.revenue_source,r.contracts_count,r.contracts_total
FROM verified_wins v JOIN tenders t ON t.id=v.tender_id JOIN companies c ON c.id=t.company_id
LEFT JOIN leads l ON l.company_id=c.id AND l.funnel='fz'
LEFT JOIN registry_companies r ON r.inn=c.inn"""

def minimum(c):
    r=c.execute("SELECT value FROM settings WHERE key='rules'").fetchone()
    return float(json.loads(r[0]).get('profile_min',300000)) if r else 300000
def wins(c):
    minimum_amount=minimum(c)
    out=[]
    for row in c.execute(WIN_SQL):
        d=dict(row);d['queue']=classify(d['contract_end'],d['relative_after_cutoff'],d['product_amount'],d['relevance'],d['lead_status'],d['status'],min_amount=minimum_amount)
        out.append(d)
    return sorted(out,key=lambda r:(r['product_amount'] or 0,r['contract_date']),reverse=True)

def contractors(c):
    all_wins=wins(c);by_inn={}
    for w in all_wins:by_inn.setdefault(w['inn'],[]).append(w)
    rows=[]
    for r in c.execute("""SELECT r.*,c.name,c.legal,c.phone,c.email,c.role,c.source,c.checked,l.id lead_id,
    l.status lead_status,l.note,l.last_call,l.next_call,l.relevance,
    (SELECT COUNT(*) FROM tenders t WHERE t.winner_inn=r.inn AND t.law LIKE '44-ФЗ%') history_count,
    (SELECT COUNT(*) FROM contractor_results x WHERE x.inn=r.inn AND x.outcome='won') confirmed_wins,
    (SELECT COUNT(*) FROM contractor_results x WHERE x.inn=r.inn AND x.outcome='lost') confirmed_losses,
    (SELECT MAX(result_date) FROM contractor_results x WHERE x.inn=r.inn AND x.outcome='won') latest_win
    FROM registry_companies r JOIN companies c ON c.id=r.company_id LEFT JOIN leads l ON l.company_id=c.id AND l.funnel='fz'"""):
        d=dict(r);linked=by_inn.get(d['inn'],[])
        d['active_count']=sum(w['queue']=='active' for w in linked)
        d['archived_count']=sum(w['queue']=='archive' for w in linked)
        d['verified_count']=len(linked)
        d['verification_state']='Подтверждённые контракты' if linked else 'Историческая выгрузка, не перепроверено'
        d['company_source']=d['company_source'] or d['source'] or ''
        d['next_monitor']=(date.fromisoformat(d['last_monitor'] or d['added_at'])+timedelta(days=14)).isoformat()
        d['due']=d['next_monitor']<=date.today().isoformat()
        d['profile_summary']=linked[0]['summary'] if linked else ''
        rows.append(d)
    return sorted(rows,key=lambda x:(x['active_count'],x['verified_count'],x['latest_win'] or '',x['name']),reverse=True)

def filtered(c, params):
    f=params.get('funnel');q=val(params.get('q')).casefold();view=params.get('view','active')
    if f=='opportunities':
        all_rows=wins(c)
        if view not in ('all','callback'):
            all_rows=[r for r in all_rows if r['queue']==view]
        elif view=='callback':all_rows=[r for r in all_rows if r['queue']=='active' and r['lead_status'] in ('Не взял трубку','Перезвонить')]
        if params.get('status'):all_rows=[r for r in all_rows if r['lead_status']==params['status']]
    else:
        all_rows=contractors(c)
        if view=='due':all_rows=[r for r in all_rows if r['due']]
        elif view=='with_active':all_rows=[r for r in all_rows if r['active_count']]
        elif view=='verified':all_rows=[r for r in all_rows if r['verified_count']]
    if q:all_rows=[r for r in all_rows if any(q in val(r.get(k)).casefold() for k in ('name','inn','phone','email','number','title','summary','profile_summary','note','role'))]
    return all_rows

def details(c,supplier):
    supplier=inn(supplier);company=next((x for x in contractors(c) if x['inn']==supplier),None)
    if not company:raise ValueError('Компания не найдена')
    return {'company':company,'wins':[w for w in wins(c) if w['inn']==supplier],
        'participation':[dict(r) for r in c.execute('SELECT * FROM contractor_results WHERE inn=? ORDER BY result_date DESC,number',(supplier,))],
        'history':[dict(r) for r in c.execute("SELECT number,title,source,period,amount,result FROM tenders WHERE winner_inn=? AND law LIKE '44-ФЗ%' ORDER BY id DESC",(supplier,))]}

def workbook(c,params):
    from openpyxl import Workbook
    from openpyxl.styles import PatternFill,Font,Alignment
    from openpyxl.utils import get_column_letter
    rows=filtered(c,params);w=Workbook();s=w.active
    if params.get('funnel')=='opportunities':
        s.title='Закупки 44-ФЗ'
        columns=[('Компания','name',36),('ИНН','inn',16),('Телефон','phone',28),('Email','email',26),('Контакт','role',32),('Закупка','title',55),('Номер закупки','number',23),('Дата контракта','contract_date',16),('Реестр контракта','contract_number',24),('Срок исполнения','contract_end',18),('Условия срока','period',45),('Исполнен','completion_date',17),('Цена контракта, ₽','amount',21),('Изделия по смете, ₽','product_amount',23),('Профильная выписка','summary',55),('Основание','evidence',55),('Статус','queue',16),('Статус звонка','lead_status',19),('Итог разговора','note',38),('Источник','source',45),('Выручка, ₽','revenue',20),('Год','revenue_year',10),('Источник выручки','revenue_source',45)]
    else:
        s.title='Подрядчики 44-ФЗ'
        columns=[('Компания','name',36),('ИНН','inn',16),('Телефон','phone',28),('Email','email',26),('Контакт','role',26),('Выручка, ₽','revenue',20),('Год','revenue_year',10),('Выигрыши подтверждены','confirmed_wins',20),('Проигрыши подтверждены','confirmed_losses',20),('Активные объекты','active_count',20),('Всего записей из базы','history_count',22),('Статус проверки источника','verification_state',35),('Мониторинг проверен','last_monitor',21),('Следующая проверка','next_monitor',21),('Профильная выписка','profile_summary',55),('Источник контакта','company_source',45),('Источник выручки','revenue_source',45),('Итог разговора','note',38)]
    s.append([h for h,k,width in columns])
    for r in rows:
        values=[]
        for h,k,width in columns:
            x=r.get(k)
            if k=='queue':x={'active':'Перспектива','archive':'Архив','review':'Проверка'}.get(x,x)
            # Formula injection guard for untrusted import data.
            if isinstance(x,str) and x.lstrip().startswith(('=','+','-','@')):x="'"+x
            values.append(x)
        s.append(values)
    for cell in s[1]:
        cell.fill=PatternFill('solid',fgColor='405644');cell.font=Font(color='FFFFFF',bold=True);cell.alignment=Alignment(wrap_text=True,vertical='center')
    s.row_dimensions[1].height=30
    for i,(h,k,width) in enumerate(columns,1):
        s.column_dimensions[get_column_letter(i)].width=width
        for row_idx in range(2,s.max_row+1):
            cell=s.cell(row_idx,i)
            cell.alignment=Alignment(wrap_text=True,vertical='top')
            if k in ('amount','product_amount','revenue') and isinstance(cell.value,(float,int)):cell.number_format='#,##0.00'
    for i in range(2,s.max_row+1):
        s.row_dimensions[i].height=56
        if i%2==0:
            for cell in s[i]:cell.fill=PatternFill('solid',fgColor='F2F4EC')
    s.freeze_panes='C2';s.auto_filter.ref=s.dimensions
    buffer=io.BytesIO();w.save(buffer);return buffer.getvalue()
