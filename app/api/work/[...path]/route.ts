import {env} from 'cloudflare:workers';
import {connect} from 'cloudflare:sockets';
import {handleWork} from '../../../../lib/work-api';
import {createCorporateSmtp} from '../../../../lib/corporate-smtp';
import {createMailInbox} from '../../../../lib/mail-inbox';
const inbox=createMailInbox(()=>connect({hostname:'pop.mail.ru',port:995},{secureTransport:'on',allowHalfOpen:false}),'sender@example.invalid');
const corporateSmtp=createCorporateSmtp(()=>connect({hostname:'smtp.mail.ru',port:465},{secureTransport:'on',allowHalfOpen:false}));
export const dynamic='force-dynamic';
function openCabinetsEnabled(){
 // Explicit local-dev flag only. Production/deploy leaves this unset so normal auth applies.
 return process.env.P1_OPEN_CABINETS==='1'||env.P1_OPEN_CABINETS==='1';
}
async function dispatch(req:Request,{params}:{params:Promise<{path:string[]}>}){
 const preview=process.env.NODE_ENV==='development'&&['terminal.local','localhost','127.0.0.1'].includes(new URL(req.url).hostname);
 const path=await params.then(value=>value.path);
 if(!env.DB)return Response.json({error:'Хранилище недоступно'},{status:503});
 const localHost=['localhost','127.0.0.1','[::1]'].includes(new URL(req.url).hostname);
 const testAdminPassword=preview&&localHost?(env.P1_TEST_ADMIN_PASSWORD||process.env.P1_TEST_ADMIN_PASSWORD):undefined;
 const openCabinets=!testAdminPassword&&openCabinetsEnabled();
 const storeUrl=env.P1_CRM_STORE_URL,storeToken=env.P1_CRM_STORE_TOKEN;
 if(path.length===1&&path[0]==='procurement-pilot'){
  if(req.method!=='GET'||!localHost||openCabinets||!storeUrl)return Response.json({error:'Тестовый контур закупок не подключён'},{status:503});
  if(req.headers.has('X-P1-View-Role'))return Response.json({error:'Откройте кабинет руководителя'},{status:403});
  const headers=new Headers();
  for(const name of ['Authorization','Cookie']){const value=req.headers.get(name);if(value)headers.set(name,value);}
  try{
   const upstream=await fetch(new URL('/procurement/pilot/latest',storeUrl),{headers,redirect:'error'});
   return new Response(await upstream.text(),{status:upstream.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  }catch{return Response.json({error:'Тестовый контур закупок недоступен'},{status:503});}
 }
 if(Boolean(storeUrl)!==Boolean(storeToken))return Response.json({error:'Хранилище CRM не настроено'},{status:503});
 return handleWork(req,path,env.DB,{crmStore:storeUrl&&storeToken?{url:storeUrl,token:storeToken}:undefined,attendanceImport:env.P1_ATTENDANCE_IMPORT,workshopRoster:env.P1_WORKSHOP_ROSTER,telegramChatToken:env.P1_TELEGRAM_CHAT_BOT_TOKEN,corporateMail:{inbox,encryptionKey:env.P1_NOTIFICATION_ENCRYPTION_KEY||'',transport:corporateSmtp},sms:{encryptionKey:env.P1_NOTIFICATION_ENCRYPTION_KEY||''},botId:env.P1_TELEGRAM_BOT_ID??(preview?'99999':''),knowledge:{bucket:env.BUCKET,encryptionKey:env.P1_INSTALLER_DOCUMENT_KEY||'',apiEnvelope:env.P1_OPENAI_KEY_ENVELOPE,apiEncryptionKey:env.P1_NOTIFICATION_ENCRYPTION_KEY},accountingFiles:{bucket:env.BUCKET,encryptionKey:env.P1_ACCOUNTING_DOCUMENT_KEY||''},installerFiles:{bucket:env.BUCKET,encryptionKey:env.P1_INSTALLER_DOCUMENT_KEY||''},notifications:{encryptionKey:env.P1_NOTIFICATION_ENCRYPTION_KEY||'',runnerKey:env.P1_NOTIFICATION_RUNNER_KEY||''},ownerId:testAdminPassword?'10001':env.P1_TELEGRAM_OWNER_ID??(preview||openCabinets?'10001':''),preview,openCabinets,testAdminPassword});
}
export const GET=dispatch;
export const POST=dispatch;
