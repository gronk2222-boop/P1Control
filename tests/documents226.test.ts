import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unzipSync,strFromU8} from 'fflate';
import {PDFDocument} from 'pdf-lib';
import {companyLetterheadFile} from '../lib/company-letterhead-file.ts';
import {billHtml,emptyBillParty,type GeneratedBill} from '../lib/billing-shared.ts';
import {excelFile} from '../lib/excel-export.ts';
import {accountingCsv,realizationRows} from '../lib/accounting-shared.ts';
import {excelDay,type Attendance} from '../lib/timesheet-shared.ts';

test('XLSX keeps money numeric and treats all customer input as text',async()=>{
 const orders=[{id:'1',title:'  =1+1',client:'00123 & <тест>',contract:1234.56,paid:1235,balance:-0.44,stage:'Заказ',revision:1}];
 const data=excelFile({title:'Реализация по ТД',rows:realizationRows(orders),money:[2,3,4],widths:[25,20,20,20,20,20]});
 const zip=unzipSync(new Uint8Array(await data.arrayBuffer()));
 const xml=strFromU8(zip['xl/worksheets/sheet1.xml']);
 assert.match(xml,/inlineStr.*  =1\+1/);
 assert.match(xml,/00123 &amp; &lt;тест&gt;/);
 assert.match(xml,/<v>-0.44<\/v>/);
 assert.doesNotMatch(xml,/<f[ >]/);
 assert.match(accountingCsv(orders),/"'  =1\+1"/);
 assert.throws(()=>excelFile({title:'x',rows:[[NaN]],widths:[1]}));
});

test('Timesheet XLSX handles 31 days, open shifts, planned time and absences',async()=>{
 const entry:Attendance={employeeId:'1',day:'2026-12-01',status:'working',start:'',end:'',nextDay:false,breakMinutes:0,minutes:450,revision:1,updatedAt:'',updatedBy:''};
 assert.equal(excelDay(entry),7.5);
 assert.equal(excelDay({...entry,planned:true,manualMinutes:480}),'П·8');
 assert.equal(excelDay({...entry,minutes:null}),'В смене');
 assert.equal(excelDay({...entry,status:'sick'}),'Б');
 assert.equal(excelDay({...entry,status:'absent'}),0);
 assert.equal(excelDay(),'');
 const blob=excelFile({title:'Табель',rows:[['ФИО',...Array.from({length:31},(_,i)=>i+1),'Итого, ч']],widths:Array(33).fill(10)});
 assert.match(strFromU8(unzipSync(new Uint8Array(await blob.arrayBuffer()))['xl/worksheets/sheet1.xml']),/ref="A1:AG1"/);
});

test('Invoice print preserves values, escapes markup and repeats the table heading',()=>{
 const party={...emptyBillParty(),name:'Тест & <А>',account:'0001'};
 const bill:GeneratedBill={id:'1',number:'1',date:'2026-12-16',due:'2026-12-19',orderId:'A',seller:party,buyer:party,
  lines:Array.from({length:80},()=>({name:'<script>тест</script>',unit:'шт',quantity:1,price:12200,sum:12200,vat:2200})),vatRate:'22',total:976000,vat:176000,note:'<img>',authorId:'',authorName:'Тест',createdAt:''};
 const html=billHtml(bill);
 assert.equal(html.split('<tr>').length-1,81);
 assert.doesNotMatch(html,/<script>|<img>/);
 assert.match(html,/Р\/с 0001/);
 assert.match(html,/НДС 22%: 1\s760,00/);
 assert.match(html,/table-header-group/);
});

test('PDF failures are retryable, identical requests share a file, changes regenerate and long addresses paginate',async t=>{
 let offline=true;
 t.mock.method(globalThis,'fetch',async (url:string)=>offline?new Response(null,{status:503}):new Response(readFileSync('public'+url)));
 const party={...emptyBillParty(),name:'Тест',address:'Москва'};
 await assert.rejects(companyLetterheadFile(party));
 offline=false;
 const first=companyLetterheadFile(party);
 assert.equal(first,companyLetterheadFile(party));
 const file=await first;
 assert.equal((await PDFDocument.load(await file.arrayBuffer())).getPageCount(),1);
 party.address='Длинный адрес '.repeat(240);
 const changed=await companyLetterheadFile(party);
 assert.notEqual(file,changed);
 assert.ok((await PDFDocument.load(await changed.arrayBuffer())).getPageCount()>1);
});
