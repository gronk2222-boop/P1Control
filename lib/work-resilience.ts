// Drafts stay in this tab. Never use shared localStorage or queue writes on reconnect.
const prefix='p1:draft:v1:';
const lifetime=8*60*60*1000;
export function clearDrafts(){
 try{
  for(let i=sessionStorage.length-1;i>=0;i--){
   const key=sessionStorage.key(i);
   if(key?.startsWith(prefix))sessionStorage.removeItem(key);
  }
 }catch{/* Storage may be disabled in a WebView. */}
}
export function draftStore<T extends Record<string,string>>(scope:string,kind:string,fields:T){
 const key=prefix+JSON.stringify([scope,kind]);
 function remove(){try{sessionStorage.removeItem(key)}catch{/* Unavailable */}}
 return {
  remove,
  save(id:string,form:T){
   if(!scope||!id)return false;
   try{sessionStorage.setItem(key,JSON.stringify({id,form,expires:Date.now()+lifetime}));return true}
   catch{return false}
  },
  read():{id:string;form:T}|null{
   if(!scope)return null;
   try{
    const raw=sessionStorage.getItem(key);
    if(!raw)return null;
    const value=JSON.parse(raw);
    if(typeof value?.expires==='number'&&value.expires>Date.now()&&typeof value.id==='string'&&/^[\da-f-]{36}$/i.test(value.id)&&
     value.form&&Object.keys(value.form).length===Object.keys(fields).length&&Object.keys(fields).every(k=>typeof value.form[k]==='string'))return {id:value.id,form:value.form};
   }catch{/* Never block the card on a corrupted draft. */}
   remove();return null;
  }
 };
}

export function saveOnce(){
 let saving=false;
 return async function run<T>(save:()=>Promise<T>){
  if(saving)return null;
  saving=true;
  try{return await save()}finally{saving=false}
 };
}
