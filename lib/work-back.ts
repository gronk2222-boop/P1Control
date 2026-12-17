// Only used when the WebView has no previous entry for this account.
export function fallbackTab<T extends string>(tab:T,home:T,origin?:'Календарь'|'Секретарь'){
 if(tab==='Задачи команды')return origin??'Календарь';
 return tab===home?'Ещё':home;
}

// WebViews may restrict the History API. Keep the in-memory stack usable.
export function historyStamp(history:Pick<History,'state'|'pushState'|'replaceState'>,id:string,index:number,push:boolean){
 try{
  const state={...history.state,p1WorkNav:{id,index}};
  if(push)history.pushState(state,'');else history.replaceState(state,'');
  return true;
 }catch{return false}
}
