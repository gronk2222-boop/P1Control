'use client';
import {useMemo} from 'react';
import {ArrowLeft,Building2,ChevronRight,FileText,FolderOpen} from 'lucide-react';
import {archiveSearchText,groupContractArchive,type ArchiveDocument,type ArchiveGroup} from '../lib/contract-archive';
import {documentKinds} from '../lib/document-register';

export type ArchiveRow=ArchiveDocument&{note?:string;review?:{number?:string;counterparty?:string;comment?:string;status?:string;revision?:number}|null};
type Props={
 documents:readonly ArchiveRow[]; orders:readonly {id:string;client?:string}[];
 files:readonly {id:string;name:string;record_id:string}[];
 activeParty:string; onPartyChange:(key:string,name:string)=>void; onOpen:(document:ArchiveRow)=>void;
 search:string;
};

function groupTitle(group:ArchiveGroup<ArchiveRow>){
 if(group.kind==='template')return 'Шаблоны договоров';
 if(group.kind==='appendix')return 'Приложения без привязки к договору';
 if(group.kind==='unlinked_finance')return 'Счета и акты без привязки к договору';
 const kind=documentKinds[group.kind as keyof typeof documentKinds]||'Договор';
 return group.number?kind+' № '+group.number:kind+' · без номера';
}

export default function WorkContractArchive({documents,orders,files,activeParty,onPartyChange,onOpen,search}:Props){
 const parties=useMemo(()=>groupContractArchive(documents,new Map(orders.map(order=>[order.id,order.client||'']))),[documents,orders]);
 const filesByRecord=useMemo(()=>{
  const combined=new Map<string,string>();
  for(const file of files){
   const id=file.record_id.includes(':')?file.record_id:'register:'+file.record_id;
   combined.set(id,[combined.get(id),file.name].filter(Boolean).join(' '));
  }
  return combined;
 },[files]);
 const query=archiveSearchText(search.trim());
 const matches=(group:ArchiveGroup<ArchiveRow>)=>!query||[...group.documents,...group.annexes,...group.quotations,...group.invoices,...group.acts].some(d=>
  archiveSearchText([d.title,d.name,d.number,d.review?.number,d.counterparty,d.review?.counterparty,d.orderId,filesByRecord.get(d.id)].join(' ')).includes(query));
 const party=parties.find(p=>p.key===activeParty);
 const shown=parties.filter(p=>archiveSearchText(p.name).includes(query)||p.groups.some(matches));

 function documentRow(doc:ArchiveRow){return <button type="button" className="p1-contract-file" key={doc.id} onClick={()=>onOpen(doc)}>
  <FileText size={18} aria-hidden/><span>{doc.title||doc.name}</span><ChevronRight size={17} aria-hidden/>
 </button>}

 if(!party)return <>
  <div className="p1-department-list" aria-label="Контрагенты архива">{shown.map(p=><button type="button" className="p1-department-card p1-contract-party" key={p.key} onClick={()=>onPartyChange(p.key,p.name)}>
   {p.key.startsWith('party:')?<Building2 size={22} aria-hidden/>:<FolderOpen size={22} aria-hidden/>}
   <strong>{p.name}</strong><ChevronRight className="p1-contract-party-arrow" size={18} aria-hidden/>
  </button>)}</div>
  {!shown.length&&<p>{query?'Документы не найдены.':'Архив пока пуст.'}</p>}
 </>;

 const visible=archiveSearchText(party.name).includes(query)?party.groups:party.groups.filter(matches);
 return <div className="p1-contract-groups">
  <button type="button" className="p1-link" onClick={()=>onPartyChange('','')}><ArrowLeft size={16}/>Все контрагенты</button>
  <h3>{party.name}</h3>
  {visible.map(group=>{
   const direct=group.documents.length===1&&!group.annexes.length&&!group.quotations.length&&!group.invoices.length&&!group.acts.length&&group.kind!=='template';
   const title=groupTitle(group);
   if(direct)return <button type="button" key={group.key} className="p1-contract-group p1-contract-open" onClick={()=>onOpen(group.documents[0])}>
    <span><strong>{title}</strong>{!group.number&&<small>{group.documents[0].title}</small>}</span><ChevronRight size={17} aria-hidden/>
   </button>;
   return <details className="p1-contract-group" key={group.key}>
    <summary><strong>{title}</strong><ChevronRight size={17} aria-hidden/></summary>
    {group.documents.length>0&&<div className="p1-contract-files">
     {group.number&&group.documents.length>1&&<h4>Редакции договора</h4>}{group.documents.map(documentRow)}
    </div>}
    {group.annexes.length>0&&<div className="p1-contract-files">
     {group.kind!=='appendix'&&<h4>Приложения</h4>}{group.annexes.map(documentRow)}
    </div>}
    {group.quotations.length>0&&<div className="p1-contract-files">
     <h4>История КП</h4>{group.quotations.map(documentRow)}
    </div>}
    {group.invoices.length>0&&<div className="p1-contract-files">
     <h4>Счета</h4>{group.invoices.map(documentRow)}
    </div>}
    {group.acts.length>0&&<div className="p1-contract-files">
     <h4>Акты выполненных работ</h4>{group.acts.map(documentRow)}
    </div>}
   </details>;
  })}
  {!visible.length&&<p>Документы не найдены.</p>}
 </div>;
}
