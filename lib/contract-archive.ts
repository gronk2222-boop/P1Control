export type ArchiveDocument = {
 id: string; kind: string; source: string; title: string; name?: string;
 number?: string; date?: string; orderId?: string; parentId?: string;
 counterparty?: string; review?: {number?: string; counterparty?: string} | null;
};

export type ArchiveGroup<T extends ArchiveDocument> = {
 key: string; kind: string; number: string; documents: T[]; annexes: T[]; quotations: T[]; invoices: T[]; acts: T[];
};
export type ArchiveParty<T extends ArchiveDocument> = {
 key: string; name: string; groups: ArchiveGroup<T>[];
};

const unknownParty='Без указанного контрагента';
const russianSort=new Intl.Collator('ru',{numeric:true,sensitivity:'base'});
const annexKinds=new Set(['appendix','addendum','contract_appendix']);
const financeKinds=new Set(['invoice','completion_act']);
const lookalikes:Record<string,string>={A:'А',B:'В',C:'С',E:'Е',H:'Н',K:'К',M:'М',O:'О',P:'Р',T:'Т',X:'Х',Y:'У'};

export function archiveSearchText(value:string){
 return value.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g,'е');
}

function partyName(name:string){
 return name.trim().replace(/^(?:ООО|ПАО|АО|ОАО|ЗАО)\s+/iu,'').replace(/[«»“”"]/gu,'').replace(/\s+/g,' ').trim();
}

function contractNumber(document:ArchiveDocument){
 return (document.review?.number?.trim()||document.number?.trim()||'').replace(/^№\s*/u,'');
}

function numberKey(document:ArchiveDocument){
 const normalized=contractNumber(document).toUpperCase().replace(/[ABCEHKMOPTXY]/g,letter=>lookalikes[letter])
  .replace(/\s+/g,'').replace(/[._–—-]+/g,'/').replace(/\/20(\d{2})$/,'/$1');
 if(!normalized||/\/\d{2}$/.test(normalized))return normalized;
 return normalized+'|'+(document.date?.slice(0,4)||'');
}

export function groupContractArchive<T extends ArchiveDocument>(documents:readonly T[],orderClients:ReadonlyMap<string,string>=new Map()):ArchiveParty<T>[] {
 const parties=new Map<string,ArchiveParty<T>>();
 const groups=new Map<string,ArchiveGroup<T>>();
 const groupByDocument=new Map<string,ArchiveGroup<T>>();
 const partyByDocument=new Map<string,ArchiveParty<T>>();
 const numbered=new Map<string,Set<ArchiveGroup<T>>>();
 const linkedParties=new Map<string,Map<string,string>>();
 const getPartyName=(doc:T)=>partyName(doc.review?.counterparty?.trim()||doc.counterparty?.trim()||orderClients.get(doc.orderId||'')||'');
 const ids=new Set(documents.map(doc=>doc.id));
 const parentKey=(doc:T)=>doc.parentId?(ids.has(doc.parentId)?doc.parentId:'register:'+doc.parentId):'';

 for(const doc of documents){
  if(!financeKinds.has(doc.kind)||!doc.parentId)continue;
  const parent=parentKey(doc),name=getPartyName(doc);
  if(!name)continue;
  const candidates=linkedParties.get(parent)??new Map<string,string>();
  candidates.set(archiveSearchText(name),name);
  linkedParties.set(parent,candidates);
 }

 function partyFor(document:T,linkedName=''){
  const name=getPartyName(document)||linkedName;
  const key=document.kind==='template'?'templates':name?'party:'+archiveSearchText(name):'unknown';
  let party=parties.get(key);
  if(!party){party={key,name:document.kind==='template'?'Шаблоны':name||unknownParty,groups:[]};parties.set(key,party);}
  return party;
 }

 function place(party:ArchiveParty<T>,kind:string,key:string,number=''){
  const id=party.key+'\u0000'+kind+'\u0000'+key;
  let group=groups.get(id);
  if(!group){group={key:id,kind,number,documents:[],annexes:[],quotations:[],invoices:[],acts:[]};groups.set(id,group);party.groups.push(group);}
  return group;
 }

 const contracts=documents.filter(doc=>!annexKinds.has(doc.kind)&&!financeKinds.has(doc.kind)&&!(doc.kind==='quotation'&&doc.parentId));
 // Explicit contract types establish the groups before files from legacy registers.
 for(const doc of [...contracts.filter(doc=>doc.kind!=='contract'),...contracts.filter(doc=>doc.kind==='contract')]){
  const names=linkedParties.get(doc.id);
  const party=partyFor(doc,names?.size===1?[...names.values()][0]:''),number=numberKey(doc);
  const kind=doc.kind==='contract'&&doc.source==='installer'?'montage_contract':doc.kind;
  const index=party.key+'\u0000'+number;
  const related=number&&party.key!=='unknown'?numbered.get(index):undefined;
  let group=kind==='contract'&&related?.size===1?[...related][0]:undefined;
  if(!group)group=place(party,kind,number&&party.key==='unknown'?'document:'+doc.id:number,contractNumber(doc));
  group.documents.push(doc);
  groupByDocument.set(doc.id,group);
  partyByDocument.set(doc.id,party);
  if(number&&party.key!=='unknown'){
   const matches=related||new Set<ArchiveGroup<T>>();matches.add(group);numbered.set(index,matches);
  }
 }

 for(const doc of documents.filter(doc=>doc.kind==='quotation'&&doc.parentId)){
  const group=groupByDocument.get(parentKey(doc));
  if(group)group.quotations.push(doc);
  else place(partyFor(doc),'quotation',numberKey(doc),contractNumber(doc)).documents.push(doc);
 }

 for(const doc of documents.filter(doc=>annexKinds.has(doc.kind))){
  const parent=parentKey(doc);
  const party=partyByDocument.get(parent)||partyFor(doc),number=numberKey(doc);
  const related=number?numbered.get(party.key+'\u0000'+number):undefined;
  const group=groupByDocument.get(parent)||(related?.size===1?[...related][0]:undefined)||place(party,'appendix','');
  group.annexes.push(doc);
 }

 for(const doc of documents.filter(doc=>financeKinds.has(doc.kind))){
  const parent=parentKey(doc);
  const parentParty=partyByDocument.get(parent);
  const party=(!getPartyName(doc)&&parentParty?.key!=='templates'&&parentParty)||partyFor(doc);
  const group=(parentParty===party&&party.key!=='templates'&&groupByDocument.get(parent))||place(party,'unlinked_finance','');
  (doc.kind==='invoice'?group.invoices:group.acts).push(doc);
 }

 for(const party of parties.values())party.groups.sort((a,b)=>Number(a.kind==='unlinked_finance')-Number(b.kind==='unlinked_finance')||Number(!a.number)-Number(!b.number)||russianSort.compare(a.number,b.number));
 return [...parties.values()].sort((a,b)=>Number(!a.key.startsWith('party:'))-Number(!b.key.startsWith('party:'))||russianSort.compare(a.name,b.name));
}
