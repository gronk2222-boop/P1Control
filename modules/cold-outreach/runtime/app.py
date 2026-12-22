"""Local Cold Outreach CRM. No network calls outside 127.0.0.1."""
from __future__ import annotations
import argparse, base64, calendar, csv, hashlib, io, json, os, posixpath, re, sqlite3, sys, time, urllib.parse, webbrowser, zipfile, xml.etree.ElementTree as ET
from collections import Counter
from datetime import datetime, date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from openpyxl import load_workbook
from estimate_rules import classify_line, VERSION as RULE_VERSION
from estimate_layouts import analyze_special, report as layout_report
import contractor_registry as registry

ROOT = Path(__file__).resolve().parent
LIMIT = 25 * 1024 * 1024
STATUSES = ['Новый','Не взял трубку','Перезвонить','Интерес есть','Встреча','КП готовим','КП отправлено','Переговоры','Договор','Отказ','Не звонить']
RELEVANCE = ['Не проверено','Актуально','Неактуально']
FIELDS = {
 'title':['название закупки','наименование закупки','предмет закупки','название','предмет','наименование','работы'],
 'company':['название победителя','победитель','поставщик','исполнитель','подрядчик','компания / бренд','компания','название компании','юридическое лицо','юрлицо','организация','контрагент','название'],
 'inn':['инн победителя','инн поставщика','инн исполнителя','инн из источника','инн','инн компании'],
 'legal':['юрлицо / ип из источника','юридическое лицо','юрлицо'],
 'customer':['заказчик','название заказчика','организация-заказчик'],
 'customer_inn':['инн заказчика'],
 'phone':['телефон (опубликованный)','телефон победителя','телефон поставщика','телефон','номер телефона','телефон контакта','контактный телефон'],
 'email':['основной email для согласования кп','электронная почта','элек тронная почта','email','e-mail','почта','электронный адрес','email победителя'],
 'extra_email':['другие опубликованные email','дополнительный email'],
 'role':['роль адресата','контактное лицо','фио','контакт','должность'],
 'source':['источник контакта','ссылка на еис','ссылка на этп','ссылка на закупку','ссылка','источник','сайт','url'],
 'extra_source':['дополнительные источники'],
 'number':['номер закупки','номер извещения','номер тендера','реестровый номер','номер еис'],
 'lot':['номер лота','лот'],
 'law':['тип закупки','закон','фз','тип торгов'],
 'date':['дата публикации','дата размещения','публикация'],
 'deadline':['дата окончания подачи заявок','окончание подачи заявок','срок подачи заявок','дата окончания'],
 'period':['сроки оказания услуг с______ по _______','срок исполнения контракта','срок выполнения','срок работ','сроки оказания услуг'],
 'nmck':['нмц','нмцк','начальная цена','начальная максимальная цена контракта','сумма закупки'],
 'amount':['предложение победителя','цена победителя','сумма контракта','итоговая цена'],
 'priority':['приоритет'],
 'geography':['география / офис','регион','география','город','адрес'],
 'profile':['специализация','профиль','вид деятельности','деятельность'],
 'proposal':['что предложить — гипотеза','гипотеза'],
 'checked':['дата проверки публикации','дата проверки'],
 'limitations':['ограничения и примечания','примечания','комментарий источника'],
 'status':['статус закупки','этап закупки','результат торгов'],
 'protocol_date':['публикация протокола','дата подведения итогов','дата протокола'],
}
TITLES={
 'title':'Название тендера','company':'Компания / победитель','inn':'ИНН компании','legal':'Юрлицо','customer':'Заказчик','customer_inn':'ИНН заказчика','phone':'Телефон','email':'Email','extra_email':'Другие email','role':'Контакт / должность','source':'Ссылка / источник','extra_source':'Другие источники','number':'Номер закупки','lot':'Лот','law':'Закон','date':'Публикация','deadline':'Окончание заявок','period':'Срок исполнения','nmck':'НМЦК','amount':'Цена победителя','priority':'Приоритет','geography':'География','profile':'Специализация','proposal':'Гипотеза предложения','checked':'Дата проверки','limitations':'Примечание источника','status':'Статус закупки','protocol_date':'Дата протокола'}
SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS funnels(id TEXT PRIMARY KEY,label TEXT NOT NULL,kind TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS companies(id INTEGER PRIMARY KEY,identity TEXT UNIQUE,inn TEXT,name TEXT NOT NULL,legal TEXT,phone TEXT,email TEXT,role TEXT,source TEXT,extra_source TEXT,geography TEXT,profile TEXT,proposal TEXT,checked TEXT,limitations TEXT,priority TEXT);
CREATE TABLE IF NOT EXISTS leads(id INTEGER PRIMARY KEY,company_id INTEGER NOT NULL REFERENCES companies(id),funnel TEXT NOT NULL REFERENCES funnels(id),reserve INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL DEFAULT 'Новый',relevance TEXT NOT NULL DEFAULT 'Не проверено',contact TEXT DEFAULT '',note TEXT DEFAULT '',last_call TEXT DEFAULT '',next_call TEXT DEFAULT '',UNIQUE(company_id,funnel));
CREATE TABLE IF NOT EXISTS tenders(id INTEGER PRIMARY KEY,identity TEXT UNIQUE,number TEXT,lot TEXT,law TEXT,title TEXT NOT NULL,customer TEXT,customer_inn TEXT,source TEXT,published TEXT,deadline TEXT,period TEXT,nmck REAL,amount REAL,result TEXT,winner_name TEXT,winner_inn TEXT,company_id INTEGER REFERENCES companies(id),watch INTEGER DEFAULT 0,checked_at TEXT DEFAULT '',next_check TEXT DEFAULT '',estimate TEXT DEFAULT '',source_batch INTEGER);
CREATE TABLE IF NOT EXISTS calls(id INTEGER PRIMARY KEY,lead_id INTEGER NOT NULL REFERENCES leads(id),at TEXT NOT NULL,status TEXT NOT NULL,note TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS imports(id INTEGER PRIMARY KEY,signature TEXT UNIQUE,filename TEXT,sheet TEXT,destination TEXT,imported_at TEXT,report TEXT);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS estimate_documents(id INTEGER PRIMARY KEY,tender_id INTEGER NOT NULL REFERENCES tenders(id),filename TEXT NOT NULL,sha TEXT NOT NULL,content BLOB NOT NULL,uploaded_at TEXT NOT NULL,UNIQUE(tender_id,sha));
CREATE TABLE IF NOT EXISTS tender_analysis(tender_id INTEGER PRIMARY KEY REFERENCES tenders(id),document_id INTEGER REFERENCES estimate_documents(id),status TEXT NOT NULL,report TEXT NOT NULL,checked_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS estimate_docs_tender ON estimate_documents(tender_id,id);

CREATE INDEX IF NOT EXISTS leads_funnel ON leads(funnel,reserve,status,relevance,id);
CREATE INDEX IF NOT EXISTS leads_next ON leads(funnel,next_call,id);
CREATE INDEX IF NOT EXISTS tenders_company ON tenders(company_id,id);
CREATE INDEX IF NOT EXISTS tenders_watch ON tenders(watch,next_check,id);
CREATE INDEX IF NOT EXISTS tenders_watch_amount ON tenders(watch,nmck,id);
CREATE INDEX IF NOT EXISTS calls_lead ON calls(lead_id,id);
"""
ANALYSIS_PROTOCOL_VERSION=RULE_VERSION
ANALYSIS_PROTOCOL = [
 'Анализировать только явно выбранные тендеры. Зафиксировать номер/лот, дату и источник, актуальную редакцию сметы.',
 'Смотреть код ГЭСН/ФЕР/ТСН и ФСБЦ/КСР вместе с полным текстом позиции. Коды работ не доказывают материал; противоречия и неизвестные марки отправлять на сверку.',
 'Использовать локально загруженную сметную документацию; не брать цену всего контракта как стоимость окон и дверей.',
 'Учитывать только поставку/изготовление/монтаж новых оконных, дверных и витражных конструкций. Демонтаж, ремонт без замены, общие сопутствующие работы выделять отдельно.',
 'Материал и огнестойкость подтверждать по коду ресурса и тексту. Извлекать размеры, EI/EIS/EIW, теплоразрыв, RAL, створки. Не распределять смешанную строку произвольно.',
 'Решение: подходит по смете, требует проверки, либо не подходит по прочитанному документу. Отсутствие файла или OCR не означает отсутствие нужных позиций. Проверка актуальности и победителя отдельно.',
 'Для позиции фиксировать лист/страницу/строку, формулировку, количество, единицу, цену единицы и итог. Итог брать из однозначного столбца итого/всего либо явно обозначенной суммы; количество × цена только если обе величины подтверждены.',
 'Не суммировать общие итоги, дубли, демонтаж, смешанные/неясные строки; смета без цены или нечитаемый скан не равны нулю. Не пересчитывать НДС, коэффициенты и скидки без исходных оснований.',
 'Сгруппировать подтверждённые суммы по изделию и материалу. Дать отдельные строки без стоимости и требующие ручной проверки, краткую выписку с доказательствами. Использовать для обзвона после актуализации победителя.'
]
DEFAULT_RULES={'region':'Москва, Московская область','products':['Окна','Двери','Витражи','Перегородки','Фонари','Фасады'],'materials':['Алюминий','Металл','ПВХ'],'profile_min':300000,'interval':2,'min':'','max':'','unknown':True}
def now(): return datetime.now().astimezone().isoformat(timespec='minutes')
def val(x):
    if x is None: return ''
    if isinstance(x,(datetime,date)): return x.isoformat()
    if isinstance(x,float) and x.is_integer(): return str(int(x))
    return str(x).strip()
def norm(s): return re.sub(r'[^0-9a-zа-яё]+',' ',val(s).casefold()).strip()
def number(s):
    v=re.sub(r'[^0-9,.-]','',val(s)).replace(',','.')
    try: return float(v)
    except ValueError: return None
def inn(s):
    n=re.sub(r'\D','',val(s))
    return n if len(n) in (10,12) else ''
def extract_no(s, url):
    s=val(s)
    if s:return s
    m=re.search(r'(?:regNumber|searchString|purchaseNumber)=(\d{11,19})',val(url))
    return m.group(1) if m else ''
def law_of(r):
    n=extract_no(r.get('number'),r.get('source'))
    explicit=val(r.get('law'))
    if re.search(r'44\s*[-–]?\s*фз',explicit,re.I):return '44-ФЗ'
    if re.search(r'223\s*[-–]?\s*фз',explicit,re.I):return '223-ФЗ'
    if n.isdigit() and len(n)==19:return '44-ФЗ (по формату)'
    if n.isdigit() and len(n)==11:return '223-ФЗ (по формату)'
    if n.isdigit() and len(n)==24:return 'Позиция плана (по формату)'
    return 'Не определён'
def winner(r):
    name=val(r.get('company'))
    if not name or re.search(r'контракт в процессе|определение поставщика|закупка (?:отменена|не состоялась)|победитель не определ|нет информации|подведение итогов|^[-—]$',name,re.I):return ''
    return name
def tender_key(r):
    n=extract_no(r.get('number'),r.get('source'));lot=val(r.get('lot')) or '1'
    if n:return 'number:'+n+':'+lot
    u=val(r.get('source'))
    if u.startswith(('https://','http://')):return 'url:'+u+':'+lot
    if r.get('title'):return 'unverified:'+hashlib.sha256((norm(r.get('title'))+'|'+norm(r.get('customer'))+'|'+val(r.get('date'))+'|'+lot).encode()).hexdigest()
    return ''
def watch_stage(r):
    n=extract_no(r.get('number'),r.get('source'));status=val(r.get('status'))
    if re.search(r'несостояв|отмен',status,re.I):return 'Несостоялась/отменена'
    if winner(r):return 'Есть победитель в выгрузке'
    if re.search(r'планир',status,re.I) or (n.isdigit() and len(n)==24):return 'Планируется'
    if re.search(r'комисси|подведени|протокол',status,re.I):return 'Работа комиссии'
    if re.search(r'подача заявок',status,re.I):return 'Подача заявок'
    if not n and not val(r.get('source')).startswith(('http://','https://')):return 'Нет номера/ссылки'
    return 'Требует перепроверки'
def company_key(r):
    n=inn(r.get('inn'));name=winner(r)
    if n:return 'inn:'+n
    # Without INN, only exact name+matching public contact/site; don't merge based on similar names.
    u=val(r.get('source'))
    if 'zakupki.gov.ru' in u:u=''
    email=val(r.get('email')).split(';')[0].casefold()
    site=urllib.parse.urlsplit(u).netloc.casefold() if u.startswith(('https://','http://')) else ''
    evidence=email or site or re.sub(r'\D','',val(r.get('phone')))
    return 'name:'+norm(name)+':'+evidence if evidence else 'unverified:'+norm(name)+':'+tender_key(r)
def connection(path):
    c=sqlite3.connect(path,timeout=30);c.row_factory=sqlite3.Row;c.execute('PRAGMA foreign_keys=ON');c.execute('PRAGMA busy_timeout=30000')
    return c
def init(path):
    path.parent.mkdir(parents=True,exist_ok=True)
    with connection(path) as c:
        c.execute('PRAGMA journal_mode=WAL');c.executescript(SCHEMA)
        columns={x['name'] for x in c.execute('PRAGMA table_info(tenders)')}
        for field in ('stage','region','protocol_date','verification_source'):
            if field not in columns:c.execute("ALTER TABLE tenders ADD COLUMN "+field+" TEXT DEFAULT ''")
        c.executemany('INSERT OR IGNORE INTO funnels VALUES(?,?,?)',[('fz','44-ФЗ','tender'),('izhs','ИЖС','company'),('other:223','223-ФЗ (проверить)','tender'),('watch','Мониторинг тендеров','watch')])
        registry.init(c)
        c.execute("UPDATE tenders SET watch=0,stage='Архив: старше 3 месяцев' WHERE watch=1 AND published<>'' AND substr(published,1,10)<?",(cutoff_3months(),))
def decode(body):
    b=base64.b64decode(body.get('file',''),validate=True)
    if len(b)>LIMIT:raise ValueError('Файл больше 25 МБ; раздели выгрузку.')
    filename=Path(val(body.get('filename'))).name
    return b,filename
def unpack_link(u):
    """Use the public underlying link; never retain Kontur redirect/access tokens."""
    if not u:return '', '', ''
    u=str(u).strip(); parts=urllib.parse.urlsplit(u);q=urllib.parse.parse_qs(parts.query)
    n=q.get('metrics.NotificationNumber',[''])[0];stage=q.get('metrics.PurchaseStatus',[''])[0]
    if parts.hostname=='zakupki.kontur.ru' and parts.path=='/api/redirect':
        u=q.get('url',[''])[0]
        if not u.startswith(('https://','http://')):u=''
    # Remove any token fields even if a different link format was exported.
    if u.startswith(('https://','http://')):
        parts=urllib.parse.urlsplit(u);pairs=urllib.parse.parse_qsl(parts.query,keep_blank_values=True)
        pairs=[(k,v) for k,v in pairs if not re.search(r'token|secret|apikey|authorization',k,re.I)]
        u=urllib.parse.urlunsplit((parts.scheme,parts.netloc,parts.path,urllib.parse.urlencode(pairs),parts.fragment))
        n=n or extract_no('',u)
    return u,n,stage
def sheet_hyperlinks(z):
    """Read hyperlink relationships without fully loading each worksheet into RAM."""
    ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships','p':'http://schemas.openxmlformats.org/package/2006/relationships'}
    def getrel(path):
        try:return {x.attrib['Id']:x.attrib.get('Target','') for x in ET.fromstring(z.read(path))}
        except KeyError:return {}
    relations=getrel('xl/_rels/workbook.xml.rels');book=ET.fromstring(z.read('xl/workbook.xml'));out={}
    for sheet in book.findall('s:sheets/s:sheet',ns):
        sid=sheet.attrib.get('{'+ns['r']+'}id');target=relations.get(sid,'')
        if not target:continue
        path=target.lstrip('/') if target.startswith('/') else posixpath.normpath(posixpath.join('xl',target))
        relpath=posixpath.join(posixpath.dirname(path),'_rels',posixpath.basename(path)+'.rels');rel=getrel(relpath);cells={}
        if not rel:continue
        with z.open(path) as source:
            for _,el in ET.iterparse(source,events=('end',)):
                if el.tag.endswith('}hyperlink'):
                    ref=el.attrib.get('ref',''); rid=el.attrib.get('{'+ns['r']+'}id');url=rel.get(rid)
                    if url and re.fullmatch(r'[A-Z]+[0-9]+',ref):cells[ref]=unpack_link(url)
                el.clear()
        if cells:out[sheet.attrib['name']]=cells
    return out
def parse_workbook(b,filename):
    ext=Path(filename).suffix.lower()
    if ext in ('.csv','.tsv'):
        try:txt=b.decode('utf-8-sig')
        except UnicodeDecodeError:txt=b.decode('cp1251')
        try: dialect=csv.Sniffer().sniff(txt[:4096],delimiters=',;\t')
        except csv.Error:dialect='excel-tab' if ext=='.tsv' else 'excel'
        return {'Таблица':list(csv.reader(io.StringIO(txt),dialect))}
    if ext!='.xlsx':raise ValueError('Поддерживаются XLSX, CSV и TSV. XLS сохраните как XLSX.')
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        if sum(x.file_size for x in z.infolist())>250*1024*1024:raise ValueError('Слишком большой распакованный Excel.')
        hyperlinks=sheet_hyperlinks(z)
    wb=load_workbook(io.BytesIO(b),read_only=True,data_only=True,keep_links=False)
    try:
        out={}
        for w in wb.worksheets:
            if w.sheet_state!='visible':continue
            if (w.max_row or 0)>250000 or (w.max_column or 0)>250:raise ValueError('Слишком большой лист; разделите выгрузку.')
            rows=list(w.iter_rows(values_only=True));links=hyperlinks.get(w.title,{})
            if links:
                from openpyxl.utils.cell import coordinate_from_string,column_index_from_string
                width=max((len(r) for r in rows),default=0);new=[list(r)+['']*(width-len(r))+['',''] for r in rows]
                for coord,(url,n,stage) in links.items():
                    col,row=coordinate_from_string(coord);ci=column_index_from_string(col)-1;ri=row-1
                    if ri>=len(new) or ci>=width:continue
                    if url:new[ri][ci]=url
                    if n:new[ri][width]=n
                    if stage:new[ri][width+1]=stage
                # Add inferred metadata columns to the likely header row, not data rows.
                if rows:
                    header=max(range(min(30,len(rows))),key=lambda i:len(infer(rows[i],'fz')))
                    new[header][width]='Номер закупки';new[header][width+1]='Статус закупки'
                rows=new
            out[w.title]=rows
        return out
    finally:wb.close()
def infer(headers,kind):
    normed=[norm(h) for h in headers];out={};used=set()
    # Longest exact match first. Two-row sheets may repeat name/INN; first generic title is tender, second customer.
    order=['title','customer','customer_inn','company','inn']+list(k for k in FIELDS if k not in ('title','customer','customer_inn','company','inn')) if kind in ('fz','watch') else ['company','inn','title','customer','customer_inn']+list(k for k in FIELDS if k not in ('title','customer','customer_inn','company','inn'))
    for k in order:
        if k=='title' and kind not in ('fz','watch'):continue
        aliases=[norm(x) for x in FIELDS[k]]
        if k=='company' and kind in ('fz','watch'):aliases=[x for x in aliases if x!='название']
        for alias in aliases:
            matches=[i for i,h in enumerate(normed) if h==alias and i not in used]
            if matches:out[k]=matches[0];used.add(matches[0]);break
    if kind in ('fz','watch'):
        if 'title' not in out:
            for i,h in enumerate(normed):
                if h.startswith('название') and 'победител' not in h and i not in used:out['title']=i;used.add(i);break
        if 'customer' not in out and 'title' in out:
            for i,h in enumerate(normed):
                if h=='название' and i not in used:out['customer']=i;used.add(i);break
        if 'customer_inn' not in out:
            for i,h in enumerate(normed):
                if h=='инн' and i not in used:out['customer_inn']=i;break
    return out
def layout(rows,kind,header_index=None,mapping=None):
    if not rows:return [],{},0,[]
    if header_index is None:
        candidates=[]
        for i,row in enumerate(rows[:30]):
            score=len(infer(row,kind))
            candidates.append((score,-i))
        idx=-max(candidates)[1]
    else:idx=int(header_index)
    if idx<0 or idx>=len(rows):raise ValueError('Неверная строка заголовков.')
    heads=[val(v) or 'Столбец '+str(i+1) for i,v in enumerate(rows[idx])]
    mp=infer(rows[idx],kind) if mapping is None else {k:int(v) for k,v in mapping.items() if k in FIELDS and v is not None and 0<=int(v)<len(heads)}
    data=[]
    for row in rows[idx+1:]:
        r={k:val(row[i]) if i<len(row) else '' for k,i in mp.items()}
        if any(r.values()): data.append(r)
    return heads,mp,idx,data
def cutoff_3months(today=None):
    today=today or date.today(); month=today.month-3; year=today.year
    if month<=0:month+=12;year-=1
    return date(year,month,min(today.day,calendar.monthrange(year,month)[1])).isoformat()
def watch_filter(rows,cutoff=None):
    cutoff=cutoff or cutoff_3months()
    accepted=[];excluded=Counter()
    for r in rows:
        day=val(r.get('date'))[:10]
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}',day):excluded['Без даты публикации']+=1;continue
        if day<cutoff:excluded['Старше 3 месяцев']+=1;continue
        if day>date.today().isoformat():excluded['Некорректная будущая дата публикации']+=1;continue
        if watch_stage(r)=='Несостоялась/отменена':excluded['Отменена/не состоялась']+=1;continue
        accepted.append(r)
    return accepted,dict(excluded),cutoff
def analyze(rows,kind):
    keys=[];tkeys=[];report=Counter();law=Counter();stages=Counter()
    for r in rows:
        t=bool(r.get('title') or r.get('number') or (kind in ('fz','watch') and 'zakupki.gov.ru' in r.get('source','')))
        if kind in ('fz','watch') and not t: report['skipped']+=1;continue
        if t and kind in ('fz','watch'):
            report['tenders']+=1;tkeys.append(tender_key(r));law[law_of(r)]+=1;stages[watch_stage(r)]+=1
            if not winner(r):report['without_winner']+=1;continue
        if not winner(r):report['skipped']+=1;continue
        keys.append(company_key(r));report['company_rows']+=1
        if not inn(r.get('inn')): report['missing_inn_rows']+=1
        if not r.get('phone'):report['missing_phone_rows']+=1
        if not r.get('email') and not r.get('extra_email'):report['missing_email_rows']+=1
    return dict(rows=len(rows),companies=len(set(keys)),duplicate_company_rows=len(keys)-len(set(keys)),duplicate_tender_rows=len(tkeys)-len(set(tkeys)),laws=dict(law),stages=dict(stages),**{k:report[k] for k in ['tenders','without_winner','company_rows','skipped','missing_inn_rows','missing_phone_rows','missing_email_rows']})
def inspect_upload(body):
    b,fn=decode(body); kind=val(body.get('destination')) or 'fz'; kind=kind if kind in ('fz','watch','izhs') else 'izhs'
    sheets=parse_workbook(b,fn);sheet=body.get('sheet')
    if sheet not in sheets:
        sheet='Контакты КП' if 'Контакты КП' in sheets else max(sheets,key=lambda n:len(layout(sheets[n],kind)[1]))
    heads,mp,idx,rows=layout(sheets[sheet],kind,body.get('header'),body.get('mapping'))
    return b,fn,sheet,heads,mp,idx,rows,list(sheets),kind
def add_company(c,r):
    n=inn(r.get('inn'));key=company_key(r)
    raw={'name':winner(r),'legal':val(r.get('legal')),'inn':n,'phone':val(r.get('phone')),'email':'; '.join(dict.fromkeys(x for x in (val(r.get('email')),val(r.get('extra_email'))) if x)),'role':val(r.get('role')),'source':val(r.get('source')),'extra_source':val(r.get('extra_source')),'geography':val(r.get('geography')),'profile':val(r.get('profile')),'proposal':val(r.get('proposal')),'checked':val(r.get('checked')),'limitations':val(r.get('limitations')),'priority':val(r.get('priority'))}
    prior=c.execute('SELECT phone,email FROM companies WHERE identity=?',(key,)).fetchone()
    if prior:
        for field in ('phone','email'):
            raw[field]='; '.join(dict.fromkeys(x.strip() for x in (val(prior[field])+';'+raw[field]).split(';') if x.strip()))
    cols=list(raw);params=[key]+[raw[k] for k in cols];update=','.join(f"{k}=CASE WHEN excluded.{k}<>'' THEN excluded.{k} ELSE companies.{k} END" for k in cols)
    c.execute('INSERT INTO companies(identity,'+','.join(cols)+') VALUES('+','.join('?'*len(params))+') ON CONFLICT(identity) DO UPDATE SET '+update,params)
    return c.execute('SELECT id FROM companies WHERE identity=?',(key,)).fetchone()[0]
def do_import(path,b,fn,sheet,mp,rows,destination,reserve=False,label=''):
    kind=destination if destination in ('fz','watch','izhs') else 'izhs'
    if destination not in ('fz','watch','izhs'):
        label=label.strip()[:80]
        if not label:raise ValueError('Укажи название новой воронки.')
        destination='other:'+hashlib.sha256(label.casefold().encode()).hexdigest()[:16]
    if kind in ('fz','watch') and not ('title' in mp or 'number' in mp):raise ValueError('Выберите столбец названия или номера тендера.')
    if kind=='izhs' and 'company' not in mp:raise ValueError('Выберите столбец компании.')
    sig=hashlib.sha256(b+json.dumps([sheet,mp,destination,reserve,hashlib.sha256(json.dumps(rows,ensure_ascii=False,sort_keys=True).encode()).hexdigest()],sort_keys=True).encode()).hexdigest();report=analyze(rows,kind);count=Counter()
    with connection(path) as c:
        c.execute('BEGIN IMMEDIATE')
        if c.execute('SELECT 1 FROM imports WHERE signature=?',(sig,)).fetchone():return {**report,'already_imported':True,'new_leads':0,'new_tenders':0}
        if label:c.execute('INSERT OR IGNORE INTO funnels VALUES(?,?,?)',(destination,label,'company'))
        batch=c.execute('INSERT INTO imports(signature,filename,sheet,destination,imported_at,report) VALUES(?,?,?,?,?,?)',(sig,fn,sheet,destination,now(),'{}')).lastrowid
        for r in rows:
            if kind in ('fz','watch'):
                if not (r.get('title') or r.get('number') or 'zakupki.gov.ru' in r.get('source','')):continue
                k=tender_key(r)
                if not k:continue
                l=law_of(r);w=winner(r);cid=None;watch=kind=='watch' or (not w and bool(r.get('date')) and r.get('date')[:10]>=cutoff_3months())
                if w and not watch:
                    cid=add_company(c,r);f='other:223' if l.startswith('223') else 'fz'
                    count['new_leads']+=c.execute('INSERT OR IGNORE INTO leads(company_id,funnel) VALUES(?,?)',(cid,f)).rowcount
                old=c.execute('SELECT id,company_id,watch FROM tenders WHERE identity=?',(k,)).fetchone()
                values=(k,extract_no(r.get('number'),r.get('source')),r.get('lot') or '1',l,r.get('title') or 'Закупка '+extract_no(r.get('number'),r.get('source')),r.get('customer',''),inn(r.get('customer_inn')),r.get('source',''),r.get('date',''),r.get('deadline',''),r.get('period',''),number(r.get('nmck')),number(r.get('amount')),r.get('status') or (r.get('company') if not w else 'Победитель из выгрузки') or 'Нет данных',w,inn(r.get('inn')),cid,int(watch),batch)
                if old:
                    c.execute('''UPDATE tenders SET title=?,customer=COALESCE(NULLIF(?,''),customer),source=COALESCE(NULLIF(?,''),source),deadline=COALESCE(NULLIF(?,''),deadline),period=COALESCE(NULLIF(?,''),period),winner_name=COALESCE(NULLIF(?,''),winner_name),winner_inn=COALESCE(NULLIF(?,''),winner_inn),company_id=COALESCE(?,company_id),watch=CASE WHEN ? IS NOT NULL THEN 0 ELSE watch END WHERE id=?''',(values[4],values[5],values[7],values[9],values[10],w,values[15],cid,cid,old['id']))
                    count['existing_tenders']+=1
                    c.execute("UPDATE tenders SET stage=?,region=COALESCE(NULLIF(?,''),region),protocol_date=COALESCE(NULLIF(?,''),protocol_date) WHERE id=?",(watch_stage(r),r.get('geography',''),r.get('protocol_date',''),old['id']))
                else:
                    c.execute('INSERT INTO tenders(identity,number,lot,law,title,customer,customer_inn,source,published,deadline,period,nmck,amount,result,winner_name,winner_inn,company_id,watch,source_batch) VALUES('+','.join('?'*19)+')',values);count['new_tenders']+=1
                    c.execute('UPDATE tenders SET stage=?,region=?,protocol_date=? WHERE identity=?',(watch_stage(r),r.get('geography',''),r.get('protocol_date',''),k))
            elif winner(r):
                cid=add_company(c,r)
                count['new_leads']+=c.execute('INSERT OR IGNORE INTO leads(company_id,funnel,reserve) VALUES(?,?,?)',(cid,destination,int(reserve))).rowcount
        registry.sync_legacy(c)
        report.update(count);report['new_leads']=count['new_leads'];report['new_tenders']=count['new_tenders']
        c.execute('UPDATE imports SET report=? WHERE id=?',(json.dumps(report,ensure_ascii=False),batch))
    return report

def query_rows(path,params):
    f=params.get('funnel','fz');q=val(params.get('q')).lower();page=max(1,int(params.get('page','1')));size=min(100,max(10,int(params.get('size','50'))))
    with connection(path) as c:
        c.create_function('contains_ci',2,lambda s,q:int(q.casefold() in (s or '').casefold()),deterministic=True)
        if f in ('opportunities','contractors'):
            all_rows=registry.filtered(c,params)
            total=len(all_rows);rr=all_rows[(page-1)*size:page*size]
        elif f=='watch':
            clauses=['watch=1'];args=[]
            if params.get('stage'):clauses.append('stage=?');args.append(params['stage'])
            fit=params.get('fit','all');analysis_status="COALESCE((SELECT status FROM tender_analysis a WHERE a.tender_id=tenders.id),'')"
            if fit=='work':clauses.append(analysis_status+" NOT LIKE 'Не подходит%'")
            elif fit=='match':clauses.append(analysis_status+" LIKE 'Подходит · от порога%'")
            elif fit=='reject':clauses.append(analysis_status+" LIKE 'Не подходит%'")
            elif fit=='pending':clauses.append(analysis_status+" NOT LIKE 'Не подходит%' AND "+analysis_status+" NOT LIKE 'Подходит · от порога%'")
            band=params.get('band','')
            if band=='1-10':clauses.append('nmck>=1000000 AND nmck<10000000')
            elif band=='10-30':clauses.append('nmck>=10000000 AND nmck<30000000')
            elif band=='30+':clauses.append('nmck>=30000000')
            elif band=='under':clauses.append('(nmck<1000000 OR nmck IS NULL)')
            if q: clauses.append("contains_ci(title||' '||COALESCE(customer,'')||' '||COALESCE(number,''),?)");args.append(q)
            cond=' AND '.join(clauses);total=c.execute('SELECT COUNT(*) FROM tenders WHERE '+cond,args).fetchone()[0]
            rr=c.execute('SELECT tenders.*, (SELECT status FROM tender_analysis a WHERE a.tender_id=tenders.id) analysis_status,(SELECT json_extract(report,"$.groups") FROM tender_analysis a WHERE a.tender_id=tenders.id) analysis_groups,(SELECT json_extract(report,"$.total") FROM tender_analysis a WHERE a.tender_id=tenders.id) analysis_total,(SELECT json_extract(report,"$.unpriced") FROM tender_analysis a WHERE a.tender_id=tenders.id) analysis_unpriced, (SELECT filename FROM estimate_documents d WHERE d.tender_id=tenders.id ORDER BY d.id DESC LIMIT 1) document_name FROM tenders WHERE '+cond+' ORDER BY id DESC LIMIT ? OFFSET ?',args+[size,(page-1)*size]).fetchall()
        else:
            clauses=['l.funnel=?'];args=[f];v=params.get('view','active')
            if v=='archive':clauses.append("(l.relevance='Неактуально' OR l.status IN ('Отказ','Не звонить'))")
            elif v=='reserve':clauses.append("l.reserve=1 AND l.status NOT IN ('Отказ','Не звонить') AND l.relevance<>'Неактуально'")
            elif v=='callback':clauses.append("(l.status IN ('Перезвонить','Не взял трубку') OR (l.next_call<>'' AND l.next_call<=?)) AND l.relevance<>'Неактуально' AND l.status NOT IN ('Отказ','Не звонить')");args.append(datetime.now().isoformat(timespec='minutes'))
            else:clauses.append("l.reserve=0 AND l.relevance<>'Неактуально' AND l.status NOT IN ('Отказ','Не звонить')")
            if f=='fz':clauses.append('NOT EXISTS(SELECT 1 FROM verified_wins v WHERE v.supplier_inn=c.inn)')
            if params.get('status'):clauses.append('l.status=?');args.append(params['status'])
            if f in ('fz','other:223'):
                fit=params.get('fit','all')
                joined=" FROM tenders t LEFT JOIN tender_analysis a ON a.tender_id=t.id WHERE t.company_id=c.id AND t.watch=0"
                pos="EXISTS(SELECT 1"+joined+" AND a.status LIKE 'Подходит · от порога%')"
                pending="EXISTS(SELECT 1"+joined+" AND COALESCE(a.status,'') NOT LIKE 'Не подходит%' AND COALESCE(a.status,'') NOT LIKE 'Подходит · от порога%')"
                any_t="EXISTS(SELECT 1"+joined+")"
                if fit=='match':clauses.append(pos)
                elif fit=='pending':clauses.append(pending+" AND NOT "+pos)
                elif fit=='reject':clauses.append(any_t+" AND NOT "+pos+" AND NOT "+pending)
                elif fit=='work':clauses.append("(NOT "+any_t+" OR "+pos+" OR "+pending+")")
            if q:clauses.append("contains_ci(c.name||' '||COALESCE(c.inn,'')||' '||COALESCE(c.phone,'')||' '||COALESCE(c.email,'')||' '||COALESCE(l.note,''),?)");args.append(q)
            c.create_function('contains_ci',2,lambda s,q:int(q.casefold() in (s or '').casefold()),deterministic=True)
            cond=' AND '.join(clauses);base=' FROM leads l JOIN companies c ON c.id=l.company_id WHERE '+cond
            total=c.execute('SELECT COUNT(*)'+base,args).fetchone()[0]
            rr=c.execute('SELECT c.*, l.id lead_id,l.funnel,l.status,l.relevance,l.contact,l.note,l.last_call,l.next_call,l.reserve,(SELECT COUNT(*) FROM tenders t WHERE t.company_id=c.id) tender_count,(SELECT title FROM tenders t WHERE t.company_id=c.id ORDER BY t.id DESC LIMIT 1) tender_title'+base+' ORDER BY l.id DESC LIMIT ? OFFSET ?',args+[size,(page-1)*size]).fetchall()
        return dict(total=total,page=page,size=size,rows=[dict(x) for x in rr])
def overview(path):
    with connection(path) as c:
        funnels=[dict(x) for x in c.execute('SELECT * FROM funnels ORDER BY CASE id WHEN "fz" THEN 0 WHEN "watch" THEN 1 WHEN "izhs" THEN 2 ELSE 3 END')]
        for f in funnels:
            if f['id']=='watch':f.update(total=c.execute('SELECT COUNT(*) FROM tenders WHERE watch=1').fetchone()[0],active=0,reserve=0)
            else:
                x=c.execute('SELECT COUNT(*) total,SUM(reserve=0) active,SUM(reserve=1) reserve FROM leads WHERE funnel=?',(f['id'],)).fetchone();f.update({k:x[k] or 0 for k in ['total','active','reserve']})
        won=registry.wins(c); contractors=registry.contractors(c)
        counts=Counter(r['queue'] for r in won)
        for f in funnels:
            if f['id']=='fz':
                f['label']='44-ФЗ · исходная база'
                f['total']=c.execute("SELECT COUNT(*) FROM leads l JOIN companies c ON c.id=l.company_id WHERE l.funnel='fz' AND NOT EXISTS(SELECT 1 FROM verified_wins v WHERE v.supplier_inn=c.inn)").fetchone()[0]
        funnels=[{'id':'opportunities','label':'Контракты 44-ФЗ','kind':'opportunities','total':counts['active'],'active':counts['active'],'reserve':0},
                 {'id':'contractors','label':'Подрядчики 44-ФЗ','kind':'contractors','total':len(contractors),'active':sum(x['active_count']>0 for x in contractors),'reserve':0}]+funnels
        batches=[dict(x) for x in c.execute('SELECT * FROM imports ORDER BY id DESC LIMIT 30')]
        for b in batches:b['report']=json.loads(b['report'])
        return {'funnels':funnels,'imports':batches,'registry':{'active':counts['active'],'archive':counts['archive'],'review':counts['review'],'confirmed':len(won),'contacts':sum(bool(x['phone']) for x in contractors),'verified_companies':sum(bool(x['verified_count']) for x in contractors),'potential_amount':round(sum(x['product_amount'] or 0 for x in won if x['queue']=='active'),2),'due':sum(x['due'] for x in contractors),'total_companies':len(contractors)},'total_companies':c.execute('SELECT COUNT(*) FROM companies').fetchone()[0],'total_tenders':c.execute('SELECT COUNT(*) FROM tenders').fetchone()[0],'bands':{x['band']:x['n'] for x in c.execute("SELECT CASE WHEN nmck>=30000000 THEN '30+' WHEN nmck>=10000000 THEN '10-30' WHEN nmck>=1000000 THEN '1-10' ELSE 'under' END band,COUNT(*) n FROM tenders WHERE watch=1 GROUP BY band")},'watch_stages':{(x['stage'] or 'Требует перепроверки'):x['n'] for x in c.execute("SELECT COALESCE(NULLIF(stage,''),'Требует перепроверки') stage,COUNT(*) n FROM tenders WHERE watch=1 GROUP BY COALESCE(NULLIF(stage,''),'Требует перепроверки')")}}
def detail(path,id):
    with connection(path) as c:
        x=c.execute('SELECT c.*,l.id lead_id,l.status,l.relevance,l.note,l.contact,l.last_call,l.next_call,l.funnel FROM leads l JOIN companies c ON c.id=l.company_id WHERE l.id=?',(id,)).fetchone()
        if not x:raise ValueError('Лид не найден.')
        out=dict(x);out['tenders']=[dict(t) for t in c.execute('SELECT * FROM tenders WHERE company_id=? ORDER BY id DESC',(x['id'],))];out['history']=[dict(t) for t in c.execute('SELECT * FROM calls WHERE lead_id=? ORDER BY id DESC LIMIT 100',(id,))]
        return out
def edit(path,body):
    id=int(body['id']);valid={'status','relevance','note','contact','next_call'}
    updates={k:val(v)[:20000] for k,v in body.items() if k in valid}
    if 'status' in updates and updates['status'] not in STATUSES:raise ValueError('Неверный статус')
    if 'relevance' in updates and updates['relevance'] not in RELEVANCE:raise ValueError('Неверная актуальность')
    with connection(path) as c:
        if updates:c.execute('UPDATE leads SET '+','.join(k+'=?' for k in updates)+' WHERE id=?',list(updates.values())+[id])
        if body.get('log'):
            x=c.execute('SELECT status,note FROM leads WHERE id=?',(id,)).fetchone()
            if not x:raise ValueError('Нет лида.')
            when=now();c.execute('UPDATE leads SET last_call=? WHERE id=?',(when,id));c.execute('INSERT INTO calls(lead_id,at,status,note) VALUES(?,?,?,?)',(id,when,x['status'],x['note']))
        if body.get('promote'):c.execute('UPDATE leads SET reserve=0 WHERE id=?',(id,))
    return {'ok':True}
def classify(text):
    out=[]
    for idx,line in enumerate(text.splitlines(),1):
        item=classify_line(line)
        if not item:continue
        qty=[x.group(0) for x in re.finditer(r'\d+(?:[.,]\d+)?\s*(?:шт\.?|м²|м2|кв\.?\s*м\.?|компл\.?)(?![а-яa-z])',line,re.I)]
        out.append(dict(line=idx,excerpt=line[:2000],quantity=qty,**item))
    return out
# Strict local estimate extraction. The output is evidence, not an AI guess.
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
def rub(value):
    s=val(value).strip().replace(' ','').replace('\u00a0','').replace('₽','').replace('руб.','').replace('руб','').replace(',','.')
    if not re.fullmatch(r'[+-]?\d+(?:\.\d+)?',s):return None
    try:
        n=Decimal(s)
        if not n.is_finite() or abs(n)>Decimal('100000000000000'):return None
        return float(n.quantize(Decimal('0.01'),rounding=ROUND_HALF_UP))
    except InvalidOperation:return None
def decimal_qty(value):
    s=val(value).strip().replace(' ','').replace('\u00a0','').replace(',','.')
    if not re.fullmatch(r'[+-]?\d+(?:\.\d+)?',s):return None
    try:
        n=Decimal(s)
        return float(n) if n.is_finite() and 0<=n<Decimal('100000000000') else None
    except InvalidOperation:return None
def material_products(line):
    candidates=classify(line)
    return (candidates[0]['products'],candidates[0]['materials'],candidates[0]['status']) if candidates else ([],[],'')
def estimate_column_map(values):
    out={}
    for i,raw in enumerate(values):
        h=norm(raw)
        if h in ('обоснование','шифр','код','код ресурса','шифр нормы','шифр расценки','номер расценки','обоснование расценки','шифр и номер позиции норматива'):out.setdefault('code',i)
        elif h in ('наименование работ','наименование работ и затрат','наименование материалов','наименование и характеристика','наименование','наименование затрат','наименование позиции','описание','позиция сметы','работы','наименование ресурса'):out.setdefault('description',i)
        elif h in ('ед изм','единица измерения','единица','ед','ед измерения'):out.setdefault('unit',i)
        elif h in ('количество','кол во','объем','объём','количество единиц'):out.setdefault('qty',i)
        elif h in ('цена за единицу','цена ед','цена единицы','стоимость единицы','цена за ед','единичная цена','цена'):out.setdefault('unit_price',i)
        elif h in ('итого','всего','сумма','стоимость всего','стоимость руб','сумма руб','итоговая стоимость','стоимость позиции','стоимость работ всего','итого по позиции','всего стоимость','стоимость всего руб','общая стоимость','всего руб','итог'):out.setdefault('total',i)
    return out
def make_item(desc,locator,qty=None,unit='',unit_price=None,total=None,basis='',raw='',code=''):
    if re.match(r'^\s*(итого|всего|subtotal|total|в том числе|накладные расходы|сметная прибыль)',desc,re.I):return None
    info=classify_line(desc,code)
    if not info:return None
    eligible=info['decision']=='match'
    if total is None and qty is not None and qty>0 and unit_price is not None and unit_price>=0:
        total=float((Decimal(str(qty))*Decimal(str(unit_price))).quantize(Decimal('0.01'),rounding=ROUND_HALF_UP));basis='расчет: количество × цена единицы'
    if total is not None and total<0:eligible=False
    return {'locator':locator,'excerpt':desc[:2500],'raw':raw[:2500],'quantity_value':qty,'unit':unit,'unit_price':unit_price,'amount':total,'amount_basis':basis or ('не указана' if total is None else 'явная сумма'),'eligible':eligible,**info}
def extract_archive(filename,raw):
    candidates=[];inventory=[];seen=set();budget=0;entry_count=0;unsupported=[]
    def walk(data,where,depth=0):
        nonlocal budget,entry_count
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            for info in z.infolist():
                if info.is_dir():continue
                entry_count+=1
                budget+=info.file_size
                if entry_count>500 or budget>250*1024*1024:raise ValueError("Архив слишком большой после распаковки.")
                name=info.filename.replace('\\','/');p=Path(name)
                if p.is_absolute() or '..' in p.parts:raise ValueError("Недопустимый путь внутри ZIP.")
                ext=p.suffix.lower();loc=where+'/'+name;inventory.append(loc)
                if info.flag_bits&1:unsupported.append(loc);continue
                if ext=='.zip':
                    if depth<2:walk(z.read(info),loc,depth+1)
                    else:unsupported.append(loc)
                    continue
                low=p.name.lower()
                if re.search(r'нмц[кд]?|проект.*контракт|протокол|колористическ|требовани|егрн|конъюнктурн',low):continue
                if ext not in ('.xlsx','.csv','.tsv','.txt','.pdf','.zip'):
                    if re.search(r'смета|сметн|лср',low):unsupported.append(loc)
                    continue
                # A true printed local estimate can be named only as an appendix. Probe all XLSX
                # using validated headers and inventory; PDF/CSV only if expressly named as a local estimate.
                data=z.read(info)
                sha=hashlib.sha256(data).hexdigest()
                if sha in seen:continue
                seen.add(sha)
                if ext=='.xlsx':
                    r=analyze_special(data,lambda records,layouts,sheets:layout_report(records,layouts,sheets,ANALYSIS_PROTOCOL_VERSION,loc,now()))
                    if r is not None:candidates.append(r);continue
                if re.search(r'смета|сметн|лср|локальн',low):
                    candidates.append(extract_estimate(loc,data))
    walk(raw,filename)
    if not candidates:return dict(protocol=ANALYSIS_PROTOCOL_VERSION,document=filename,decision="Требует проверки",rows=[],groups={},total=None,model_candidates=[],warnings=["В архиве не найдена читаемая локальная смета. Расчёт НМЦК не заменяет смету."]+(["Есть неподдерживаемые/закрытые вложения."] if unsupported else []),archive_inventory=inventory,analyzed_at=now())
    if len(candidates)==1:
        r=candidates[0];r['archive_inventory']=inventory;r['source_estimates']=[r['document']]
        if unsupported:r['warnings'].append("Часть потенциальных вложений не прочитана: "+", ".join(unsupported[:12]))
        return r
    rows=[]
    for r in candidates:
        for x in r.get('rows',[]):rows.append(dict(x,locator=r['document']+' / '+x['locator']))
    return dict(protocol=ANALYSIS_PROTOCOL_VERSION,document=filename,decision="Подходит по смете" if any(r['decision']=="Подходит по смете" for r in candidates) else "Требует проверки",rows=rows,groups={},total=None,source_estimates=[r['document'] for r in candidates],document_reports=[{k:v for k,v in r.items() if k not in ('rows','review_evidence')} for r in candidates],warnings=["Найдено несколько смет. Не суммируем без проверки, что это разные действующие разделы, а не редакции."],archive_inventory=inventory,model_candidates=[x['locator'] for x in rows if x.get('decision')=='review'],analyzed_at=now())
def extract_estimate(filename,raw):
    ext=Path(filename).suffix.lower();rows=[];warnings=[];tables=0
    if ext=='.zip':return extract_archive(filename,raw)
    if ext=='.xlsx':
        specialized=analyze_special(raw,lambda records,layouts,sheets:layout_report(records,layouts,sheets,ANALYSIS_PROTOCOL_VERSION,filename,now()))
        if specialized is not None:return specialized
    if ext in ('.xlsx','.csv','.tsv'):
        sheets=parse_workbook(raw,filename)
        for sheet,values in sheets.items():
            mp={};header_line=-1
            for i,r in enumerate(values,1):
                candidate=estimate_column_map(r)
                if 'description' in candidate and (('total' in candidate) or ('qty' in candidate) or ('unit_price' in candidate)):
                    mp=candidate;header_line=i;tables+=1;continue
                if mp and i>header_line:
                    v=lambda k:val(r[mp[k]]) if k in mp and mp[k]<len(r) else ''
                    desc=v('description')
                    # The amount column used is explicit; don't sum bare "стоимость"/ambiguous totals.
                    unit=v('unit');qty=decimal_qty(v('qty'));up=rub(v('unit_price'));total=rub(v('total'))
                    item=make_item(desc,f'{sheet}, строка {i}',qty,unit,up,total,'столбец «итого/всего»' if total is not None else '', ' | '.join(val(x) for x in r),v('code'))
                    if item and (qty is not None or up is not None or total is not None or v('code') or item['decision']=='review'):
                        if item['decision']=='review':
                            item['context']=[{'locator':f'{sheet}, строка {j+1}','text':' | '.join(val(x) for x in values[j])[:1200]} for j in range(max(header_line,i-3),min(len(values),i+2)) if j!=i-1]
                        rows.append(item)
                else:
                    line=' | '.join(val(x) for x in r if val(x))
                    item=make_item(line,f'{sheet}, строка {i}')
                    if item:rows.append(item)
        if not tables:warnings.append('Однозначные столбцы сметы не распознаны. Суммы не вычислены из произвольных чисел.')
    else:
        pages=[]
        if ext=='.pdf':
            try:
                from pypdf import PdfReader
            except ImportError:raise ValueError('Установите pypdf из requirements.txt.')
            pdf=PdfReader(io.BytesIO(raw))
            if len(pdf.pages)>400:raise ValueError('Для локального анализа разделите PDF до 400 страниц.')
            pages=[(f'стр. {i+1}',p.extract_text() or '') for i,p in enumerate(pdf.pages)]
            if not any(t.strip() for _,t in pages):warnings.append('PDF без извлекаемого текста; нужен OCR. Не считать, что позиций нет.')
            else:warnings.append('PDF: таблицы со сложной версткой требуют проверки; цены берем только из явно подписанных строк.')
        elif ext=='.txt':
            try:txt=raw.decode('utf-8-sig')
            except UnicodeDecodeError:txt=raw.decode('cp1251')
            pages=[('текст',txt)]
        else:raise ValueError('Смета: XLSX, CSV, TSV, TXT или текстовый PDF.')
        for name,text in pages:
            lines=text.splitlines()
            for i,line in enumerate(lines,1):
                q=re.search(r'(\d+(?:[.,]\d+)?)\s*(шт\.?|м²|м2|кв\.?\s*м\.?|компл\.?)',line,re.I)
                a=re.search(r'(?:стоимость всего|итого по позиции|итого|сумма позиции|сумма)\s*[:=]?\s*([0-9][0-9 \u00a0]*(?:[.,][0-9]{1,2})?)\s*(?:₽|руб(?:\.|лей)?)',line,re.I)
                u=re.search(r'(?:цена за единицу|цена за ед\.?|цена единицы)\s*[:=]?\s*([0-9][0-9 \u00a0]*(?:[.,][0-9]{1,2})?)\s*(?:₽|руб(?:\.|лей)?)',line,re.I)
                item=make_item(line,f'{name}, строка {i}',decimal_qty(q[1]) if q else None,q[2] if q else '',rub(u[1]) if u else None,rub(a[1]) if a else None,'явно указанная сумма позиции' if a else '')
                if item:
                    if item['decision']=='review':item['context']=[{'locator':f'{name}, строка {j+1}','text':lines[j][:1200]} for j in range(max(0,i-3),min(len(lines),i+2)) if j!=i-1]
                    rows.append(item)
    # Duplicates/subtotals uncertain: flag exact repeated content+quantity+price as review; don't assume sums additive.
    seen=set();groups={};product_groups={};work_groups={};categories={};counted=0
    for item in rows:
        key=(norm(item['excerpt']),item['quantity_value'],item['unit'],item['unit_price'],item['amount'])
        if key in seen:item['eligible']=False;item['status']='Повторяющаяся формулировка — сверить дубль'
        seen.add(key)
        if item['eligible'] and item['amount'] is not None:
            k=item['products'][0]+' · '+item['materials'][0];groups[k]=groups.get(k,Decimal(0))+Decimal(str(item['amount'])); bucket=work_groups if item['cost_kind']=='work' else product_groups;bucket[k]=bucket.get(k,Decimal(0))+Decimal(str(item['amount']));counted+=1
            cat=item['category'];categories.setdefault(cat,{'products':0.0,'works':0.0,'positions':0});categories[cat]['works' if item['cost_kind']=='work' else 'products']+=item['amount'];categories[cat]['positions']+=1
    overlap=set(product_groups)&set(work_groups)
    if overlap:
        for k in overlap:groups[k]=product_groups[k]
        warnings.append('Для одинаковой категории изделие и монтаж могут пересекаться по сметной стоимости. В сводке оставлена стоимость изделий; работы показаны отдельно, без повторного суммирования.')
    if any(not x['eligible'] for x in rows):warnings.append('Смешанные, неясные и повторяющиеся строки не суммируются; оставлены для сверки.')
    if any(x['amount'] is None for x in rows):warnings.append('Есть позиции без явно определённой стоимости.')
    if not rows:warnings.append('Целевые позиции в извлечённом тексте не найдены; это не подтверждает их отсутствие во всей документации.')
    decision='Подходит по смете' if any(x['decision']=='match' for x in rows) else 'Требует проверки' if any(x['decision']=='review' for x in rows) or not tables else 'Не подходит по документу'
    return {'decision':decision,'categories':categories,'model_candidates':[x['locator'] for x in rows if x['decision']=='review'],'review_evidence':[{'locator':x['locator'],'text':x['excerpt'],'codes':x['codes'],'context':x.get('context',[]),'reason':x['status']} for x in rows if x['decision']=='review'],'product_groups':{k:float(v) for k,v in product_groups.items()},'work_groups':{k:float(v) for k,v in work_groups.items()},'protocol':ANALYSIS_PROTOCOL_VERSION,'document':filename,'rows':rows,'groups':{k:float(v) for k,v in groups.items()},'total':float(sum(groups.values(),Decimal(0))) if counted else None,'counted':counted,'unpriced':sum(x['amount'] is None for x in rows),'review':sum(not x['eligible'] for x in rows),'warnings':warnings,'analyzed_at':now()}
def upload_estimate(path,body):
    raw,filename=decode(body);i=int(body['id'])
    if Path(filename).suffix.lower() not in ('.xlsx','.csv','.tsv','.txt','.pdf','.zip'):raise ValueError('Поддерживаются ZIP, XLSX, CSV, TSV, TXT, PDF.')
    if not raw:raise ValueError('Пустой документ')
    sha=hashlib.sha256(raw).hexdigest()
    with connection(path) as c:
        if not c.execute('SELECT 1 FROM tenders WHERE id=?',(i,)).fetchone():raise ValueError('Тендер не найден')
        c.execute('INSERT OR IGNORE INTO estimate_documents(tender_id,filename,sha,content,uploaded_at) VALUES(?,?,?,?,?)',(i,filename,sha,raw,now()))
        doc=c.execute('SELECT id FROM estimate_documents WHERE tender_id=? AND sha=?',(i,sha)).fetchone()[0]
        # Upload does not analyse a tender. User must explicitly select and press Analyse.
        c.execute("INSERT INTO tender_analysis(tender_id,document_id,status,report,checked_at) VALUES(?,?, 'Документ загружен','{}','') ON CONFLICT(tender_id) DO UPDATE SET document_id=excluded.document_id,status='Документ загружен',report='{}',checked_at=''",(i,doc))
    return {'document_id':doc,'filename':filename}
def commercial_gate(report,rules=None):
    rules={**DEFAULT_RULES,**(rules or {})}
    minimum=max(0,float(rules.get("profile_min",300000)))
    materials=set(rules["materials"])-{"Дерево","Дерево-алюминий"}
    rows=report.get("rows",[])
    eligible=[x for x in rows if x.get("eligible") and len(x.get("materials",[]))==1 and x["materials"][0] in materials]
    products=[x for x in eligible if x.get("cost_kind")=="product"]
    amount=sum(x["amount"] for x in products if x.get("amount") is not None)
    matched_groups={x.get("category") or str(x.get("products")) for x in products}
    unresolved=any(x.get("decision")=="review" and (set(x.get("materials",[]))&materials or "Не определён" in x.get("materials",[])) for x in rows)
    incomplete=unresolved or any(x.get("amount") is None for x in products) or any(x.get("cost_kind") in ("assembly","work") and (x.get("category") or str(x.get("products"))) not in matched_groups for x in eligible)
    if report.get("document_reports") or report.get("decision")=="Требует проверки":status="Требует проверки"
    elif amount>=minimum and products and amount>0:status="Подходит · от порога"
    elif incomplete or (eligible and not products):status="Требует проверки цены изделий"
    elif eligible:status="Не подходит · ниже порога"
    elif rows and any(x.get("eligible") for x in rows):status="Не подходит · исключённый материал"
    else:status="Не подходит по документу" if report.get("decision")=="Не подходит по документу" else "Требует проверки"
    report.update(commercial_decision=status,profile_min=minimum,profile_product_total=round(amount,2) if products else None,profile_materials=sorted(materials))
    return status
def analyse_selected(path,ids):
    ids=list(dict.fromkeys(int(i) for i in ids))
    if not ids:raise ValueError('Выберите тендеры галочками')
    if len(ids)>100:raise ValueError('Выберите до 100 тендеров за один запуск')
    results=[]
    for i in ids:
        with connection(path) as c:
            t=c.execute('SELECT id,title FROM tenders WHERE id=?',(i,)).fetchone()
            if not t:results.append({'id':i,'status':'Тендер не найден'});continue
            rule_row=c.execute("SELECT value FROM settings WHERE key='rules'").fetchone();rules=json.loads(rule_row[0]) if rule_row else {}
            doc=c.execute('SELECT d.* FROM estimate_documents d LEFT JOIN tender_analysis a ON a.document_id=d.id WHERE d.tender_id=? ORDER BY CASE WHEN a.tender_id=d.tender_id THEN 0 ELSE 1 END,d.id DESC LIMIT 1',(i,)).fetchone()
        if not doc:
            status='Требуется смета';report={'protocol':ANALYSIS_PROTOCOL_VERSION,'warnings':['Документы не загружены; API не подключён.'],'rows':[],'groups':{},'total':None}
            docid=None
        else:
            docid=doc['id']
            try:
                report=extract_estimate(doc['filename'],doc['content']);status=commercial_gate(report,rules)
            except Exception as e:
                report={'protocol':ANALYSIS_PROTOCOL_VERSION,'document':doc['filename'],'warnings':[str(e)],'rows':[],'groups':{},'total':None};status='Ошибка разбора'
        with connection(path) as c:
            c.execute('INSERT INTO tender_analysis(tender_id,document_id,status,report,checked_at) VALUES(?,?,?,?,?) ON CONFLICT(tender_id) DO UPDATE SET document_id=excluded.document_id,status=excluded.status,report=excluded.report,checked_at=excluded.checked_at',(i,docid,status,json.dumps(report,ensure_ascii=False),now()))
        results.append({'id':i,'title':t['title'],'status':status,'report':report})
    return {'results':results,'count':len(results)}
def analysis_detail(path,id):
    with connection(path) as c:
        t=c.execute('SELECT id,title,number,nmck,source,deadline FROM tenders WHERE id=?',(id,)).fetchone()
        if not t:raise ValueError('Тендер не найден')
        a=c.execute('SELECT * FROM tender_analysis WHERE tender_id=?',(id,)).fetchone()
        docs=[dict(x) for x in c.execute('SELECT id,filename,uploaded_at FROM estimate_documents WHERE tender_id=? ORDER BY id DESC',(id,))]
        return {'tender':dict(t),'status':a['status'] if a else 'Не анализировался','report':json.loads(a['report']) if a else {},'documents':docs,'protocol':ANALYSIS_PROTOCOL}
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def reply(self,obj,status=200,html=False):
        data=obj if html else json.dumps(obj,ensure_ascii=False).encode()
        self.send_response(status);self.send_header('Content-Type','text/html; charset=utf-8' if html else 'application/json; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer');self.end_headers();self.wfile.write(data)
    def trusted(self):
        host=self.headers.get('Host','').split(':')[0];origin=self.headers.get('Origin')
        if host not in ('127.0.0.1','localhost'):raise ValueError('Только локальный доступ')
        if origin and urllib.parse.urlsplit(origin).hostname not in ('127.0.0.1','localhost'):raise ValueError('Неверный источник запроса')
    def do_GET(self):
        try:
            self.trusted();u=urllib.parse.urlsplit(self.path);q={k:v[-1] for k,v in urllib.parse.parse_qs(u.query).items()}
            if u.path=='/':return self.reply((ROOT/'index.html').read_bytes(),html=True)
            if u.path=='/api/overview':return self.reply(overview(self.server.db))
            if u.path=='/api/list':return self.reply(query_rows(self.server.db,q))
            if u.path=='/api/detail':return self.reply(detail(self.server.db,int(q['id'])))
            if u.path=='/api/contractor':
                with connection(self.server.db) as c:return self.reply(registry.details(c,q['inn']))
            if u.path=='/api/registry/export':
                if q.get('funnel') not in ('opportunities','contractors'):raise ValueError('Выберите реестр')
                with connection(self.server.db) as c:data=registry.workbook(c,q)
                self.send_response(200);self.send_header('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
                self.send_header('Content-Disposition','attachment; filename="'+q['funnel']+'-44fz.xlsx"');self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(data);return
            if u.path=='/api/analysis':return self.reply(analysis_detail(self.server.db,int(q['id'])))
            if u.path=='/api/rules':
                with connection(self.server.db) as c:x=c.execute("SELECT value FROM settings WHERE key='rules'").fetchone()
                return self.reply({**DEFAULT_RULES,**(json.loads(x[0]) if x else {}),'materials':[m for m in (json.loads(x[0]).get('materials',DEFAULT_RULES['materials']) if x else DEFAULT_RULES['materials']) if m not in ('Дерево','Дерево-алюминий')]})
            self.reply({'error':'Не найдено'},404)
        except Exception as e:self.reply({'error':str(e)},400)
    def do_POST(self):
        try:
            self.trusted()
            if not self.headers.get('Content-Type','').startswith('application/json'):raise ValueError('Ожидается JSON')
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=LIMIT*2:raise ValueError('Слишком большой запрос')
            b=json.loads(self.rfile.read(n));path=self.server.db
            if self.path in ('/api/import/preview','/api/import/commit'):
                raw,fn,sheet,heads,mp,idx,rows,sheets,kind=inspect_upload(b)
                excluded={};cutoff=''
                if kind=='watch':
                    rows,excluded,cutoff=watch_filter(rows,b.get('cutoff') or None)
                report=analyze(rows,kind);report['excluded']=excluded;report['cutoff']=cutoff
                if self.path.endswith('preview'):return self.reply({'sheet':sheet,'sheets':sheets,'headers':heads,'mapping':mp,'header':idx,'fields':TITLES,'sample':rows[:5],'report':report})
                result=do_import(path,raw,fn,sheet,mp,rows,b.get('destination','fz'),bool(b.get('reserve')),b.get('label',''));result['excluded']=excluded;result['cutoff']=cutoff
                return self.reply(result)
            if self.path=='/api/registry/import':
                with connection(path) as c:
                    c.execute('BEGIN IMMEDIATE')
                    stats=registry.import_data(c,b.get('payload',b),add_company)
                    if b.get('preview'):c.rollback()
                return self.reply(stats)
            if self.path=='/api/lead/edit':return self.reply(edit(path,b))
            if self.path=='/api/estimate/upload':return self.reply(upload_estimate(path,b))
            if self.path=='/api/analysis/run':return self.reply(analyse_selected(path,b.get('ids',[])))
            if self.path=='/api/estimate':
                rows=classify(val(b.get('text'))[:2_000_000])
                if b.get('id'):
                    with connection(path) as c:c.execute('UPDATE tenders SET estimate=? WHERE id=?',(json.dumps(rows,ensure_ascii=False),int(b['id'])))
                return self.reply({'rows':rows})
            if self.path=='/api/rules':
                r={**DEFAULT_RULES,**b};r['interval']=max(1,min(30,int(r['interval'])));r['profile_min']=max(0,min(100_000_000_000,float(r['profile_min'])));r['materials']=[m for m in r['materials'] if m not in ('Дерево','Дерево-алюминий')]
                with connection(path) as c:c.execute("INSERT INTO settings VALUES('rules',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",(json.dumps(r,ensure_ascii=False),))
                return self.reply(r)
            if self.path=='/api/watch/add':
                n=re.sub(r'\D','',val(b.get('number')));title=val(b.get('title'))
                if len(n) not in (11,19) or not title:raise ValueError('Укажи номер и название тендера')
                with connection(path) as c:c.execute('INSERT OR IGNORE INTO tenders(identity,number,lot,law,title,customer,watch,deadline,next_check,result) VALUES(?,?,?,?,?,?,?,?,?,?)',('number:'+n+':1',n,'1',law_of({'number':n}),title,val(b.get('customer')),1,val(b.get('deadline')),val(b.get('deadline')),'Добавлен вручную, требуется проверка'))
                return self.reply({'ok':True})
            self.reply({'error':'Не найдено'},404)
        except Exception as e:self.reply({'error':str(e)},400)
def load_private_registry_seed(path):
    # A user-private sidecar shipped with the update. Never overwrite the database.
    for seed in ROOT.glob('verified-registry-*.json'):
        raw=seed.read_bytes();key='verified_seed:'+hashlib.sha256(raw).hexdigest()
        try:
            with connection(path) as c:
                c.execute('BEGIN IMMEDIATE')
                if c.execute('SELECT 1 FROM settings WHERE key=?',(key,)).fetchone():continue
                result=registry.import_data(c,json.loads(raw.decode('utf-8-sig')),add_company)
                c.execute('INSERT INTO settings(key,value) VALUES(?,?)',(key,'imported'))
                print('Проверенная база:',seed.name,'·',result['records'],'закупок; новых',result['new_contracts'],flush=True)
        except Exception as exc:
            print('Не удалось импортировать',seed.name,':',exc,'— данные не изменены; используйте импорт JSON.',flush=True)
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--db',type=Path,default=ROOT/'data'/'cold-crm.sqlite');parser.add_argument('--port',type=int,default=15184);parser.add_argument('--no-browser',action='store_true');args=parser.parse_args()
    init(args.db);load_private_registry_seed(args.db);server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler);server.db=args.db;url='http://127.0.0.1:'+str(args.port)
    print('CRM:',url,'\nБаза данных:',args.db,'\nДля завершения: Ctrl+C',flush=True)
    if not args.no_browser:webbrowser.open(url)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
if __name__=='__main__':main()
