"""Regression tests with synthetic identifiers only; actual source data is not in this repo."""
import io,json,tempfile,threading,unittest,urllib.request
from pathlib import Path
from openpyxl import load_workbook
import app
from contractor_registry import classify

class RegistryTest(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory()
  self.db=Path(self.tmp.name)/'db.sqlite'
  app.init(self.db)
 def tearDown(self):self.tmp.cleanup()
 def r(self,num,**kwargs):
  return dict(number=f'{num:019}',law='44-ФЗ',company='ООО Демо',inn='0000000000',
    phone='+7 000 000 00 00',title='Текущий ремонт',contract_number=f'{num+100:019}',
    contract_date='2026-11-20',contract_end='2099-01-01',period='Условия контракта',amount=1_000_000,
    product_amount=400000,summary='10 алюминиевых окон',evidence='ЛСР строка 1',source='https://example.invalid/tender',
    company_source='https://example.invalid/company',checked='2026-12-22',revenue=5000000,revenue_year=2025,revenue_source='https://example.invalid/revenue',**kwargs)
 def row(self,num,**kwargs):
  r=self.r(num);r.update(kwargs);return r
 def imp(self,rows,monitoring=None):
  with app.connection(self.db) as c:
   return app.registry.import_data(c,dict(records=rows,monitoring=monitoring or [],verified_at='2026-12-22'),app.add_company)
 def test_gate(self):
  self.assertEqual(classify('2026-12-31',False,500000,today='2026-12-22'),'archive')
  self.assertEqual(classify('2027-01-01',False,500000,today='2026-12-22'),'active')
  self.assertEqual(classify('',True,500000,today='2026-12-22'),'active')
  self.assertEqual(classify('',True,500000,today='2027-01-01'),'review')
  self.assertEqual(classify('2027-01-01',False,500000,today='2027-01-01'),'archive')
  self.assertEqual(classify('2099-01-01',False,None,contract_status='Исполнен'),'archive')
  self.assertEqual(classify('2099-01-01',False,299999),'archive')
 def test_migration_and_replay(self):
  with app.connection(self.db) as c:
   cid=app.add_company(c,{'company':'ООО Демо','inn':'0000000000','phone':'8 000 000 00 00'})
   lead=c.execute("INSERT INTO leads(company_id,funnel,note) VALUES(?,'fz','Старые заметки')",(cid,)).lastrowid
  app.edit(self.db,{'id':lead,'status':'Перезвонить','note':'Старые заметки','log':True})
  a=self.row(1);b=self.row(2,contract_end='2026-12-31');d=self.row(3,inn='0000000001',company='ООО Архив',contract_end='',product_amount=None,status='Исполнен',completion_date='2026-11-01')
  self.assertEqual(self.imp([a,b,d])['new_contracts'],3)
  self.assertEqual(self.imp([a,b,d])['new_contracts'],0)
  overview=app.overview(self.db)['registry']
  self.assertEqual(overview['active'],1);self.assertEqual(overview['archive'],2);self.assertEqual(overview['total_companies'],2)
  x=app.query_rows(self.db,{'funnel':'opportunities','view':'active'})['rows'][0]
  self.assertEqual(x['note'],'Старые заметки');self.assertEqual(x['phone'],'+7 000 000 00 00')
  self.assertEqual(len(app.detail(self.db,lead)['history']),1)
  self.assertEqual(app.query_rows(self.db,{'funnel':'opportunities','view':'callback'})['total'],1)
  self.assertEqual(app.query_rows(self.db,{'funnel':'fz'})['total'],0)
  self.assertEqual(app.query_rows(self.db,{'funnel':'opportunities','view':'archive'})['total'],2)
  with app.connection(self.db) as c:
   self.assertEqual(app.registry.details(c,'0000000001')['wins'][0]['completion_date'],'2026-11-01')
 def test_monitoring_longitudinal(self):
  self.imp([self.row(1)])
  m={'inn':'0000000000','checked_at':'2027-01-05','complete':True,'results':[{'number':f'{2:019}','outcome':'lost','title':'Демо второй','date':'2027-01-04','source':'https://example.invalid/result'}]}
  self.imp([], [m]);x=app.query_rows(self.db,{'funnel':'contractors'})['rows'][0]
  self.assertEqual(x['confirmed_wins'],1);self.assertEqual(x['confirmed_losses'],1);self.assertEqual(x['next_monitor'],'2027-01-19')
  self.imp([], [{**m,'checked_at':'2027-01-20','complete':False}])
  self.assertEqual(app.query_rows(self.db,{'funnel':'contractors'})['rows'][0]['next_monitor'],'2027-01-19')
  self.imp([], [{**m,'checked_at':'2027-01-01','results':[{**m['results'][0],'outcome':'pending'}]}])
  self.assertEqual(app.query_rows(self.db,{'funnel':'contractors'})['rows'][0]['confirmed_losses'],1)
 def test_http_and_excel(self):
  server=app.ThreadingHTTPServer(('127.0.0.1',0),app.Handler);server.db=self.db
  t=threading.Thread(target=server.serve_forever,daemon=True);t.start();url=f'http://127.0.0.1:{server.server_port}'
  try:
   def post(payload):
    req=urllib.request.Request(url+'/api/registry/import',data=json.dumps(payload).encode(),headers={'Content-Type':'application/json'})
    return json.load(urllib.request.urlopen(req))
   payload={'records':[self.row(1)]}
   self.assertEqual(post({'payload':payload,'preview':True})['active'],1)
   self.assertEqual(json.load(urllib.request.urlopen(url+'/api/list?funnel=opportunities'))['total'],0)
   self.assertEqual(post({'payload':payload})['new_contracts'],1)
   self.assertEqual(json.load(urllib.request.urlopen(url+'/api/list?funnel=opportunities'))['total'],1)
   self.assertIn('Подтверждённая база',urllib.request.urlopen(url).read().decode())
   raw=urllib.request.urlopen(url+'/api/registry/export?funnel=opportunities&view=active').read()
   w=load_workbook(io.BytesIO(raw));self.assertEqual(w.active.max_row,2);self.assertEqual(w.active['B2'].value,'0000000000');self.assertEqual(w.active['N2'].value,400000)
   self.assertEqual(w.active.freeze_panes,'C2')
  finally:server.shutdown();server.server_close();t.join()

if __name__=='__main__':unittest.main()
