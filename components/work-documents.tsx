'use client';
import {useMemo,useRef,useState} from 'react';
import {useWorkResource} from './use-work-resource';

import WorkContractArchive,{type ArchiveRow} from './work-contract-archive';
import WorkProfileDialog from './work-profile-dialog';
import WorkDepartments from './work-departments';
import {WorkDirectory} from './work-operations';
import {validateWorkAttachments} from '../lib/work-attachments';
import {clientId} from '../lib/client-id';
import {documentKinds,type RegisterDocument} from '../lib/document-register';
import {moscowDay} from '../lib/workflow-shared';
type StoredFile={id:string;name:string;record_id:string;created_at:string};
type ResponseData={files:StoredFile[];fileStorage?:boolean;documents:ArchiveRow[];canLegalTasks:boolean;fullDirectory:boolean;registerDocuments:RegisterDocument[];
 registerFiles:StoredFile[];history:{id:string;revision:number;status:string;comment:string}[];
 clients:{id:string;name:string;phone:string;email:string;address:string}[];
 parties:import('../lib/billing-shared').BillParty[];orders:{id:string;title:string;client:string}[];directory:import('../lib/operations-shared').DirectoryContact[];};
type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
const archiveKinds=new Set(['quotation','supply_contract','montage_contract','installation_contract','subcontract','appendix','addendum','contract_appendix','template','other_contract','nda','contract','invoice','completion_act']);
const contractKinds=Object.entries(documentKinds).filter(([id])=>archiveKinds.has(id));
const blank=(kind='supply_contract')=>({id:clientId(),revision:0,kind,title:'',number:'',date:moscowDay(),counterparty:'',orderId:'',parentId:'',note:''});
function saveDownload(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function download(request:Request,path:string,name:string){saveDownload(await request<Blob>(path),name);}
async function openPdf(request:Request,path:string,name:string){
 const tab=window.open('','_blank');
 if(tab)tab.opener=null;
 try{
  const blob=await request<Blob>(path);
  if(await blob.slice(0,5).text()!=='%PDF-')throw new Error('Файл не удалось открыть как PDF. Его можно скачать по имени файла.');
  if(!tab||tab.closed){saveDownload(blob,name);return;}
  const url=URL.createObjectURL(blob.slice(0,blob.size,'application/pdf'));
  tab.location.replace(url);
  setTimeout(()=>URL.revokeObjectURL(url),60000);
 }catch(error){tab?.close();throw error;}
}
export default function WorkDocuments({request,readOnly=false,directoryAccess,contractsOnly=false}:{request:Request;readOnly?:boolean;directoryAccess:boolean;contractsOnly?:boolean}){
 const [data,setData]=useState<ResponseData|null>(null),[section,setSection]=useState('Документы'),[filter,setFilter]=useState('all'),[search,setSearch]=useState(''),[draft,setDraft]=useState<ReturnType<typeof blank>|null>(null),[files,setFiles]=useState<File[]>([]),[selected,setSelected]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');const staged=useRef(new Set<File>());const uploadIds=useRef(new WeakMap<File,string>());const savedDraft=useRef<ReturnType<typeof blank>|null>(null);
 const [review,setReview]=useState({number:'',counterparty:'',comment:'',status:'review',revision:0});
 const load=useWorkResource<ResponseData>('legal',request,setData,setError);
 async function act(fn:()=>Promise<unknown>,refresh=true){if(busy)return;setBusy(true);setError('');try{await fn();if(refresh)await load()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function upload(recordId:string,file:File){const form=new FormData();form.set('recordId',recordId);form.set('kind',recordId.startsWith('register:')?'register_document':'department_document');form.set('file',file);if(recordId.startsWith('register:')){
  const id=uploadIds.current.get(file)??clientId();
  uploadIds.current.set(file,id);
  form.set('uploadId',id);
 }await request(recordId.startsWith('register:')?'register-file-upload':'legal-file-upload',recordId.startsWith('register:')?(()=>{form.set('recordId',recordId.slice(9));return form})():form);}
 const [archiveParty,setArchiveParty]=useState({key:'',name:''});
 const archiveDocuments=useMemo(()=>data?.documents.filter((doc:ArchiveRow)=>archiveKinds.has(doc.kind)&&(!['invoice','completion_act'].includes(doc.kind)||doc.source==='register'))??[],[data]);
 const archiveFiles=useMemo(()=>data?[...data.registerFiles,...(data.canLegalTasks?data.files:[])]:[],[data]);
 function begin(){
  const next=blank(archiveParty.key==='templates'?'template':undefined);
  if(archiveParty.key.startsWith('party:'))next.counterparty=archiveParty.name;
  setDraft(next);setFiles([]);staged.current.clear();savedDraft.current=null;setError('');setNotice('');
 }
 function openDocument(doc:ArchiveRow){
  setSelected(doc.id);setReview({number:doc.review?.number||doc.number||'',counterparty:doc.review?.counterparty||doc.counterparty||'',comment:doc.review?.comment||'',status:doc.review?.status||'review',revision:doc.review?.revision||0});
 }
 const doc=data?.documents.find((d:ArchiveRow)=>d.id===selected);
 const query=search.trim().toLowerCase();
 const visible=data?.documents.filter((d )=>(filter==='all'||d.kind===filter)&&[d.title,d.name,d.number,d.counterparty,d.review?.number,d.review?.counterparty,d.orderId].join(' ').toLowerCase().includes(query))??[];
 const canReview=!!data?.canLegalTasks&&!readOnly;
 const canAttach=!!data?.fileStorage&&!readOnly;
 const directoryProps=directoryAccess?{readOnly}:{readOnly:true,presetRows:data?.directory??[]};
 const statuses:Record<string,string>={review:'На согласовании',changes:'Нужны правки',approved:'Согласован'};
 const availableKinds=contractsOnly?contractKinds:Object.entries(documentKinds).filter(([kind])=>kind!=='presentation');
 function fileActions(path:string,name:string,downloadLabel=name){return <div className="p1-action-row">{contractsOnly&&/\.pdf$/i.test(name)&&<button disabled={busy} onClick={()=>act(()=>openPdf(request,path,name),false)}>Открыть PDF</button>}<button disabled={busy} onClick={()=>act(()=>download(request,path,name),false)}>{downloadLabel}</button></div>}
 const originalPath=doc&&data?.canLegalTasks&&!['register','record'].includes(doc.source)?'legal-source/'+encodeURIComponent(doc.id):'';
 const attached=doc&&data?(doc.source==='register'?data.registerFiles.filter((f )=>f.record_id===doc.id.slice(9)):data.canLegalTasks?data?.files.filter((f )=>f.record_id===doc.id):[]):[];
 return <><section className="p1-panel"><div className="p1-section-head"><div><h2>{contractsOnly?'Архив договоров':'Документы и контрагенты'}</h2>{!contractsOnly&&<p>КП → договор → счёт → акт. Общий комплект для юриста, бухгалтерии и продаж.</p>}</div><button className="p1-primary" disabled={busy||readOnly||!data} onClick={begin}>Добавить документ</button></div>
 {!contractsOnly&&<nav className="p1-action-row" aria-label="Разделы юридического отдела">{(data?.fullDirectory?['Документы','Контрагенты','Поставщики']:['Документы','Контрагенты']).map(s=><button key={s} aria-pressed={section===s} onClick={()=>setSection(s)}>{s}</button>)}</nav>}
 {error&&<p className="p1-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {section==='Документы'&&<><div className="p1-filter-row">{!contractsOnly&&<label>Тип документа<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Все документы</option>{availableKinds.map(([id,label])=><option value={id} key={id}>{label}</option>)}<option value="contract">Договоры из бухгалтерии и объектов</option><option value="act">Акты из бухгалтерии</option><option value="payable">Входящие счета</option></select></label>}<label>Поиск<input value={search} onChange={e=>setSearch(e.target.value)} placeholder={contractsOnly?'Контрагент, номер договора, файл':'Номер, контрагент, объект, файл'}/></label><button disabled={busy} onClick={()=>act(load,false)}>Обновить</button></div>
 {!data&&!error&&contractsOnly&&<p role="status">Загружаем договоры…</p>}
 {contractsOnly?data&&<WorkContractArchive documents={archiveDocuments} orders={data.orders} files={archiveFiles} activeParty={archiveParty.key}
   onPartyChange={(key,name)=>{setArchiveParty({key,name});setSearch('');}} onOpen={openDocument} search={search}/>:<>
  <div className="p1-department-list">{visible.map((d )=><button key={d.id} className="p1-department-card" onClick={()=>openDocument(d)}><strong>{d.title||d.name}</strong><span>{documentKinds[d.kind as keyof typeof documentKinds]||d.kind} {d.number&&'· № '+d.number}</span><span>{d.counterparty||d.review?.counterparty||'Контрагент не указан'}</span><span>{d.orderId&&'Объект '+d.orderId+' · '}{statuses[d.review?.status||'review']}</span></button>)}</div>
  {data&&!visible.length&&<p>Документов пока нет. Нажмите «Загрузить документ» и выберите файлы с телефона или компьютера.</p>}
 </>}</>}
 {section==='Контрагенты'&&<><h3>Заказчики</h3><div className="p1-department-list">{data?.clients.map((c )=><article className="p1-department-card" key={c.id}><strong>{c.name||c.id}</strong><span>{c.phone}</span><span>{c.email}</span><span>{c.address}</span></article>)}</div><h3>Реквизиты участников расчётов</h3><div className="p1-department-list">{data?.parties.filter((p,i,all)=>all.findIndex(v=>v.taxId===p.taxId&&v.name===p.name)===i).map((p,i)=><article className="p1-department-card" key={i}><strong>{p.name}</strong><span>ИНН {p.taxId} {p.kpp&&'· КПП '+p.kpp}</span><span>{p.address}</span><span>{p.phone} · {p.email}</span><details><summary>Банковские реквизиты</summary><p>{p.bank}<br/>БИК {p.bik}<br/>Р/с {p.account}<br/>К/с {p.correspondent}</p></details></article>)}</div>{data?.fullDirectory&&<><h3>Все контрагенты и реквизиты</h3><WorkDirectory request={request} {...directoryProps}/></>}</>}
 {section==='Поставщики'&&<WorkDirectory request={request} {...directoryProps} suppliersOnly/>}
 </section>
 {draft&&<WorkProfileDialog title={contractsOnly?'Добавить документ':'Загрузить документ'} busy={busy} error={error} onClose={()=>setDraft(null)}><form className="p1-form" onSubmit={e=>{e.preventDefault();act(async()=>{validateWorkAttachments(files);const previous=savedDraft.current;
 if(!previous||JSON.stringify(previous)!==JSON.stringify(draft)){
  const result=await request<{revision:number}>('register-document-save',draft);
  const next={...draft,revision:result.revision};
  savedDraft.current=next;
  setDraft(next);
 }
 for(const f of files){if(staged.current.has(f))continue;await upload('register:'+draft.id,f);staged.current.add(f)}setNotice('Документ сохранён'+(files.length?' · файлов: '+files.length:''));setDraft(null);setSelected('register:'+draft.id);setReview({number:draft.number,counterparty:draft.counterparty,comment:'',status:'review',revision:0});})}}>
 <label>Тип<select value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value})}>{availableKinds.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Название<input required maxLength={200} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label><label>Номер<input maxLength={100} value={draft.number} onChange={e=>setDraft({...draft,number:e.target.value})}/></label><label>Дата<input type="date" value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label><label>Контрагент<input list="p1-document-counterparties" maxLength={300} value={draft.counterparty} onChange={e=>setDraft({...draft,counterparty:e.target.value})}/><datalist id="p1-document-counterparties">{[...new Set<string>([...(data?.directory??[]).map((p )=>p.name),...(data?.clients??[]).map((p )=>p.name)])].map(n=><option value={n} key={n}/>)}</datalist></label>
 <label>Объект<select value={draft.orderId} onChange={e=>setDraft({...draft,orderId:e.target.value})}><option value="">Без привязки к объекту</option>{data?.orders.map((o )=><option key={o.id} value={o.id}>{o.title} · {o.client}</option>)}</select></label><label>Связанный договор / документ<select value={draft.parentId} onChange={e=>setDraft({...draft,parentId:e.target.value})}><option value="">Не выбран</option>{data?.registerDocuments.filter((d:RegisterDocument)=>d.id!==draft.id).map((d:RegisterDocument)=><option value={d.id} key={d.id}>{d.title} {d.number}</option>)}</select></label><label>Примечание<textarea maxLength={8000} value={draft.note} onChange={e=>setDraft({...draft,note:e.target.value})}/></label>
 {canAttach?<label>Прикрепить файлы<input type="file" multiple disabled={busy} onChange={e=>{const fs=Array.from(e.target.files??[]);setFiles(fs);if(!draft.title&&fs[0])setDraft({...draft,title:fs[0].name.slice(0,200)})}}/></label>:<p>Хранилище вложений пока недоступно. Карточку можно сохранить отдельно.</p>}{canAttach&&<p>Любой формат, до 10 МБ на файл. Можно выбрать несколько файлов. Оригиналы сохраняются.</p>}{files.map((f,i)=><small key={i}>{f.name}<br/></small>)}<button className="p1-primary" disabled={busy||readOnly}>{busy?'Сохраняю…':files.length?'Сохранить документ и файлы':'Сохранить документ'}</button></form></WorkProfileDialog>}
 {data&&doc&&<WorkProfileDialog title={doc.title||doc.name||'Документ'} busy={busy} error={error} onClose={()=>setSelected('')}><p>{doc.number} · {doc.counterparty} · {doc.orderId}</p><p className="p1-preserve-text">{doc.note}</p>
 <h3>Файлы документа</h3>
 {originalPath&&fileActions(originalPath,doc.source==='bill'?doc.name+'.html':doc.name||doc.title,'Скачать исходник')}
 {attached.map((f )=><div key={f.id}>{fileActions((doc.source==='register'?'register-file/':'legal-file/')+f.id,f.name)}</div>)}
 {contractsOnly&&!originalPath&&!attached.length&&<p>{doc.source==='register'||doc.source==='record'?'Файлы пока не прикреплены.':'Исходный файл доступен сотрудникам с правами на его раздел.'}</p>}
 {canAttach&&(doc.source==='register'||canReview)&&<label>Загрузить файлы / новую версию<input type="file" multiple disabled={busy} onChange={e=>{const fs=Array.from(e.target.files??[]);if(fs.length)act(async()=>{validateWorkAttachments(fs);for(const f of fs)await upload(doc.id,f);setNotice('Файлы загружены')});e.target.value='';}}/></label>}
 {canReview&&<form className="p1-form" onSubmit={e=>{e.preventDefault();act(async()=>{await request('legal-review-save',{...review,id:doc.id});setSelected('')})}}><label>Номер<input value={review.number} onChange={e=>setReview({...review,number:e.target.value})}/></label><label>Контрагент<input value={review.counterparty} onChange={e=>setReview({...review,counterparty:e.target.value})}/></label><label>Решение<select value={review.status} onChange={e=>setReview({...review,status:e.target.value})}>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Замечания<textarea maxLength={8000} value={review.comment} onChange={e=>setReview({...review,comment:e.target.value})}/></label><button disabled={busy||readOnly}>Сохранить согласование</button></form>}<details><summary>История согласования</summary>{data.history?.filter((h )=>h.id===doc.id).map((h )=><p key={h.revision}>Версия {h.revision} · {statuses[h.status]}<br/>{h.comment}</p>)}</details>
 {!contractsOnly&&<><h3>Документы по этому объекту / контрагенту</h3>{data.documents.filter((d )=>d.id!==doc.id&&(doc.orderId&&d.orderId===doc.orderId||doc.counterparty&&d.counterparty===doc.counterparty)).map((d )=><p key={d.id}>{d.title||d.name} · {d.number}</p>)}</>}
 </WorkProfileDialog>}
 {!contractsOnly&&data?.canLegalTasks&&<WorkDepartments request={request} department="lawyer" readOnly={readOnly}/>}</>;
}
