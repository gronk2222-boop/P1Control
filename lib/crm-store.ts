import {Denied} from './model.ts';

export type CrmStore={url:string; token:string};
export type CardMessage={id:string;channel:string;body:string;at:number;status:string;sender:string};

export async function crmStore<T>(config:CrmStore,path:string,method='GET',body?:unknown):Promise<T>{
 let response:Response;
 try{
  response=await fetch(config.url.replace(/\/$/,'')+'/crm'+path,{method,headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(10000)});
 }catch{throw new Denied(503,'Хранилище CRM недоступно');}
 if(!response.ok)throw new Denied(response.status===409?409:response.status===404?404:503,response.status===409?'Карточка изменилась. Обновите данные.':'Не удалось выполнить операцию CRM');
 return await response.json() as T;
}
