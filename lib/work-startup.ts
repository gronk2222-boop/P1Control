// Telegram passes launch parameters in the fragment. Ordinary browsers, including
// the PWA and staff login by code, do not need a third-party script to start.
export function telegramLaunch(hash:string){
 const params=new URLSearchParams(hash.replace(/^#/,''));
 return params.has('tgWebAppData')||params.has('tgWebAppPlatform');
}

type MiniApp={
 safeAreaInset?:{top:number};
 contentSafeAreaInset?:{top:number};
 BackButton?:{show():void;hide():void;onClick(fn:()=>void):void;offClick(fn:()=>void):void};
 isFullscreen?:boolean;isVersionAtLeast?:(version:string)=>boolean;openLink?:(url:string)=>void;exitFullscreen:()=>void;requestFullscreen:()=>void;onEvent:(event:string,listener:()=>void)=>void;offEvent:(event:string,listener:()=>void)=>void;initData?:string;ready?:()=>void;expand?:()=>void};
export function telegramApp(){
 return (window as Window & {Telegram?:{WebApp?:MiniApp}}).Telegram?.WebApp;
}

export async function prepareTelegram(){
 if(telegramApp()?.initData)return true;
 const launch=telegramLaunch(window.location.hash);
 let resume=false;
 try{resume=sessionStorage.getItem('p1-mini-app')==='1'}catch{}
 if(!launch&&!resume)return false;
 const message='Не удалось открыть Telegram. Откройте приложение заново из служебного бота или войдите вручную.';
 if(!telegramApp())await new Promise<void>((resolve,reject)=>{
  const script=document.createElement('script');
  const finish=(ok:boolean)=>{
   window.clearTimeout(timer);
   script.onload=script.onerror=null;
   if(ok)resolve();
   else{script.remove();reject(new Error(message))}
  };
  const timer=window.setTimeout(()=>finish(false),6000);
  script.async=true;
  script.src='https://telegram.org/js/telegram-web-app.js';
  script.onload=()=>finish(true);
  script.onerror=()=>finish(false);
  document.head.appendChild(script);
 });
 const available=!!telegramApp()?.initData;
 try{
  if(available)sessionStorage.setItem('p1-mini-app','1');
  else sessionStorage.removeItem('p1-mini-app');
 }catch{}
 if(launch&&!available)throw new Error(message);
 return available;
}

export async function startupFetch(url:string,options:RequestInit,limit=10000){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),limit);
 try{
  const response=await fetch(url,{...options,signal:controller.signal});
  // Keep the deadline active through the entire response, including large files.
  const content=await response.blob();
  return new Response([204,205,304].includes(response.status)?null:content,{status:response.status,headers:response.headers});
 }catch(error){
  if(options.method==='POST')throw new Error('Нет подтверждения от сервера. Проверьте связь и список записей перед повторной отправкой.');
  if(controller.signal.aborted)throw new Error('Сервер долго не отвечает. Проверьте связь и обновите страницу.');
  if(error instanceof TypeError)throw new Error("Не удалось загрузить данные. Проверьте подключение к интернету.");
  throw error;
 }finally{clearTimeout(timer)}
}
