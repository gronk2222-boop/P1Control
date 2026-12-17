type Page = {id:string;record_id:string};
// Stock returns newest files first. For a submitted receipt the author's sequence is authoritative.
export function receiptPages<T extends Page>(files:T[],recordId:string,ids?:string[]){
 const own=files.filter(f=>f.record_id===recordId);
 if(!ids)return own;
 const byId=new Map(own.map(f=>[f.id,f]));
 return ids.flatMap(id=>byId.has(id)?[byId.get(id)!]:[]);
}
export function movePage<T>(pages:T[],from:number,step:-1|1){
 const to=from+step;
 if(from<0||from>=pages.length||to<0||to>=pages.length)return pages;
 const copy=pages.slice();
 [copy[from],copy[to]]=[copy[to],copy[from]];
 return copy;
}

export async function uploadReceiptPages<T extends {id:string;uploaded?:boolean}>(pages:T[],send:(page:T)=>Promise<unknown>,confirm:(id:string)=>void){
 for(const page of pages){
  if(page.uploaded)continue;
  await send(page);
  confirm(page.id);
 }
 return pages.map(page=>page.id);
}
