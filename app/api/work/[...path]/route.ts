import {env} from 'cloudflare:workers';
import {connect} from 'cloudflare:sockets';
import {handleWork} from '../../../../lib/work-api';
import {createCorporateSmtp} from '../../../../lib/corporate-smtp';
import {createMailInbox} from '../../../../lib/mail-inbox';
import {getIdentity} from '../../../../cursor/identity';
const inbox=createMailInbox(()=>connect({hostname:'pop.mail.ru',port:995},{secureTransport:'on',allowHalfOpen:false}),'sender@example.invalid');
const corporateSmtp=createCorporateSmtp(()=>connect({hostname:'smtp.mail.ru',port:465},{secureTransport:'on',allowHalfOpen:false}));
export const dynamic='force-dynamic';
async function dispatch(req:Request,{params}:{params:Promise<{path:string[]}>}){
 const preview=process.env.NODE_ENV==='development'&&['terminal.local','localhost','127.0.0.1'].includes(new URL(req.url).hostname);
 const path=await params.then(value=>value.path);
 if(!env.DB)return Response.json({error:'Хранилище недоступно'},{status:503});
 // Private Grok Bot sign-in covers access; CRM cabinets open without Telegram/password login.
 // open-session still requires a verified Cursor viewer so sessions are not minted anonymously.
 const identity=await getIdentity(req);
 const openViewer=identity.verified&&identity.kind==='person'?{sub:identity.sub,name:identity.name||identity.email||''}:undefined;
 if(req.method==='GET'&&path.length===1&&path[0]==='viewer'){
  return Response.json({name:openViewer?.name||''});
 }
 if(req.method==='POST'&&path.length===1&&path[0]==='open-session'&&!openViewer){
  return Response.json({error:'Откройте приложение после входа'},{status:401});
 }
 return handleWork(req,path,env.DB,{attendanceImport:env.P1_ATTENDANCE_IMPORT,workshopRoster:env.P1_WORKSHOP_ROSTER,telegramChatToken:env.P1_TELEGRAM_CHAT_BOT_TOKEN,corporateMail:{inbox,encryptionKey:env.P1_NOTIFICATION_ENCRYPTION_KEY||'',transport:corporateSmtp},sms:{encryptionKey:env.P1_NOTIFICATION_ENCRYPTION_KEY||''},botId:env.P1_TELEGRAM_BOT_ID??(preview?'99999':''),knowledge:{bucket:env.BUCKET,encryptionKey:env.P1_INSTALLER_DOCUMENT_KEY||'',apiEnvelope:env.P1_OPENAI_KEY_ENVELOPE,apiEncryptionKey:env.P1_NOTIFICATION_ENCRYPTION_KEY},accountingFiles:{bucket:env.BUCKET,encryptionKey:env.P1_ACCOUNTING_DOCUMENT_KEY||''},installerFiles:{bucket:env.BUCKET,encryptionKey:env.P1_INSTALLER_DOCUMENT_KEY||''},notifications:{encryptionKey:env.P1_NOTIFICATION_ENCRYPTION_KEY||'',runnerKey:env.P1_NOTIFICATION_RUNNER_KEY||''},ownerId:env.P1_TELEGRAM_OWNER_ID??'10001',preview,openCabinets:true,openViewer});
}
export const GET=dispatch;
export const POST=dispatch;
