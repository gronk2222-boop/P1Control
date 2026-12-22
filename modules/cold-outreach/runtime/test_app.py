import base64, io, json, pathlib, sqlite3, tempfile, threading, urllib.request, unittest, zipfile
from openpyxl import Workbook
import app
def workbook(rows):
 w=Workbook();s=w.active
 for r in rows:s.append(r)
 b=io.BytesIO();w.save(b);return b.getvalue()
class TestCRM(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.db=pathlib.Path(self.tmp.name)/'test.sqlite';app.init(self.db)
 def tearDown(self):self.tmp.cleanup()
 def payload(self,rows,dest='fz',name='demo.xlsx'):
  return {'file':base64.b64encode(workbook(rows)).decode(),'filename':name,'destination':dest}
 def import_rows(self,body):
  raw,fn,sh,heads,mp,idx,rows,sheets,kind=app.inspect_upload(body)
  return app.do_import(self.db,raw,fn,sh,mp,rows,body['destination'],body.get('reserve',False),body.get('label',''))
 def test_import(self):
  # All rows/numbers invented, no valid contact identifiers.
  h=['Название','Ссылка на ЕИС','Название победителя','ИНН победителя','Телефон','НМЦ','Сроки оказания услуг с______ по _______','Дата публикации']
  b=self.payload([h,['Демо окно','https://example.invalid/?regNumber=0000000000000000001','ООО Демо','0000000000','','100000','учебный',app.date.today().isoformat()],['Демо дверь','https://example.invalid/?regNumber=0000000000000000002','ООО Демо','0000000000','','200000','учебный',app.date.today().isoformat()],['Ожидание','https://example.invalid/?regNumber=0000000000000000003','Контракт в процессе заключения','','','300000','учебный',app.date.today().isoformat()],['Другая процедура','https://example.invalid/?searchString=00000000004','ООО Демо2','0000000001','','400000','учебный',app.date.today().isoformat()]])
  r=self.import_rows(b);self.assertEqual(r['tenders'],4);self.assertEqual(r['without_winner'],1);self.assertEqual(r['new_leads'],2);self.assertEqual(app.query_rows(self.db,{'funnel':'fz'})['total'],1);self.assertEqual(app.query_rows(self.db,{'funnel':'watch'})['total'],1);self.assertEqual(app.query_rows(self.db,{'funnel':'other:223'})['total'],1)
  c=app.query_rows(self.db,{'funnel':'fz'})['rows'][0];app.edit(self.db,{'id':c['lead_id'],'status':'Перезвонить','note':'demo','log':True})
  self.assertTrue(self.import_rows(b)['already_imported']);self.assertEqual(app.detail(self.db,c['lead_id'])['note'],'demo');self.assertEqual(len(app.detail(self.db,c['lead_id'])['history']),1)
  b2=self.payload([h,['Демо другое окно','https://example.invalid/?regNumber=0000000000000000005','ООО Демо','0000000000','','100000','учебный',app.date.today().isoformat()]]);self.assertEqual(self.import_rows(b2)['new_leads'],0);self.assertEqual(app.detail(self.db,c['lead_id'])['status'],'Перезвонить');self.assertEqual(len(app.detail(self.db,c['lead_id'])['tenders']),3)
  self.assertEqual(len(app.classify('Поставка дверей алюминиевых 4 шт.\nДемонтаж окон 3 шт.')),2)
 def test_company(self):
  b=self.payload([['Компания / бренд','ИНН из источника','Телефон (опубликованный)','Основной email для согласования КП','Источник контакта'],['Демо ИЖС','',None,'demo@example.invalid','https://example.invalid']],dest='izhs')
  r=self.import_rows(b);self.assertEqual(r['new_leads'],1);self.assertEqual(app.query_rows(self.db,{'funnel':'izhs','q':'ДЕМО'})['total'],1)
 def test_hyperlinks_and_window(self):
  w=Workbook();ws=w.active;ws.append(['Название','Ссылка на ЕИС','Дата публикации','Название победителя'])
  today=app.date.today().isoformat()
  ws.append(['Демо окна','ЕИС',today,''])
  ws['B2'].hyperlink='https://zakupki.kontur.ru/api/redirect?url=https%3A%2F%2Fzakupki.gov.ru%2Fepz%2Forder%2Fnotice%2Fea20%2Fview%2Fcommon-info.html%3FregNumber%3D0000000000000000001&token=dummy-test-token&metrics.NotificationNumber=0000000000000000001&metrics.PurchaseStatus=Подача+заявок'
  ws.append(['Архив','', '2000-01-01',''])
  b=io.BytesIO();w.save(b)
  sheets=app.parse_workbook(b.getvalue(),'demo.xlsx');h,mp,idx,rows=app.layout(sheets['Sheet'],'watch')
  self.assertEqual(rows[0]['number'],'0000000000000000001')
  self.assertEqual(rows[0]['status'],'Подача заявок');self.assertNotIn('token=',rows[0]['source'])
  filtered,excluded,_=app.watch_filter(rows);self.assertEqual(len(filtered),1);self.assertEqual(excluded['Старше 3 месяцев'],1)
 def test_estimate_batch_and_bands(self):
  with app.connection(self.db) as c:
   for idx,amount in enumerate([1_000_000,9_999_999,10_000_000,29_999_999,30_000_000],1):
    c.execute("INSERT INTO tenders(identity,number,title,nmck,watch) VALUES(?,?,?,?,1)",(f'demo:{idx}',f'demo:{idx}',f'Demo tender {idx}',amount))
  self.assertEqual(app.query_rows(self.db,{'funnel':'watch','band':'1-10'})['total'],2)
  self.assertEqual(app.query_rows(self.db,{'funnel':'watch','band':'10-30'})['total'],2)
  self.assertEqual(app.query_rows(self.db,{'funnel':'watch','band':'30+'})['total'],1)
  data=workbook([['Наименование работ','Ед. изм.','Количество','Цена за единицу','Стоимость всего'],
    ['Поставка дверных блоков из алюминия','шт',2,10000,20000],
    ['Монтаж окон ПВХ','м2',4,3000,12000],
    ['Поставка дверей стальных','шт',3,5000,None],
    ['Поставка деревянных дверей','шт',1,6000,6000],
    ['Демонтаж дверей алюминиевых','шт',3,1000,3000],
    ['Поставка дверных блоков из алюминия','шт',2,10000,20000],
    ['Итого окна и двери','','','',76000],
    ['Поставка окон без материала','шт',5,None,None]])
  app.upload_estimate(self.db,{'id':1,'filename':'synthetic.xlsx','file':base64.b64encode(data).decode()})
  x=app.analyse_selected(self.db,[1,2])
  self.assertEqual(x['count'],2)
  report=x['results'][0]['report']
  self.assertEqual(report['groups']['Двери · Алюминий'],20000)
  self.assertEqual(report['groups']['Окна · ПВХ'],12000)
  self.assertEqual(report['groups']['Двери · Металл'],15000)
  self.assertEqual(report['groups']['Двери · Дерево'],6000)
  self.assertEqual(report['total'],53000)
  self.assertEqual(report['unpriced'],1)
  self.assertEqual(x['results'][1]['status'],'Требуется смета')
  with app.connection(self.db) as c:self.assertIsNone(c.execute('SELECT status FROM tender_analysis WHERE tender_id=3').fetchone())
  t=app.query_rows(self.db,{'funnel':'watch','band':'1-10'})['rows']
  self.assertTrue(any(r['analysis_total']==53000 for r in t))
  self.assertEqual(app.analysis_detail(self.db,1)['report']['total'],53000)
  txt=app.extract_estimate('demo.txt','Поставка окон ПВХ 4 м², сумма позиции 12000 руб.\nДемонтаж дверей алюминиевых 2 шт., сумма 3000 руб.'.encode())
  self.assertEqual(txt['total'],12000)
 def test_strict_codes_text_and_winner(self):
  with app.connection(self.db) as c:
   c.execute("INSERT INTO tenders(identity,number,title,nmck,watch) VALUES('winner','demo-winner','Выигранная закупка',1000000,0)")
  data=workbook([['Обоснование','Наименование работ','Ед. изм.','Количество','Цена за единицу','Стоимость всего'],
    ['ФСБЦ09.1.01.01-0050','Витраж из алюминиевого профиля без термовставки','м2',10,5000,50000],
    ['07.1.01.01-0002','ДПМ EI60 1300х2100 двупольная','шт',2,10000,20000],
    ['ГЭСН09-04-013-04','Установка противопожарных дверей','м2',4,1000,4000],
    ['09.4.03.05-1060','Поставка окон ПВХ','м2',2,10000,20000],
    ['','Демонтаж алюминиевых витражей','м2',10,100,1000],
    ['','Установка доводчика двери','шт',2,100,200],
    ['','Поставка алюминиевых витражей RAL 7024 с двустворчатой дверью EIS60 2000x2500','м2',5,1000,5000],
    ['','Монтаж жаростойкой изоляции трубопровода','м2',10,100,1000]])
  app.upload_estimate(self.db,{'id':1,'filename':'winner.xlsx','file':base64.b64encode(data).decode()})
  x=app.analyse_selected(self.db,[1])['results'][0]
  r=x['report'];self.assertEqual(x['status'],'Требует проверки цены изделий');self.assertEqual(r['total'],75000)
  self.assertEqual(r['rows'][0]['params']['thermal'],'Холодный')
  self.assertTrue(r['rows'][1]['params']['fire']);self.assertEqual(r['rows'][1]['params']['fire_rating'],['EI60'])
  self.assertEqual(r['rows'][2]['decision'],'review');self.assertEqual(r['rows'][3]['decision'],'review')
  self.assertEqual(r['rows'][4]['decision'],'excluded');self.assertEqual(r['rows'][5]['decision'],'excluded')
  self.assertEqual(r['rows'][6]['products'],['Витражи'])
  self.assertEqual(len(r['model_candidates']),2)
  n=app.extract_estimate('unrelated.xlsx',workbook([['Наименование','Количество','Итого'],['Демонтаж алюминиевых окон',5,3000],['Устройство дорожного покрытия',5,2000]]))
  self.assertEqual(n['decision'],'Не подходит по документу')
  self.assertEqual(app.extract_estimate('unknown.txt','Без текста сметы'.encode())['decision'],'Требует проверки')
 def test_expanded_categories(self):
  from estimate_rules import classify_line
  for text,code,category in [
    ('Поставка перегородки из ПВХ с дверным блоком','11.3.03.15-1048','ПВХ · Перегородки'),
    ('Устройство зенитных противопожарных фонарей из алюминия EIW60','','Противопожарные · Алюминий · Фонари'),
    ('Поставка алюминиевых противопожарных перегородок EI60','','Противопожарные · Алюминий · Перегородки'),
    ('Поставка технических дверей стальных','','Металл · Технические двери'),
    ('Поставка ДМП EI60','','Противопожарные · Металл · Двери')]:
   item=classify_line(text,code);self.assertEqual(item['category'],category);self.assertEqual(item['decision'],'match')
  self.assertIsNone(classify_line('Монтаж фонарей уличного освещения'))
  self.assertIsNone(classify_line('Монтаж перегородок из ГКЛ с металлическими стойками'))
  self.assertEqual(classify_line('Поставка пластиковых окон')['decision'],'review')
  self.assertEqual(classify_line('Поставка изделий','25.12.10.190')['decision'],'review')
 def test_real_layout_patterns_synthetic(self):
  # Form layout reproduced using invented values; no user procurement data in fixture.
  def grid(cells):
   row=[None]*16
   for k,v in cells.items():row[k-1]=v
   return row
  ter=workbook([
   grid({1:"№ п/п",2:"Шифр расценки и коды ресурсов",3:"Наименование работ и затрат",4:"Ед. изм.",5:"Кол-во единиц",11:"Стоимость в текущих ценах"}),
   grid({1:"Раздел: Замена деревянных дверей"}),
   grid({1:1,2:"10-01-039-3",3:"Установка блоков в дверных проемах (5 дверей)",4:"100 м2",5:.1}),
   grid({1:"1,1",2:"203-0205",3:"Дверные блоки",4:"м2",5:-10,11:-1000}),
   grid({1:"1,2",2:"203-8097",3:"Блоки дверные внутренние фанерованные шпоном",4:"м2",5:10,11:50000}),
   grid({7:55000,10:60000})])
  r=app.extract_estimate("demo.xlsx",ter);self.assertEqual(r["total"],60000);self.assertEqual(r["product_groups"]["Двери · Дерево"],50000)
  self.assertEqual(app.commercial_gate(r),"Не подходит · исключённый материал")
  grand=workbook([grid({1:"№ п/п",2:"Обоснование",3:"Наименование работ и затрат",8:"Единица измерения",9:"Количество",12:"Сметная стоимость, руб."}),
   grid({16:"всего в текущем уровне цен"}),
   grid({1:1,2:"ГЭСН09-04-012-01\nДемонтаж",3:"Установка металлических дверных блоков",8:"м2",11:12}),
   grid({3:"Всего по позиции",16:19999}),
   grid({1:2,2:"ГЭСН09-04-012-01",3:"Установка металлических дверных блоков",8:"м2",11:12}),
   grid({3:"Всего по позиции",16:30000}),
   grid({1:3,2:"ФСБЦ-07.1.01.03-0001",3:"Блок дверной стальной внутренний, площадь 2 м2, без доводчика",8:"м2",11:12,14:30000,16:360000}),
   grid({3:"Всего по позиции",16:360000})])
  z=io.BytesIO()
  with zipfile.ZipFile(z,"w") as a:
   a.writestr("Приложение к ООЗ.xlsx",grand);a.writestr("Расчет НМЦК.xlsx",workbook([["НМЦК",999999999]]))
  r=app.extract_estimate("demo.zip",z.getvalue());self.assertEqual(r["total"],390000);self.assertEqual(r["product_groups"]["Двери · Металл"],360000)
  self.assertEqual(app.commercial_gate(r),"Подходит · от порога")
  self.assertEqual(r["rows"][0]["decision"],"excluded")
  self.assertEqual(r["rows"][-1]["piece_count"],6)
  self.assertEqual(app.commercial_gate(r,{"profile_min":500000}),"Не подходит · ниже порога")
  sn=workbook([grid({1:"№ п/п",2:"Шифр стоимостного норматива и коды ресурсов",3:"Наименование работ и затрат",4:"Единица измерения",5:"Кол-во единиц",10:"ВСЕГО затрат, руб."}),
   grid({1:1,2:"1.11-3303-9-2/8",3:"Установка противопожарных металлических дверных блоков ДПМ-02-60",4:"10 шт.",5:.1}),grid({9:18000}),
   grid({1:2,2:"1.11-3303-9-2/8",3:"Установка противопожарных металлических дверных блоков ДПМ-02-60",4:"10 шт.",5:.1}),grid({9:18000})])
  r=app.extract_estimate("demo.xlsx",sn);self.assertEqual(r["total"],36000);self.assertEqual(len(r["rows"]),2);self.assertEqual(r["rows"][0]["normalized_quantity"],1)
  self.assertEqual(app.commercial_gate(r),"Требует проверки цены изделий")
 def test_http(self):
  srv=app.ThreadingHTTPServer(('127.0.0.1',0),app.Handler);srv.db=self.db
  thread=threading.Thread(target=srv.serve_forever,daemon=True);thread.start()
  try:
   base='http://127.0.0.1:'+str(srv.server_address[1])
   with urllib.request.urlopen(base+'/') as r:self.assertIn('Контакт'.encode(),r.read())
   with urllib.request.urlopen(base+'/api/overview') as r:self.assertEqual(json.load(r)['total_companies'],0)
   b=self.payload([['Компания / бренд','Контактный телефон'],['Фиктивная компания','']],dest='izhs')
   for route in ['preview','commit']:
    req=urllib.request.Request(base+'/api/import/'+route,data=json.dumps(b).encode(),headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req) as r:self.assertEqual(json.load(r).get('rows',json.loads('{}').get('rows')) if route=='commit' else 1,1)
   with urllib.request.urlopen(base+'/api/list?funnel=izhs') as r:self.assertEqual(json.load(r)['total'],1)
  finally:srv.shutdown();srv.server_close();thread.join()
if __name__=='__main__':unittest.main()
