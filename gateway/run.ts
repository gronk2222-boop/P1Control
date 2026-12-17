import {readFile,chmod} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {type BotMethod,botCall,planReply,validateConfig,TelegramError} from './bot.ts';
import {GatewayStore} from './store.ts';
const mode=process.argv[2];
if(!['--check','--configure','--once','--run'].includes(mode)){console.error('Usage: node gateway/run.ts --check|--configure|--once|--run');process.exit(2);}
const config=validateConfig({ownerId:process.env.P1_OWNER_TELEGRAM_ID||'',botUsername:'example_invalid_bot',crmUrl:process.env.P1_CRM_URL||''});
if(!process.env.P1_BOT_TOKEN_FILE)throw new Error('P1_BOT_TOKEN_FILE is required');
const token=(await readFile(process.env.P1_BOT_TOKEN_FILE,'utf8')).trim();
const api=<M extends BotMethod>(method:M,body:unknown={})=>botCall(token,method,body);
let store:GatewayStore|undefined;const lease=randomUUID();let running=true;
process.on('SIGTERM',()=>{running=false});process.on('SIGINT',()=>{running=false});
try{
 const me=await api('getMe');if(me.username!==config.botUsername)throw new Error('Bot identity mismatch');
 const webhook=await api('getWebhookInfo');if(webhook.url)throw new Error('Existing webhook found; refusing to replace it');
 if(mode==='--check')console.log(JSON.stringify({ok:true,bot:me.username,webhook:false,ownerPilot:true}));
 else if(mode==='--configure'){
  await api('setMyDescription',{description:'Служебный кабинет «Производство №1»: заказы, задачи команды и контроль исполнения. Сейчас идёт закрытый пилот для руководителя. Реальные сотрудники и заказы пока не подключены.'});
  await api('setMyShortDescription',{short_description:'P1 CONTROL · CRM «Производство №1». Закрытый пилот для руководителя.'});
  await api('setMyCommands',{commands:[{command:'start',description:'Открыть кабинет CRM'},{command:'status',description:'Этап подключения системы'},{command:'help',description:'Как пользоваться кабинетом'},{command:'id',description:'Мой Telegram ID'}]});
  await api('setChatMenuButton',{chat_id:Number(config.ownerId),menu_button:{type:'web_app',text:'CRM · прототип',web_app:{url:config.crmUrl}}});
  console.log('New pilot bot profile and owner menu configured');
 }else{
  if(!process.env.P1_GATEWAY_DATABASE)throw new Error('P1_GATEWAY_DATABASE is required');
  process.umask(0o077);store=new GatewayStore(process.env.P1_GATEWAY_DATABASE);await chmod(process.env.P1_GATEWAY_DATABASE,0o600);
  if(!store.acquire(lease))throw new Error('Another pilot worker holds the lease');store.recover();
  do{
   if(!store.acquire(lease))throw new Error('Worker lease lost');
   const updates=await api('getUpdates',{offset:store.offset(),timeout:mode==='--once'?0:25,limit:20,allowed_updates:['message']});
   for(const u of updates)store.record(u.update_id,planReply(u,config));
   for(let i=0;i<20;i++){
    if(!store.acquire(lease))throw new Error('Worker lease lost');
    const job=store.claim();if(!job)break;
    try{const result=await api('sendMessage',JSON.parse(job.payload));store.sent(job.update_id,result.message_id);}
    catch(e){if(e instanceof TelegramError){store.fail(job.update_id,e.code,e.retryAfter);console.error('Pilot reply status:',e.code===429?'rate-limited':e.code===0?'unknown':'rejected');if(e.code===429)break;}else throw e;}
   }
   if(mode==='--once')console.log('Pilot inbox processed');
  }while(running&&mode==='--run');
 }
}catch{console.error('P1 gateway stopped safely. Check configuration and connectivity; secrets are not logged.');process.exitCode=1;}
finally{store?.release(lease);store?.close();}
