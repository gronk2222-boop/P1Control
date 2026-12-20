import {build} from './app-build.ts';
import {measure,speedReport} from './speed.ts';
import {historySchema,recentChanges} from './change-history.ts';
import {healthSummary,healthPanel,monitor,recordWorkspace} from './work-health.ts';
import {signal,guard,securityFeed,markSecurityRead} from './control-events.ts';
import {readReceipt} from './read-receipt.ts';
import {seoMonitoring} from './seo.ts';
import {socialLead,socialDownload,restoreTelegramFile} from './social-sales.ts';
import {routeSalesMail,importSalesMail,downloadSalesMail} from './sales-mail.ts';
import {secretaryCatalog} from './secretary-catalog.ts';
import {supplierContactCommand} from './secretary-contact.ts';
import {supplierDossier} from './supplier-dossier.ts';
import {catalogFields} from './catalog-fields.ts';
import moscowProcessors from './moscow-processors.json' with {type:'json'};
import glassRows from './glass-directory.json' with {type:'json'};
import doorRows from './door-directory.json' with {type:'json'};
import glassCatalog from './glass-catalog.json' with {type:'json'};
import fireDoorCatalog from './fire-door-catalog.json' with {type:'json'};
import contractForms from './contract-forms.json' with {type:'json'};
import {catalogLetters,supplierRequestHistory} from './corporate-mail.ts';
import {accountingObject} from './accounting-object.ts';
import {openInstallation} from './workshop.ts';
import {installationTerms,deliveryTerms} from './workflow.ts';
import {expenseKinds,missingPack} from './order-pack.ts';
import {importVidnal,pendingVidnal,readPendingVidnal} from './vidnal-import.ts';
import {phoenixCompany,phoenixDetails} from './phoenix-company.ts';
import {phoenixAssistant,phoenixWebhook} from './phoenix-assistant.ts';
import {phoenixPilot} from './partner-pilot.ts';
import {uploadTables,uploadTable,visibleUploadDatabase} from './file-visibility.ts';
import {mergeTelegramSales,telegramSalesLeads,type Lead} from './work-telegram-sales.ts';
import {customerCheck,chatBotId,receiveTelegramChat,telegramChat,importTelegramSalesChats} from './work-telegram-chat.ts';
import {supplierTable,procurementSuppliers,saveProcurementSupplier} from './procurement-suppliers.ts';
import {callStart,callFinish} from './call-login.ts';
import {smsPhone,smsTables,saveSmsSettings,startSms,finishSms,type SmsRuntime} from './sms-login.ts';
import {importRegisterDocument} from './document-import.ts';
import {passwordTables,loginPassword,loginTestAdmin,savePassword,passwordSessionSeconds} from './password-login.ts';
import {savePrivatePartner,addPartnerEvent,partnerFileRecords,type PartnerState} from './private-partners.ts';
import {saveRegisterDocument,saveProcessor,documentsAccess,registerDocumentVisible,type DocumentState} from './document-register.ts';
import {billHtml,presidentParty} from './billing-shared.ts';
import {connectCorporateMail,corporateMailSettings,corporateMailStatus,sendCorporateMail,type CorporateMailRuntime} from './corporate-mail.ts';
import {cancelTeamHandoff,departmentOverview,saveDepartmentTask,saveLegalReview,taskVisible,departmentAccess,type DepartmentState} from './departments.ts';
import {legalOverview,legalDocument} from './legal.ts';
import {secretaryCommand,type SecretaryState} from './secretary.ts';
import {calendarItems,saveCalendarEvent,type CalendarState} from './calendar.ts';
import {billingOverview,saveCompanyParty,canBill,saveOwnBillParty,createBill,queueBill,type BillingState} from './billing.ts';
import {claimBillMail,confirmBillMail} from './billing-mail.ts';
import {supplierKinds} from './operations-shared.ts';
import {queueSupplierMail,claimSupplierMail,confirmSupplierMail} from './supplier-mail.ts';
import {backupPanel,backupTick,savedArchive} from './backup-clock.ts';
import {recoverySnapshot} from './recovery-snapshot.ts';
import {createObjectWork,objectCoordination} from './object-coordination.ts';
import {saveEngineeringDelivery,startWorkshopReceipt,stockReceiptAllowed,updateWorkshopReceipt} from './operations.ts';
import {logisticsOverview,saveLogistics,directoryRoles,coatingOverview,saveCoating,equipmentOverview,saveEquipment,directoryOverview, saveDirectory, stockOverview, receiveStock, stockRoles, type OperationsState} from './operations.ts';
import {createBrowserCode,redeemBrowserCode} from './browser-login.ts';
import {mergeWorkshopRoster,workshopOverview,saveWorkshopContact,installationObjects,type WorkshopState} from './workshop.ts';
import {knowledgeAccess,knowledgeOverview,knowledgeSearch,knowledgeAsset,importKnowledge,askKnowledge,generateKnowledgeAnswer,type KnowledgeRuntime} from './knowledge.ts';
import {readEngineeringUpload,engineeringFiles,uploadEngineeringFile,downloadEngineeringFile,engineeringFileStatus} from './engineering-files.ts';
import {engineeringObjects,executeSupply,supplyProjection} from './engineering.ts';
import type {EngineeringState} from './engineering-shared.ts';
import {accountingAccess,provisionAccountingStaff,linkAccountingStaff,revokeAccountingStaff,accountingOverview,saveAccountingRecord,accountingRecordStatus} from './accounting.ts';
import {readAccountingUpload,stockReceiptFiles,accountingFiles,uploadAccountingFile,downloadAccountingFile} from './accounting-files.ts';
import {assignInstallerCrew,executeInstaller,installersProjection} from './installers.ts';
import {readInstallerUpload,installerFiles,uploadInstallerFile,downloadInstallerFile,type InstallerFileRuntime} from './installer-files.ts';
import {encrypt,decrypt,visitDeliveryStates,scheduledNotifications,systemControl,notificationStatus,configureNotifications,runNotifications,queueNotificationTest,authorizedDispatch,type NotificationRuntime} from './notifications.ts';
import {Denied,actorOf,getOrder,overview,execute,roles,visible,type Actor,type Order,type Role,type State} from './model.ts';
import {digest,checkWrite,parseBody,responseHeaders} from './api.ts';
import {executeMarketplace,marketplaceOverview} from './marketplace.ts';
import {verifyTelegramPublicData,TelegramIdentityError} from './telegram.ts';
import {customerContact,executeWorkflow,workflowProjection,firstTask} from './workflow.ts';
import {executeInquiry,inquiryProjection} from './inquiries.ts';
import {clientConversation} from './client-conversation.ts';
import {partnerCaseId,partnerInquiryId,type PartnerCase} from './partner-case.ts';
import {partnerObjectPhotos} from './partner-object-photos.ts';
import {crmStore,type CrmStore} from './crm-store.ts';
import {objectCosts,sourceKeys,saveSheet,type Sources,type Sheet} from './object-costs.ts';
import {cashCalendar,saveCash,type CashState} from "./cash-calendar.ts";
import {directorFigures,directorActions} from "./director-center.ts";
import {moscowDay,clientTypes,type ClientType,workflowStages,type WorkflowFields} from './workflow-shared.ts';
import {mergeAttendanceImport,saveAttendance,timesheetOverview,type TimesheetState} from './timesheet.ts';
import {assignableWorkRoles,canRequestWorkRole,isRequestableWorkRole,workAccessRole,staffRoleRequesters} from './work-roles.ts';
type Member={telegram_id:string;name:string;username:string;role:string;status:string;joined_at:number;requested_role?:string|null};
type Identity={telegramId:string;name:string;username:string;authDate:number;replayKey:string};
export type WorkConfig={partnerDemo?:boolean;crmStore?:CrmStore;attendanceImport?:string;workshopRoster?:string;salesBridgeKey?:string;telegramChatToken?:string;sms?:SmsRuntime;corporateMail?:CorporateMailRuntime;botId:string;ownerId:string;knowledge?:KnowledgeRuntime;accountingFiles?:InstallerFileRuntime;installerFiles?:InstallerFileRuntime;notifications?:NotificationRuntime;preview?:boolean;testAdminPassword?:string;/** Local-dev only: enable /work role switcher without Telegram login. Set via P1_OPEN_CABINETS=1. */openCabinets?:boolean;teamReview?:boolean;verify?:(raw:string,botId:string,maxAgeSeconds?:number)=>Promise<Identity>};
type WorkState=TimesheetState & PartnerState & DocumentState & DepartmentState & SecretaryState & CalendarState & BillingState & OperationsState & EngineeringState & WorkshopState & {costSheets?:Sheet[];cash?:CashState;orderRequests?:{key:string;actor:string;digest:string;orderId:string}[];payments?:{id:string;orderId:string;amount:number;at:string;actorId:string}[]};
const staffRoles:readonly Role[]=assignableWorkRoles;
/** Open /work cabinets without Telegram or password login — role is chosen in the UI.
 *  Demo member ids stay outside the real owner id so open sessions never become isOwner. */
export const openCabinetActors=[
 {id:'91001',role:'director',name:'Руководитель'},
 {id:'91012',role:'deputy',name:'Заместитель директора'},
 {id:'91002',role:'manager',name:'Менеджер'},
 {id:'91004',role:'engineer',name:'Инженер'},
 {id:'91008',role:'installer',name:'Монтажник / замерщик'},
 {id:'91005',role:'production',name:'Производство'},
 {id:'91010',role:'accountant',name:'Бухгалтер'},
 {id:'91011',role:'logistician',name:'Логист'},
 {id:'91013',role:'lawyer',name:'Юрист'},
 {id:'91014',role:'marketing',name:'Маркетинг'},
] as const satisfies readonly {id:string;role:Role;name:string}[];
const openCabinetMemberIds=new Set<string>(openCabinetActors.map(actor=>actor.id));
async function ensureOpenRoster(db:D1Database){
 const now=Date.now();
 const statements=openCabinetActors.flatMap(actor=>[
  db.prepare('INSERT OR IGNORE INTO work_members(telegram_id,name,username,role,status,joined_at) VALUES(?,?,?,?,?,?)').bind(actor.id,actor.name,'',actor.role,'active',now),
  db.prepare("UPDATE work_members SET name=?,username=?,role=?,status='active' WHERE telegram_id=?").bind(actor.name,'',actor.role,actor.id)
 ]);
 await db.batch(statements);
 try{
  await db.batch(openCabinetActors.map(actor=>db.prepare('UPDATE work_members SET requested_role=NULL WHERE telegram_id=?').bind(actor.id)));
 }catch{/* Older local D1 snapshots may not have requested_role yet. */}
}
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{...responseHeaders,Vary:'Cookie, Authorization, X-P1-Expected-Member, X-P1-View-Role, X-P1-View-Member'}});
const exact=(b:Record<string,unknown>,keys:string[])=>{if(Object.keys(b).some(k=>!keys.includes(k)))throw new Denied(400,'Недопустимые поля запроса');};
function text(value:unknown,max=200,required=false){if(typeof value!=='string'||value.length>max||(required&&!value.trim()))throw new Denied(400,'Проверьте текстовые поля');return value.trim();}
function assigneeName(value:unknown){if(typeof value!=='string')throw new Denied(400,'Укажите имя ответственного');const name=value.trim();if(name.length>120||value!==''&&!name)throw new Denied(400,'Имя ответственного должно содержать от 1 до 120 символов');return name;}
function integer(value:unknown,min=0,max=100000000){if(typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max)throw new Denied(400,'Проверьте числовые значения');return value;}
function date(value:unknown){const s=text(value,10,true),d=new Date(s+'T12:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)throw new Denied(400,'Проверьте дату');return s;}
function record(state:State,a:Actor,action:string,orderId:string|null,result:string){state.audit.push({id:crypto.randomUUID(),at:new Date().toISOString(),actorId:a.id,action,orderId,result});}
function actorId(id:string){return 'tg-'+id;}
function browserSessionTokens(req:Request){
 const bearer=req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9-]{72})$/)?.[1];
 const secure=new URL(req.url).protocol==='https:';
 const cookies=(req.headers.get('cookie')||'').split(';').map(value=>value.trim());
 const read=(name:string)=>cookies.find(value=>value.startsWith(name+'='))?.slice(name.length+1);
 const cookie=read(secure?'__Host-p1_work':'p1_work_local');
 const appCookie=read(secure?'__Host-p1_app':'p1_app_local');
 return {bearer,cookie,appCookie};
}
function sessionToken(req:Request){const {bearer,cookie,appCookie}=browserSessionTokens(req);return bearer||appCookie||cookie;}
async function retireOwnerPassword(db:D1Database,ownerId:string){
 const id='owner-password-retired:'+ownerId;
 await db.prepare('CREATE TABLE IF NOT EXISTS work_access_updates(id TEXT PRIMARY KEY)').run();
 if(await db.prepare('SELECT id FROM work_access_updates WHERE id=?').bind(id).first())return;
 await passwordTables(db);
 await smsTables(db);
 await db.batch([
  db.prepare('DELETE FROM work_sessions WHERE telegram_id=? AND NOT EXISTS(SELECT 1 FROM work_access_updates WHERE id=?)').bind(ownerId,id),
  db.prepare('DELETE FROM work_password_accounts WHERE telegram_id=? AND NOT EXISTS(SELECT 1 FROM work_access_updates WHERE id=?)').bind(ownerId,id),
  db.prepare('DELETE FROM work_phone_accounts WHERE telegram_id=? AND NOT EXISTS(SELECT 1 FROM work_access_updates WHERE id=?)').bind(ownerId,id),
  db.prepare('INSERT OR IGNORE INTO work_access_updates(id) VALUES(?)').bind(id)
 ]);
}

async function persistSalesFeed(db:D1Database,leads:Lead[]){
   const row=await db.prepare('SELECT payload,version FROM work_records WHERE id=?').bind('p1').first<{payload:string;version:number}>();
   if(!row)throw new Denied(503);
   const state=JSON.parse(row.payload) as WorkState;
   const managers=await db.prepare("SELECT telegram_id FROM work_members WHERE status='active' AND role='manager'").all<{telegram_id:string}>();
   const imported=mergeTelegramSales(state,leads,managers.results.map(m=>'tg-'+m.telegram_id));
   if(imported){
    const saved=await db.prepare('UPDATE work_records SET payload=?,version=version+1 WHERE id=? AND version=?').bind(JSON.stringify(state),'p1',row.version).run();
    if(!saved.meta.changes)throw new Denied(409);
   }
   const ids=new Set((state.inquiries||[]).filter(item=>item.createdBy==='telegram-secretary').map(item=>item.id));
   const accepted=(leads).filter(lead=>lead&&ids.has(lead.id)&&typeof lead.name==='string'&&typeof lead.text==='string'&&typeof lead.receipt==='string');
   await importTelegramSalesChats(db,accepted);
   return {imported,confirmed:accepted.map(lead=>lead.receipt)};
}

async function customerToken(db:D1Database,config:WorkConfig){
 if(config.telegramChatToken)return config.telegramChatToken;
 if(!config.notifications?.encryptionKey)return undefined;
 await db.prepare('CREATE TABLE IF NOT EXISTS work_customer_bot(id INTEGER PRIMARY KEY, ciphertext TEXT NOT NULL, iv TEXT NOT NULL)').run();
 const row=await db.prepare('SELECT ciphertext,iv FROM work_customer_bot WHERE id=1').first<{ciphertext:string;iv:string}>();
 return row?decrypt(row,config.notifications.encryptionKey,'p1-customer-bot-v1'):undefined;
}

function dashboard(state:WorkState,actor:Actor,activeActors:Actor[]){
   const data=overview(state,actor),work=workflowProjection(state,actor);
   for(const o of data.orders){if(actor.role==='manager'){delete o.contract;delete o.paid;delete o.balance;}delete o.purchase;delete o.cost;delete o.profit;o.documents=[];Object.assign(o,work.fields[String(o.id)]);}
   if(actor.role==='manager'){delete data.summary.contract;delete data.summary.paid;}delete data.summary.cost;delete data.summary.profit;
   return {...data,inquiries:inquiryProjection(state,actor),summary:{...data.summary,...work.workflow},tasks:work.tasks,taskObjects:work.taskObjects,timeline:work.timeline,staff:['director','manager','accountant'].includes(actor.role)?activeActors.filter(a=>!['customer','partner'].includes(a.role)).map(({id,name,role})=>({id,name,role})):[],payments:['director','accountant'].includes(actor.role)?state.payments!.filter(p=>data.orders.some(o=>o.id===p.orderId)):[]};
  };

export async function checkWorkspaces(db:D1Database){
 const row=await db.prepare("SELECT payload FROM work_records WHERE id='p1'").first<{payload:string}>();
 if(!row)throw Error('Missing CRM data');
 const members=(await db.prepare("SELECT telegram_id,name,role FROM work_members WHERE status='active'").all<Member>()).results;
 const active=members.filter(m=>Object.hasOwn(roles,m.role));
 const actors:Actor[]=active.map(m=>({id:actorId(m.telegram_id),name:m.name,role:workAccessRole(m.role as Role),active:true,executionOnly:m.role==='engineer'}));
 const state=JSON.parse(row.payload) as WorkState;
 state.actors=actors;state.working=true;state.payments??=[];
 return members.filter(m=>!['customer','partner'].includes(m.role)).map(m=>{
  let ok=false;
  try{
   const actor=actorOf(state,actorId(m.telegram_id));
   const data=dashboard(state,actor,actors);
   ok=data.actor.id===actor.id&&data.actor.role===workAccessRole(m.role)&&
    data.orders.every(o=>!('cost' in o||'profit' in o||'purchase' in o)&&
     (!['engineer','manager'].includes(m.role)||!('contract' in o||'paid' in o||'balance' in o)));
  }catch{ok=false}
  return {telegram_id:m.telegram_id,role:m.role,ok};
 });
}

export async function handleWork(req:Request,path:string[],db:D1Database,config:WorkConfig){
 try{
  const localPassword=!!config.preview&&['localhost','127.0.0.1','[::1]'].includes(new URL(req.url).hostname)?config.testAdminPassword:undefined;
  const openCabinets=!!config.openCabinets&&!localPassword;
  if(openCabinets&&!/^\d{1,16}$/.test(config.ownerId))config={...config,ownerId:'10001'};
  if(config.notifications)config={...config,notifications:{...config.notifications,ownerId:config.ownerId}};
  let route=path.join('/');
  if(config.crmStore&&req.method==='POST'&&['inbox-clock','telegram-sales-import','telegram-chat-webhook','instagram-inbox','telegram-file-restore','sales-mail-sync','sales-mail-owner-check'].includes(route))
   throw new Denied(409,'Используйте входящий API CRM');
  if(localPassword&&['auth','browser-auth','open-session','sms-auth-start','sms-auth-finish','call-auth-start','call-auth-finish','browser-code'].includes(route))throw new Denied(403,'В тестовой сборке доступен только вход по логину и паролю');
  if(req.method==='GET'&&route==='app-build')return reply({build});
  let recordKey='p1';
  if(req.method==='POST'&&route==='inbox-clock'){
   const key=req.headers.get('X-P1-Clock');
   if(!key||key.length>512)throw new Denied(403);
   const hash=await digest(key);
   const expected='0'.repeat(64);
   let diff=0;
   for(let i=0;i<64;i++)diff|=hash.charCodeAt(i)^expected.charCodeAt(i);
   if(diff)throw new Denied(403);
   exact(await parseBody(req),[]);
   if(!config.corporateMail||!config.installerFiles||!config.notifications)throw new Denied(503);
   const now=Date.now();
   await db.prepare('CREATE TABLE IF NOT EXISTS work_inbox_clock_runs(started INTEGER PRIMARY KEY, finished INTEGER, routed INTEGER, notices INTEGER)').run();
   const claim=await db.prepare('INSERT OR IGNORE INTO work_inbox_clock_runs(started) SELECT ? WHERE NOT EXISTS(SELECT 1 FROM work_inbox_clock_runs WHERE started>?)').bind(now,now-120000).run();
   if(!claim.meta.changes)return reply({skipped:true});
   let routed=-1;
   try{
    await importSalesMail(db,config.corporateMail,config.installerFiles);
    routed=(await routeSalesMail(db)).length;
   }catch{/* Retry on next tick. Still process existing alerts. */}
   const notices=await runNotifications(db,config.notifications,{mailOnly:true}).then(()=>1,()=>0);
   await db.prepare('UPDATE work_inbox_clock_runs SET finished=?,routed=?,notices=? WHERE started=?').bind(Date.now(),routed,notices,now).run();
   await db.prepare('DELETE FROM work_inbox_clock_runs WHERE started<?').bind(now-30*86400000).run();
   const backupOK=await backupTick(db,config.installerFiles.bucket,config.notifications.encryptionKey).catch(()=>false);
   await monitor(db,config.notifications,config.botId,()=>checkWorkspaces(db),Date.now(),backupOK).catch(()=>console.error('CRM monitor did not complete'));
   if(routed<0||!notices)throw new Denied(503);
   return reply({ok:true,routed});
  }
  if(req.method==='POST'&&route==='phoenix-hook')return reply(await phoenixWebhook(db,req));
  if(req.method==='POST'&&route==='telegram-sales-import'){
   const key=config.salesBridgeKey;
   const encode=(value:string)=>new TextEncoder().encode(value);
   const expected=encode(await digest('Bearer '+key));
   const received=encode(await digest(req.headers.get('Authorization')||''));
   if(!key||!(crypto.subtle as SubtleCrypto & {timingSafeEqual(a:Uint8Array,b:Uint8Array):boolean}).timingSafeEqual(expected,received))throw new Denied(403);
   const {leads}=await parseBody(req,250000);
   if(!Array.isArray(leads)||leads.length>50)throw new Denied(400);
   const result=await persistSalesFeed(db,leads as Lead[]);
   if(result.confirmed.length&&config.notifications)try{await runNotifications(db,config.notifications)}catch{/* Scheduled dispatch recovers pending deliveries. */}
   return reply(result);
  }
  if(req.method==='POST'&&route==='telegram-chat-webhook'){
   const result=await receiveTelegramChat(req,db,await customerToken(db,config),config.botId,config.installerFiles);
   if('lead' in result&&result.lead&&config.notifications)await runNotifications(db,config.notifications,{mailOnly:true}).catch(()=>null);
   return reply({ok:true});
  }
  if(req.method==='POST'&&['social-check','instagram-inbox','telegram-file-restore'].includes(route)){
   if(!await authorizedDispatch(req,config.notifications))throw new Denied();
   if(route==='social-check')return reply(await customerCheck(await customerToken(db,config),config.botId,new URL(req.url).origin));
   const b=await parseBody(req,15000000);
   if(route==='telegram-file-restore'){
    const botId=chatBotId(await customerToken(db,config),config.botId);
    if(!botId||!config.installerFiles||typeof b.chat!=='string'||typeof b.key!=='string'||typeof b.filename!=='string'||typeof b.base64!=='string')throw new Denied(400);
    return reply(await restoreTelegramFile(db,config.installerFiles,botId,b.chat,b.key,b.filename,Uint8Array.from(atob(b.base64),c=>c.charCodeAt(0))));
   }
   if(typeof b.username!=='string'||!/^\w[\w.]{0,29}$/.test(b.username)||typeof b.key!=='string'||!b.key||b.key.length>250||typeof b.text!=='string'||!b.text.trim()||b.text.length>4096)throw new Denied(400);
   const file=typeof b.filename==='string'&&typeof b.base64==='string'?{name:b.filename,data:Uint8Array.from(atob(b.base64),c=>c.charCodeAt(0))}:undefined;
   const lead=await socialLead(db,{channel:'Instagram',chat:b.username.toLowerCase(),name:'@'+b.username,key:b.key,text:b.text,at:Date.now(),file},config.installerFiles);
   const notices=await runNotifications(db,config.notifications,{mailOnly:true}).catch(()=>({status:'pending'}));
   return reply({...lead,notices});
  }
  if(!config.partnerDemo&&!config.preview&&!openCabinets&&/^\d{1,16}$/.test(config.ownerId))await retireOwnerPassword(db,config.ownerId);
  if((req.headers.get('X-P1-View-Role')||req.headers.get('X-P1-View-Member'))&&req.method!=='GET'&&!(req.method==='POST'&&route==='knowledge-search'))throw new Denied(403,'Режим просмотра: изменения отключены');
  if(req.method==='GET'&&route==='status'){
   const telegram=/^\d{5,16}$/.test(config.botId)&&/^\d{1,16}$/.test(config.ownerId);
   // Use only the same public boolean exposed by sms-status. Older installations
   // without the table fall back to the original phone setup request.
   const status:{preview:boolean;openCabinets?:boolean;actors?:{id:string;role:string;name:string;label:string}[];phoneReady?:boolean;partnerDemo?:true}={preview:!!config.preview,...(config.partnerDemo?{partnerDemo:true as const}:{})};
   if(new URL(req.url).searchParams.get('login')==='1'&&!sessionToken(req)){
    try{status.phoneReady=!!await db.prepare("SELECT 1 FROM work_sms_settings WHERE id='smsru'").first()}
    catch{/* sms-status initializes missing tables on first use. */}
   }
   if(openCabinets){
    await ensureOpenRoster(db);
    status.openCabinets=true;
    status.actors=openCabinetActors.map(actor=>({id:actor.id,role:actor.role,name:actor.name,label:roles[actor.role]}));
    return reply({configured:true,...status});
   }
   if(telegram||localPassword)return reply({configured:true,...status});
   await passwordTables(db);
   const account=await db.prepare('SELECT 1 AS n FROM work_password_accounts LIMIT 1').first();
   return reply({configured:!!account,...status});
  }
  if(route==='auth'&&(!/^\d{5,16}$/.test(config.botId)||!/^\d{1,16}$/.test(config.ownerId)))throw new Denied(503,'Подключение Telegram ещё не настроено');
  if(req.method==='POST'&&route==='register-document-import'){if(!await authorizedDispatch(req,config.notifications))throw new Denied();checkWrite(req);return reply(await importRegisterDocument(db,config.ownerId,await parseBody(req,14100000),config.accountingFiles));}
  if(req.method==='POST'&&['knowledge-import','knowledge-check'].includes(route)){if(!await authorizedDispatch(req,config.notifications))throw new Denied();if(route==='knowledge-import')return reply(await importKnowledge(req,db,config.knowledge));exact(await parseBody(req),[]);const overview=await knowledgeOverview(db,config.knowledge);if(!overview.documents.length)return reply({...overview,test:'empty'});const doc=overview.documents.find(d=>d.brand==='ALUMARK')||overview.documents[0];const result=await generateKnowledgeAnswer(db,{query:'ALM770093',brand:doc.brand},config.knowledge);return reply({...overview,test:result.found?'answered':'not_found',sources:result.sources.length});}
  if(req.method==='POST'&&route==='accounting-provision'){if(!await authorizedDispatch(req,config.notifications))throw new Denied();return reply(await provisionAccountingStaff(db,await parseBody(req)));}
  if(req.method==='POST'&&['bill-mail-claim','bill-mail-result'].includes(route)){
   if(!await authorizedDispatch(req,config.notifications))throw new Denied();
   const body=await parseBody(req);
   if(route==='bill-mail-claim'){exact(body,[]);return reply({message:await claimBillMail(db)});}
   exact(body,['id','status','messageId']);return reply(await confirmBillMail(db,body));
  }
  if(req.method==='POST'&&['supplier-mail-claim','supplier-mail-result'].includes(route)){
   if(!await authorizedDispatch(req,config.notifications))throw new Denied();
   const body=await parseBody(req);
   if(route==='supplier-mail-claim'){exact(body,[]);return reply({message:await claimSupplierMail(db)});}
   exact(body,['id','status','messageId']);return reply(await confirmSupplierMail(db,body));
  }
  if(req.method==='POST'&&route==='sales-mail-check'){
   if(!await authorizedDispatch(req,config.notifications))throw new Denied();
   exact(await parseBody(req),[]);
   return reply(await runNotifications(db,config.notifications,{mailOnly:true}));
  }
  if(req.method==='POST'&&route==='sales-mail-dispatch'){
   if(!await authorizedDispatch(req,config.notifications)||!config.corporateMail||!config.installerFiles)throw new Denied();
   exact(await parseBody(req),[]);
   const counts=await importSalesMail(db,config.corporateMail,config.installerFiles);
   const ids=await routeSalesMail(db);
   if(config.notifications&&ids.length){
    const notices=await runNotifications(db,config.notifications,{mailOnly:true}).catch(()=>({status:'pending'}));
    return reply({...counts,notices});
   }
   return reply(counts);
  }
  if(req.method==='POST'&&route==='notifications-dispatch'){if(!await authorizedDispatch(req,config.notifications))throw new Denied();exact(await parseBody(req),[]);
   if(!config.corporateMail?.inbox||!config.installerFiles)return reply(await scheduledNotifications(db,config.notifications));
   const salesMail=await importSalesMail(db,config.corporateMail,config.installerFiles).catch(()=>({error:'Не удалось обновить продажи из почты'}));
   await routeSalesMail(db).catch(()=>null);
   const notifications=await scheduledNotifications(db,config.notifications);
   try{return reply({...notifications,salesMail,vidnal:await importVidnal(db,config.corporateMail,config.installerFiles)})}
   catch{return reply({...notifications,salesMail,vidnal:{error:'Импорт почты не завершён'}})}}
  if(req.method==='POST'&&(path[0]==='demo-object-photos'||path[0]==='order-supplier-mail'||(path[0]==='supplier-dossier'&&path[2]==='upload')||['installer-file-upload','accounting-file-upload','engineering-file-upload','stock-file-upload','driver-file-upload','coating-file-upload','supplier-file-upload','procurement-supplier-file-upload','procurement-buyer-file-upload','measurement-file-upload','installation-report-upload','party-file-upload','department-file-upload','legal-file-upload','register-file-upload','processor-file-upload','private-partner-file-upload','presentation-file-upload','corporate-mail-send','phoenix-mail-send'].includes(route))){if(req.headers.get('origin')!==new URL(req.url).origin)throw new Denied();if(!req.headers.get('content-type')?.startsWith('multipart/form-data;'))throw new Denied(415);}
  else if(req.method==='POST')checkWrite(req);
  if(req.method==='POST'&&route==='sms-auth-start'){
   const b=await parseBody(req);exact(b,['phone']);return reply(await startSms(db,b.phone,req.headers.get('CF-Connecting-IP')||'unknown',config.sms));
  }
  if(req.method==='POST'&&route==='sms-auth-finish'){
   const b=await parseBody(req);exact(b,['challenge','code']);
   const result=await finishSms(db,b.challenge,b.code,config.sms);
   if(!('token' in result))throw new Denied(401);
   const m=await db.prepare("SELECT * FROM work_members WHERE telegram_id=? AND status='active'").bind(result.memberId).first<Member>();
   if(!m)throw new Denied(401);
   const secure=new URL(req.url).protocol==='https:';
   return Response.json({member:safeMember(m),isOwner:m.telegram_id===config.ownerId&&m.role==='director'},{headers:{...responseHeaders,'Set-Cookie':`${secure?'__Host-p1_app':'p1_app_local'}=${result.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${result.maxAge}${secure?'; Secure':''}`}});
  }
  if(req.method==='GET'&&route==='sms-status'){await smsTables(db);return reply({configured:!!await db.prepare("SELECT id FROM work_sms_settings WHERE id='smsru'").first()});}
  if(req.method==='POST'&&route==='call-auth-start'){const b=await parseBody(req);exact(b,['phone']);return reply(await callStart(db,b.phone,req.headers.get('CF-Connecting-IP')||'unknown',config.sms));}
  if(req.method==='POST'&&route==='call-auth-finish'){const b=await parseBody(req);exact(b,['challenge']);const result=await callFinish(db,b,config.sms);if('pending' in result)return reply(result);if(!('token' in result)||!result.member)throw new Denied(401);const m=result.member,secure=new URL(req.url).protocol==='https:';return Response.json({member:safeMember(m),isOwner:m.telegram_id===config.ownerId&&m.role==='director'},{headers:{...responseHeaders,'Set-Cookie':`${secure?'__Host-p1_app':'p1_app_local'}=${result.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secure?'; Secure':''}`}});}
  if(req.method==='POST'&&route==='password-auth'){
   const b=await parseBody(req);exact(b,['login','password']);const ip=req.headers.get('CF-Connecting-IP')||'unknown',result=localPassword?await loginTestAdmin(db,b,ip,localPassword,config.ownerId):await loginPassword(db,b,ip,config.partnerDemo?'':config.ownerId),m=await db.prepare('SELECT * FROM work_members WHERE telegram_id=?').bind(result.telegramId).first<Member>();if(!m||m.status!=='active')throw new Denied(401);const secure=new URL(req.url).protocol==='https:';
   return Response.json({member:safeMember(m),isOwner:m.telegram_id===config.ownerId&&m.role==='director'},{headers:{...responseHeaders,'Set-Cookie':`${secure?'__Host-p1_app':'p1_app_local'}=${result.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${passwordSessionSeconds}${secure?'; Secure':''}`}});
  }
  if(req.method==='POST'&&route==='browser-auth'){
   const b=await parseBody(req);exact(b,['code']);const result=await redeemBrowserCode(db,b.code),m=result.member,secure=new URL(req.url).protocol==='https:';
   return Response.json({session:result.token,member:safeMember(m),isOwner:m.telegram_id===config.ownerId&&m.role==='director'&&m.status==='active'},{headers:{...responseHeaders,Vary:'Cookie, Authorization, X-P1-View-Role, X-P1-View-Member','Set-Cookie':`${secure?'__Host-p1_app':'p1_app_local'}=${result.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.max(0,Math.floor((result.expires-Date.now())/1000))}${secure?'; Secure':''}`}});
  }
  if(req.method==='POST'&&route==='auth'){
   const b=await parseBody(req);let identity:Identity;
   if(config.preview&&b.previewId!==undefined){exact(b,['previewId']);if(!['owner','employee'].includes(String(b.previewId)))throw new Denied(400);identity={telegramId:b.previewId==='owner'?config.ownerId:'10002',name:b.previewId==='owner'?'Проверка руководителя':'Проверка сотрудника',username:'',authDate:Math.floor(Date.now()/1000),replayKey:crypto.randomUUID()};}
   else{
    exact(b,['initData']);if(typeof b.initData!=='string')throw new Denied(401,'Откройте приложение из Telegram');
    const verify=config.verify??((raw:string,bot:string,age=300)=>verifyTelegramPublicData(raw,bot,undefined,undefined,age));
    try{identity=await verify(b.initData,config.botId);}catch(e){
     const code=e instanceof TelegramIdentityError?e.code:'verification_failed';
     // Expired launch data may identify an existing session, never create one.
     if(code==='expired'){
      const current=sessionToken(req);if(current?.length===72){const resumed=await db.prepare('SELECT telegram_id FROM work_sessions WHERE token_hash=? AND expires>?').bind(await digest(current),Date.now()).first<{telegram_id:string}>();
       if(resumed){let signed:Identity|null=null;try{signed=await verify(b.initData,config.botId,28800)}catch{}if(signed?.telegramId===resumed.telegram_id){const m=await db.prepare('SELECT * FROM work_members WHERE telegram_id=?').bind(resumed.telegram_id).first<Member>();if(m&&m.status!=='revoked'&&(m.telegram_id!==config.ownerId||m.role==='director'&&m.status==='active'))return reply({session:current,member:safeMember(m),isOwner:m.telegram_id===config.ownerId&&m.role==='director'&&m.status==='active'});}}
      }
     }
     console.info('P1 Telegram auth rejected',JSON.stringify({reason:code}));
     const messages:Record<string,string>={expired:'Окно Telegram открыто давно. Полностью закройте CRM крестиком и откройте её снова кнопкой в служебном боте.',missing_signature:'Telegram не передал подпись входа. Обновите Telegram и заново откройте CRM кнопкой в служебном боте.',missing_data:'Откройте CRM кнопкой в служебном боте Telegram — обычная ссылка не передаёт данные входа.',future_date:'Telegram передал некорректное время входа. Закройте CRM и откройте заново.'};
     return reply({error:messages[code]||'Подпись Telegram не прошла проверку. Откройте CRM заново из служебного бота.',code:'telegram_'+code},401);
    }
   }
   const now=Date.now(),hash=await digest(identity.replayKey);
   const consumed=await db.prepare('INSERT OR IGNORE INTO work_replays(signature_hash,expires) VALUES(?,?)').bind(hash,(identity.authDate+300)*1000).run();
   if(consumed.meta.changes!==1){
    // A reload may resume only the already authenticated same Telegram user.
    // Possession of a previously used initData alone never creates a session.
    const current=sessionToken(req);if(current?.length===72){const resumed=await db.prepare('SELECT telegram_id FROM work_sessions WHERE token_hash=? AND expires>?').bind(await digest(current),now).first<{telegram_id:string}>();if(resumed?.telegram_id===identity.telegramId){const m=await db.prepare('SELECT * FROM work_members WHERE telegram_id=?').bind(identity.telegramId).first<Member>();if(m&&m.status!=='revoked')return reply({session:current,member:safeMember(m),isOwner:m.telegram_id===config.ownerId&&m.role==='director'&&m.status==='active'});}}
    throw new Denied(409,'Этот вход уже использован. Откройте приложение заново.');
   }
   const existing=await db.prepare('SELECT telegram_id FROM work_members WHERE telegram_id=?').bind(identity.telegramId).first();
   if(!existing){const count=await db.prepare('SELECT COUNT(*) AS n FROM work_members').first<{n:number}>();if((count?.n??0)>=500)throw new Denied(429,'Новые подключения временно приостановлены');}
   const owner=identity.telegramId===config.ownerId;
   await db.batch([
    db.prepare('INSERT OR IGNORE INTO work_members(telegram_id,name,username,role,status,joined_at) VALUES(?,?,?,?,?,?)').bind(identity.telegramId,identity.name,identity.username,owner?'director':'pending',owner?'active':'pending',now),
    db.prepare('UPDATE work_members SET name=?,username=? WHERE telegram_id=?').bind(identity.name,identity.username,identity.telegramId),
    db.prepare('DELETE FROM work_replays WHERE expires<?').bind(now),
    db.prepare('DELETE FROM work_sessions WHERE expires<?').bind(now)
   ]);
   const member=await db.prepare('SELECT * FROM work_members WHERE telegram_id=?').bind(identity.telegramId).first<Member>();
   if(!member||member.status==='revoked')throw new Denied(403,'Доступ отозван руководителем');
   if(owner&&(member.role!=='director'||member.status!=='active'))throw new Denied(403,'Проверьте настройку руководителя');
   const token=crypto.randomUUID()+crypto.randomUUID();await db.prepare('INSERT INTO work_sessions(token_hash,telegram_id,expires) VALUES(?,?,?)').bind(await digest(token),identity.telegramId,now+8*3600000).run();
   const secure=new URL(req.url).protocol==='https:';
   return Response.json({session:token,member:safeMember(member),isOwner:owner},{headers:{...responseHeaders,Vary:'Cookie, Authorization, X-P1-View-Role, X-P1-View-Member','Set-Cookie':`${secure?'__Host-p1_work':'p1_work_local'}=${token}; Path=/; HttpOnly; SameSite=${secure?'None; Secure':'Lax'}; Max-Age=28800`}});
  }
  if(req.method==='POST'&&route==='logout'){
   exact(await parseBody(req),[]);
   const {bearer,cookie,appCookie}=browserSessionTokens(req);
   const tokens=[...new Set([bearer,cookie,appCookie])].filter((value):value is string=>!!value&&/^[A-Za-z0-9-]{72}$/.test(value));
   const removals=await Promise.all(tokens.map(async value=>db.prepare('DELETE FROM work_sessions WHERE token_hash=?').bind(await digest(value))));
   if(removals.length)await db.batch(removals);
   const secure=new URL(req.url).protocol==='https:';
   const headers=new Headers(responseHeaders);
   headers.append('Set-Cookie',`${secure?'__Host-p1_work':'p1_work_local'}=; Path=/; HttpOnly; SameSite=${secure?'None; Secure':'Lax'}; Max-Age=0`);
   headers.append('Set-Cookie',`${secure?'__Host-p1_app':'p1_app_local'}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure?'; Secure':''}`);
   return Response.json({ok:true},{headers});
  }
  if(req.method==='POST'&&route==='open-session'){
   if(!openCabinets)throw new Denied(400,'Открытый режим кабинетов выключен');
   const b=await parseBody(req);exact(b,['role']);
   if(typeof b.role!=='string'||!openCabinetActors.some(actor=>actor.role===b.role))throw new Denied(400,'Неизвестная роль кабинета');
   await ensureOpenRoster(db);
   const actor=openCabinetActors.find(entry=>entry.role===b.role)!;
   const member=await db.prepare('SELECT * FROM work_members WHERE telegram_id=?').bind(actor.id).first<Member>();
   if(!member||member.status!=='active')throw new Denied(503,'Не удалось открыть кабинет роли');
   const now=Date.now(),token=crypto.randomUUID()+crypto.randomUUID();
   await db.batch([
    db.prepare('DELETE FROM work_sessions WHERE expires<?').bind(now),
    db.prepare('INSERT INTO work_sessions(token_hash,telegram_id,expires) VALUES(?,?,?)').bind(await digest(token),actor.id,now+8*3600000)
   ]);
   const secure=new URL(req.url).protocol==='https:';
   // Local demo cabinets never receive owner privileges; synthetic members are view scopes only.
   return Response.json({session:token,member:safeMember(member),isOwner:false,openCabinets:true},{headers:{...responseHeaders,Vary:'Cookie, Authorization, X-P1-View-Role, X-P1-View-Member','Set-Cookie':`${secure?'__Host-p1_work':'p1_work_local'}=${token}; Path=/; HttpOnly; SameSite=${secure?'None; Secure':'Lax'}; Max-Age=28800`}});
  }
  const token=sessionToken(req);if(!token||token.length!==72)throw new Denied(401,'Откройте P1 CONTROL из служебного бота');
  const tokenHash=await digest(token);
  const member=await db.prepare('SELECT m.* FROM work_sessions s LEFT JOIN work_members m ON m.telegram_id=s.telegram_id WHERE s.token_hash=? AND s.expires>?').bind(tokenHash,Date.now()).first<Member>();
  if(!member)throw new Denied(401,'Вход завершён. Откройте приложение заново.');
  if(!member.telegram_id||member.status==='revoked')throw new Denied(403,'Доступ отозван руководителем');
  const expectedMember=req.headers.get('X-P1-Expected-Member');
  if(expectedMember&&expectedMember!==actorId(member.telegram_id))throw new Denied(401,'Сеанс принадлежит другому аккаунту. Войдите со своим логином.');
  const teamReviewEnabled=false;
  const internal=member.status==='active'&&Object.hasOwn(roles,member.role)&&!['customer','partner'].includes(member.role);
  const effectiveRole=workAccessRole(member.role as Role);
  const openCabinetSession=openCabinets&&openCabinetMemberIds.has(member.telegram_id);
  // Open-cabinet demo identities never map to CRM owner admin, even if ids were misconfigured.
  const isOwner=!openCabinetSession&&member.telegram_id===config.ownerId&&member.role==='director'&&member.status==='active';
  if(openCabinetSession&&req.method!=='GET'&&!(req.method==='POST'&&route==='knowledge-search'))throw new Denied(403,'Режим просмотра: изменения отключены');
  const partnerPreview=path[0]==='partner-workspace';
  let partnerName='Феникс';
  if(partnerPreview){
   if(!isOwner||path.length!==3)throw new Denied(403);
   if(path[1]!=='phoenix'){
    const registry=await db.prepare('SELECT payload FROM work_records WHERE id=?').bind('p1').first<{payload:string}>();
    const organization=registry&&(JSON.parse(registry.payload) as PartnerState).privatePartners?.find(p=>p.id===path[1]);
    if(!organization)throw new Denied(403);
    partnerName=organization.name;
   }
   route=path[2];
   const allowed=req.method==='GET'
    ? ['me','team','overview','calendar','equipment','workshop','installation-objects']
    : ['inquiry-create','inquiry-update','inquiry-convert','inquiry-stage','equipment-save','workshop-contact-save','create','details','note','workflow','task-create','task-complete','task-reschedule'];
   if(!allowed.includes(route)||req.headers.has('X-P1-View-Member'))throw new Denied(403);
   if(route==='me')return reply({member:{...safeMember(member),name:'Руководитель · '+partnerName},isOwner:true});
   if(route==='team')return reply({members:[]});
   recordKey='partner:'+path[1];
   config={...config,salesBridgeKey:undefined,notifications:undefined};
  }
  const viewRole=req.headers.get('X-P1-View-Role')||'',viewMember=req.headers.get('X-P1-View-Member')||'',viewing=!!(viewRole||viewMember);
  if(internal&&!partnerPreview&&!viewing){
   if(req.method==='GET'){
    if(path.length===1)await guard(db,member,isOwner,route,path);
    if(route==='security-feed'){
     if(!isOwner)throw new Denied();
     return reply(await securityFeed(db,member.telegram_id));
    }
   }
  }
  if(route==='security-read'){
   if(!isOwner||viewing||partnerPreview||req.method!=='POST')throw new Denied();
   const {through}=await parseBody(req);
   return reply(await markSecurityRead(db,member.telegram_id,through));
  }
  async function checkedFile(response:Response){
   if(member&&response.ok&&internal&&!viewing&&!partnerPreview)await guard(db,member,isOwner,route,path);
   return response;
  }
  let viewActor:Actor|null=null;
  if(viewing){
   if(!isOwner)throw new Denied(403,'Просмотр рабочих ролей доступен только руководителю');
   if(!isRequestableWorkRole(viewRole))throw new Denied(400,'Выберите рабочую роль');
   if(req.method!=='GET'&&!(req.method==='POST'&&route==='knowledge-search'))throw new Denied(403,'Режим просмотра: вернитесь в кабинет руководителя для сохранения изменений');
   const readable=['dispatch-board','seo-monitoring','telegram-chats','telegram-chat','corporate-mail','presentations','legal','departments','driver-files','equipment','coating','billing','calendar','secretary','logistics','directory','suppliers','procurement-suppliers','procurement-buyers','stock','workshop-receipt-summary','me','overview','engineering','object-coordination','accounting','workshop','workshop-timesheet','installation-objects','installers','marketplace','knowledge','knowledge-search'];
   if(!readable.includes(route)&&!['demo-object-photos','presentation-file','legal-source','legal-file','register-file','department-file','engineering-file','accounting-file','installer-file','object-documents','driver-file','stock-file','coating-file','supplier-file','procurement-supplier-file','procurement-buyer-file','measurement-file','party-file','knowledge-page','knowledge-pdf'].includes(path[0]))throw new Denied(403,'Этот раздел недоступен в режиме просмотра');
   if(viewMember){
    if(!/^[1-9]\d{0,15}$/.test(viewMember))throw new Denied(400,'Выберите сотрудника');
    const selected=await db.prepare("SELECT * FROM work_members WHERE telegram_id=? AND status='active'").bind(viewMember).first<Member>();
    if(!selected||selected.role!==viewRole)throw new Denied(403,'Сотрудник больше не доступен в выбранной роли');
    viewActor={id:actorId(selected.telegram_id),name:selected.name,role:workAccessRole(selected.role as Role),active:true,executionOnly:selected.role==='engineer'};
   }else viewActor={id:'view-'+viewRole,name:'Просмотр интерфейса',role:workAccessRole(viewRole as Role),active:true,executionOnly:viewRole==='engineer'};
  }
  if(member.status==='active'&&member.role==='accountant'){
   await smsTables(db);
   const verified=await db.prepare('SELECT 1 AS ok FROM work_accountant_sessions s JOIN work_accountant_approvals a ON a.phone=s.phone JOIN work_phone_accounts p ON p.phone=a.phone AND p.telegram_id=a.telegram_id WHERE s.token_hash=? AND a.telegram_id=?').bind(tokenHash,member.telegram_id).first();
   if(!verified)throw new Denied(403,'Для бухгалтера требуется подтверждение номера руководителем и вход по звонку');
  }
  if(req.method==='GET'&&route==='foundation-session'){
   if(!internal||viewing||partnerPreview||openCabinetMemberIds.has(member.telegram_id))throw new Denied(403);
   return reply({id:actorId(member.telegram_id),role:member.role});
  }
  if(req.method==='GET'&&route==='procurement-pilot'){
   if(!internal||viewing||partnerPreview||member.role!=='director'||openCabinetMemberIds.has(member.telegram_id))throw new Denied(403);
   if(!config.crmStore)throw new Denied(503,'Тестовый контур закупок не подключён');
   return reply(await crmStore(config.crmStore,'/procurement-pilot/latest'));
  }
  if(route==='speed'){
   if(!internal||viewing||partnerPreview)throw new Denied(403);
   if(req.method==='GET'&&isOwner)return reply(await speedReport(db));
   if(req.method!=='POST')throw new Denied(403);
   await measure(db,await parseBody(req,4096));
   return reply({ok:true});
  }
  if(route==='workspace-loaded'&&req.method==='POST'){
   if(!internal||viewing||partnerPreview)throw new Denied();
   const body=await parseBody(req);exact(body,['memberId','screen']);
   if(body.screen!==undefined&&body.screen!=='narrow'&&body.screen!=='wide')throw new Denied(400);
   if(body.memberId!==actorId(member.telegram_id))throw new Denied(409);
   await recordWorkspace(db,member.telegram_id,member.role,body.screen);
   return reply({ok:true});
  }
  if((viewActor?.role||member.role)==='logistician'&&!['me','overview','dispatch-board','calendar','calendar-save','secretary','secretary-command','logistics','logistics-save','logistics-object-task-report','role-request','logout','browser-code','call-bind-start','call-bind-finish','sms-bind-start','sms-bind-finish'].includes(route))throw new Denied();
  const privateRegisters=!viewing&&(isOwner||member.role==='accountant'||member.role==='deputy');
  if(!privateRegisters&&!(member.role==='engineer'&&route==='installer-contact-save')&&/^(?:procurement-(?:supplier|buyer)|supplier-file|suppliers$|installer-contact-save$|installer-save$|installers$|directory-save$)/.test(route))throw new Denied();
  if(req.method==='GET'&&route==='me')return reply({member:safeMember(member),isOwner,teamReviewEnabled:teamReviewEnabled&&internal});
  if(req.method==='POST'&&route==='role-request'){
   if(member.status!=='pending'&&!(member.status==='active'&&canRequestWorkRole(member.role)))throw new Denied();
   const b=await parseBody(req);exact(b,['role']);
   if(!(b.role===null&&member.status==='active')&&!isRequestableWorkRole(b.role))throw new Denied(400,'Выберите рабочую роль');
   const allowed=staffRoleRequesters.map(()=>'?').join(',');
   const result=await db.prepare(`UPDATE work_members SET requested_role=CASE WHEN role=? AND status='active' THEN NULL ELSE ? END WHERE telegram_id=? AND (status='pending' OR (status='active' AND role IN (${allowed})))`)
    .bind(b.role,b.role,member.telegram_id,...staffRoleRequesters).run();
   if(result.meta.changes!==1)throw new Denied(409,'Доступ изменился. Обновите страницу.');
   return reply({ok:true});
  }
  if(member.status!=='active'||!Object.hasOwn(roles,member.role))throw new Denied(403,'Заявка на доступ ожидает решения руководителя');
  if(route==='sms-settings'){await smsTables(db);if(req.method==='GET'){const linked=await db.prepare('SELECT phone FROM work_phone_accounts WHERE telegram_id=?').bind(member.telegram_id).first();return reply({configured:!!await db.prepare("SELECT id FROM work_sms_settings WHERE id='smsru'").first(),linked:!!linked});}if(req.method==='POST'){if(!isOwner)throw new Denied();const b=await parseBody(req);exact(b,['apiId']);return reply(await saveSmsSettings(db,b.apiId,config.sms));}}
  if(req.method==='POST'&&route==='sms-bind-start'){
   const b=await parseBody(req);exact(b,['phone']);return reply(await startSms(db,b.phone,req.headers.get('CF-Connecting-IP')||'unknown',config.sms,member.telegram_id));
  }
  if(req.method==='POST'&&route==='sms-bind-finish'){
   const b=await parseBody(req);exact(b,['challenge','code']);return reply(await finishSms(db,b.challenge,b.code,config.sms,member.telegram_id));
  }
  if(member.telegram_id===config.ownerId&&route==='password-settings')throw new Denied(403,'Для входа руководителя используйте подтверждённый телефон или служебного бота');
  if(req.method==='POST'&&route==='call-bind-start'){const b=await parseBody(req);exact(b,['phone']);await smsTables(db);if(await db.prepare('SELECT phone FROM work_phone_accounts WHERE telegram_id=?').bind(member.telegram_id).first())throw new Denied(409,'Номер уже подключён');return reply(await callStart(db,b.phone,req.headers.get('CF-Connecting-IP')||'unknown',config.sms,member.telegram_id));}
  if(req.method==='POST'&&route==='call-bind-finish'){const b=await parseBody(req);exact(b,['challenge']);return reply(await callFinish(db,b,config.sms,member.telegram_id));}
  if(req.method==='GET'&&route==='password-settings'){await passwordTables(db);const a=await db.prepare('SELECT login FROM work_password_accounts WHERE telegram_id=?').bind(member.telegram_id).first<{login:string}>();return reply({configured:!!a,login:a?.login||''});}
  if(req.method==='POST'&&route==='password-settings'){const b=await parseBody(req);exact(b,['login','password','currentPassword']);return reply(await savePassword(db,member.telegram_id,b,tokenHash));}
  if(req.method==='POST'&&route==='browser-code'){exact(await parseBody(req),[]);return reply(await createBrowserCode(db,member.telegram_id,tokenHash));}
  if(['fire-door-catalog-rows','glass-catalog-rows','catalog-access','catalog-status','catalog-save'].includes(route)){
   if(!internal || partnerPreview || viewing || !['director','manager'].includes(effectiveRole))throw new Denied(403);
   await db.prepare('CREATE TABLE IF NOT EXISTS work_catalog_access (company TEXT,manager TEXT,PRIMARY KEY(company,manager))').run();
   await db.prepare('CREATE TABLE IF NOT EXISTS work_catalog_status(company TEXT PRIMARY KEY,status TEXT)').run();
   await db.prepare('CREATE TABLE IF NOT EXISTS work_catalog_edits(company TEXT PRIMARY KEY,revision INTEGER NOT NULL,fields TEXT NOT NULL)').run();
   if(req.method==='POST' && route==='catalog-save'){
    const b=await parseBody(req,32000);
    const match=typeof b.key==='string'&&/^(glass|fire-door)-catalog-rows-(0|[1-9]\d*)$/.exec(b.key);
    if(!match||!(match[1]==='glass'?glassRows:doorRows)[Number(match[2])])throw new Denied(404);
    if(effectiveRole!=='director'&&!await db.prepare('SELECT 1 FROM work_catalog_access WHERE company=? AND manager=?').bind(b.key,member.telegram_id).first())throw new Denied(403);
    if(typeof b.revision!=='number'||!Number.isSafeInteger(b.revision)||b.revision<0||!b.fields||typeof b.fields!=='object')throw new Denied(400);
    const input=b.fields as Record<string,unknown>,fields:Record<string,string>={};
    for(const key of Object.keys(catalogFields)){
     const v=input[key];
     if(typeof v!=='string'||v.length>(key==='notes'||key==='details'?6000:2000))throw new Denied(400,'Проверьте поля карточки');
     fields[key]=v.trim();
    }
    if(!fields.name||!fields.region)throw new Denied(400,'Укажите название и регион');
    if(fields.managerEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.managerEmail))throw new Denied(400,'Проверьте почту менеджера');
    const serialized=JSON.stringify(fields);
    const result=b.revision===0
     ?await db.prepare('INSERT OR IGNORE INTO work_catalog_edits(company,revision,fields) VALUES(?,1,?)').bind(b.key,serialized).run()
     :await db.prepare('UPDATE work_catalog_edits SET revision=revision+1,fields=? WHERE company=? AND revision=?').bind(serialized,b.key,b.revision).run();
    if(!result.meta.changes)throw new Denied(409,'Карточку уже изменили. Закройте справочник и откройте снова.');
    return reply({fields,revision:b.revision+1});
   }
   if(req.method==='POST' && route==='catalog-status'){
    if(effectiveRole!=='director')throw new Denied(403);
    const b=await parseBody(req);
    if(typeof b.company!=='string'||typeof b.status!=='string'||!['На проверке','Одобрен','В резерве','Приостановлен'].includes(b.status))throw new Denied(400);
    await db.prepare('INSERT INTO work_catalog_status(company,status) VALUES(?,?) ON CONFLICT(company) DO UPDATE SET status=excluded.status').bind(b.company,b.status).run();
    return reply({ok:true});
   }
   if(req.method==='POST' && route==='catalog-access'){
    if(effectiveRole!=='director')throw new Denied(403);
    const b=await parseBody(req);
    if(typeof b.company!=='string'||typeof b.manager!=='string'||typeof b.allow!=='boolean')throw new Denied(400);
    const exists=await db.prepare("SELECT 1 FROM work_members WHERE telegram_id=? AND role='manager' AND status='active'").bind(b.manager).first();
    if(!exists)throw new Denied(404);
    await db.prepare(b.allow?'INSERT OR IGNORE INTO work_catalog_access(company,manager) VALUES(?,?)':'DELETE FROM work_catalog_access WHERE company=? AND manager=?').bind(b.company,b.manager).run();
    return reply({ok:true});
   }
   if(req.method!=='GET'||!['glass-catalog-rows','fire-door-catalog-rows'].includes(route))throw new Denied(405);
   const director=effectiveRole==='director';
   const grants=await (director?db.prepare('SELECT company,manager FROM work_catalog_access'):db.prepare('SELECT company,manager FROM work_catalog_access WHERE manager=?').bind(member.telegram_id)).all<{company:string;manager:string}>();
   const edits=new Map((await db.prepare('SELECT company,fields,revision FROM work_catalog_edits WHERE company LIKE ?').bind(route+'-%').all<{company:string;fields:string;revision:number}>()).results.map(r=>[r.company,r]));
   const statuses=new Map((await db.prepare('SELECT company,status FROM work_catalog_status').all<{company:string;status:string}>()).results.map(r=>[r.company,r.status]));
   return reply((route==='glass-catalog-rows'?glassRows:doorRows).map((row,index)=>{
    const key=route+'-'+index,assigned=grants.results.filter(g=>g.company===key).map(g=>g.manager);
    const edit=edits.get(key);
    return {...row,managerName:'',managerPhone:'',managerEmail:'',notes:'',...(edit?JSON.parse(edit.fields):{}),revision:edit?.revision??0,key,assigned,status:statuses.get(key)??'На проверке'};
   }).filter(row=>director||row.assigned.length));
  }
  if(req.method==='GET' && (route==='fire-door-catalog' || route==='glass-catalog')){
   if(!internal || effectiveRole!=='director' || partnerPreview || viewing)throw new Denied(403);
   return new Response(Uint8Array.from(atob(route==='glass-catalog' ? glassCatalog : fireDoorCatalog), c=>c.charCodeAt(0)), {headers:{...responseHeaders,'Cache-Control':'private, no-store','Content-Type':'application/pdf','Content-Disposition':route==='glass-catalog' ? 'attachment; filename="glass-suppliers-780.pdf"' : 'attachment; filename="fire-door-suppliers-20.pdf"'}});
  }
  if(route==='knowledge'||route==='knowledge-search'||route==='knowledge-ask'||path[0]==='knowledge-page'||path[0]==='knowledge-pdf'){
   knowledgeAccess(viewActor||{id:actorId(member.telegram_id),name:member.name,role:effectiveRole,active:true});
   if(req.method==='GET'&&route==='knowledge')return reply(await knowledgeOverview(db,config.knowledge));
   if(req.method==='POST'&&route==='knowledge-search'){const result=await knowledgeSearch(db,await parseBody(req));return reply({...result,hits:result.hits.map(({text,...h})=>({...h,excerpt:text.slice(0,700)}))});}
   if(req.method==='POST'&&route==='knowledge-ask')return reply(await askKnowledge(db,{id:actorId(member.telegram_id),name:member.name,role:effectiveRole,active:true},await parseBody(req),config.knowledge));
   if(req.method==='GET'&&path[0]==='knowledge-page'&&path.length===3)return await knowledgeAsset(db,path[1],Number(path[2]),config.knowledge);
   if(req.method==='GET'&&path[0]==='knowledge-pdf'&&path.length===2)return await knowledgeAsset(db,path[1],null,config.knowledge);
   throw new Denied(404);
  }
  if(route==='seo-monitoring'){
   if(!internal||!['director','marketing'].includes(viewActor?.role||effectiveRole))throw new Denied(403);
   if(req.method==='GET')return reply(await seoMonitoring(db));
   if(req.method==='POST')return reply(await seoMonitoring(db,await parseBody(req,10000)));
   throw new Denied(405);
  }
  if(req.method==='GET'&&route==='team'){
   if(!isOwner)throw new Denied();await passwordTables(db);await smsTables(db);
   const members=await db.prepare('SELECT m.*, (p.telegram_id IS NOT NULL) AS has_password_login, EXISTS(SELECT 1 FROM work_phone_accounts f WHERE f.telegram_id=m.telegram_id) AS has_phone_login FROM work_members m LEFT JOIN work_password_accounts p ON m.telegram_id=p.telegram_id ORDER BY m.joined_at DESC').all<Member&{has_password_login:number;has_phone_login:number}>();
   return reply({members:members.results.map(m=>({...safeMember(m),hasPasswordLogin:!!m.has_password_login,hasPhoneLogin:!!m.has_phone_login})),roles:staffRoles.map(role=>({role,label:roles[role]}))});
  }
  if(req.method==='POST'&&['approve','revoke'].includes(route)){
   if(!isOwner)throw new Denied();const b=await parseBody(req);exact(b,route==='approve'?['telegramId','role','phone']:['telegramId']);const id=text(b.telegramId,16,true);
   if(!/^\d+$/.test(id)||id===config.ownerId)throw new Denied(400,'Доступ руководителя не изменяется этим действием');
   const target=await db.prepare('SELECT telegram_id FROM work_members WHERE telegram_id=?').bind(id).first();if(!target)throw new Denied(404,'Сотрудник ещё не подал заявку');
   await smsTables(db);
   if(route==='approve'&&!staffRoles.includes(b.role as Role))throw new Denied(400,'Выберите рабочую роль');
   const changes=[db.prepare(historySchema),
    db.prepare('INSERT INTO work_change_history(at,actor,action,target,detail) SELECT ?,?,?,name,? FROM work_members WHERE telegram_id=?')
     .bind(Date.now(),member.name,'Доступ сотрудника',route==='approve'?roles[b.role as Role]:'Доступ отозван',id),
    db.prepare('DELETE FROM work_accountant_approvals WHERE telegram_id=?').bind(id)];
   if(route==='approve'&&b.role==='accountant'){
    const phone=smsPhone(b.phone);
    const linked=await db.prepare('SELECT telegram_id FROM work_phone_accounts WHERE phone=?').bind(phone).first<{telegram_id:string}>();
    if(linked&&linked.telegram_id!==id)throw new Denied(409,'Номер уже привязан к другому сотруднику');
    changes.push(db.prepare('DELETE FROM work_phone_accounts WHERE telegram_id=?').bind(id),
     db.prepare('INSERT INTO work_phone_accounts(phone,telegram_id) VALUES(?,?)').bind(phone,id),
     db.prepare('INSERT INTO work_accountant_approvals(telegram_id,phone) VALUES(?,?)').bind(id,phone));
   }
   changes.push(route==='approve'?db.prepare("UPDATE work_members SET role=?,status='active',requested_role=NULL WHERE telegram_id=?").bind(b.role,id):db.prepare("UPDATE work_members SET status='revoked',requested_role=NULL WHERE telegram_id=?").bind(id));
   if(route==='revoke'||b.role==='accountant')changes.push(db.prepare('DELETE FROM work_sessions WHERE telegram_id=?').bind(id));
   await db.batch(changes);
   return reply({ok:true});
  }
  if(['accounting-staff-save','accounting-staff-link','accounting-staff-revoke'].includes(route)){if(!isOwner)throw new Denied();if(req.method!=='POST')throw new Denied(404);const b=await parseBody(req);return reply(route==='accounting-staff-save'?await provisionAccountingStaff(db,b):route==='accounting-staff-link'?await linkAccountingStaff(db,b,config.ownerId):await revokeAccountingStaff(db,b));}
  if(route==='system-control'&&req.method==='GET'){
   if(!isOwner||viewing)throw new Denied();
   return reply({...await systemControl(db,config.notifications,config.botId),health:await healthPanel(db)});
  }
  if(route==='notifications-settings'){if(!isOwner)throw new Denied();if(req.method==='GET')return reply(await notificationStatus(db,config.notifications));if(req.method==='POST')return reply(await configureNotifications(db,config.notifications,config.botId,await parseBody(req)));throw new Denied(404);}
  if(route==='notifications-test'&&req.method==='POST'){if(!isOwner)throw new Denied();const b=await parseBody(req);exact(b,['id']);const status=await notificationStatus(db,config.notifications);if(!status.enabled)throw new Denied(409,'Сначала подключите и включите уведомления');const key=await queueNotificationTest(db,member.telegram_id,text(b.id,36,true));const result=await runNotifications(db,config.notifications,{onlyId:key});return reply({...result,...await notificationStatus(db,config.notifications)});}
  const rows=partnerPreview?{results:[{...member,name:'Руководитель · '+partnerName}]}:await db.prepare("SELECT * FROM work_members WHERE status='active'").all<Member>();
  const activeActors:Actor[]=rows.results.filter(m=>Object.hasOwn(roles,m.role)).map(m=>({id:actorId(m.telegram_id),name:m.name,role:workAccessRole(m.role as Role),active:true,executionOnly:m.role==='engineer'}));
  const crm=recordKey==='p1'?config.crmStore:undefined;
  const readRecord=async()=>{
   if(crm){const row=await crmStore<{payload:WorkState;version:number}>(crm,'/snapshot');return {payload:JSON.stringify(row.payload),version:row.version};}
   return db.prepare('SELECT payload,version FROM work_records WHERE id=?').bind(recordKey).first<{payload:string;version:number}>();
  };
  let initialRecord=await readRecord();
  if(!initialRecord){
   const empty:WorkState={orders:[],actors:[],grants:[],audit:[],notices:[],payments:[]};
   await db.prepare('INSERT OR IGNORE INTO work_records(id,payload,version) VALUES(?,?,1)').bind(recordKey,JSON.stringify(empty)).run();
   initialRecord=await readRecord();
  }
  if(!initialRecord)throw new Denied(503);
  const row=initialRecord;
  const state=JSON.parse(row.payload) as WorkState;state.actors=activeActors;state.payments??=[];state.working=true;const actor=viewActor||{...actorOf(state,actorId(member.telegram_id)),role:effectiveRole,executionOnly:effectiveRole==='engineer'};
  if(path[0]==='demo-object-photos'){
   if(!config.partnerDemo||!internal||partnerPreview||openCabinetSession||path[1]!==partnerCaseId||path.length>3)
    throw new Denied(404);
   getOrder(state,actor,path[1]);
   return await partnerObjectPhotos(req,db,path[1],path[2],!viewing&&['director','manager'].includes(actor.role));
  }
  if(route==='director-center'){
   if(req.method!=='GET'||!isOwner||viewing||partnerPreview||actor.role!=='director')throw new Denied(403);
   const now=new Date(),day=moscowDay(now);
   mergeWorkshopRoster(state,config.workshopRoster);
   mergeAttendanceImport(state,config.attendanceImport);
   const months=new Set([day.slice(0,7),moscowDay(new Date(+now-86400000)).slice(0,7)]);
   const entries=[...months].flatMap(month=>timesheetOverview(state,actor,month).entries);
   // Use only the current, confirmed expenses accepted by the accounting register.
   const priced=state.orders.filter(o=>Object.keys(o.expenseChecks??{}).length);
   const costs=new Map<string,number>(),sources=new Map<string,Sources>();
   for(let i=0;i<priced.length;i+=80){
    const batch=priced.slice(i,i+80),files=await packFiles(batch.map(o=>o.id));
    for(const o of batch){const pack=await packStatus(o,files);costs.set(o.id,pack.total/100);sources.set(o.id,pack.docs)}
   }
   const sheets=new Map(state.costSheets?.map(s=>[s.id,s]));
   const breakdown=state.orders.map(o=>objectCosts(o,sources.get(o.id)??{},sheets.get(o.id)));
   const figures=directorFigures(state.orders,entries,now,costs,breakdown);
   const trips=logisticsOverview(state,actor).rows.filter(r=>!['cancelled','delivered'].includes(r.status));
   const visits=installersProjection(state,actor).visits.filter(v=>!['completed','cancelled'].includes(v.status));
   const conflicts=visits.filter(v=>v.profileId&&visits.some(x=>x.id!==v.id&&x.profileId===v.profileId&&x.start<v.end&&v.start<x.end)).length;
   const [health,bills]=await Promise.all([healthSummary(db),db.prepare("SELECT payload FROM work_accounting_records WHERE kind='payable'").all<{payload:string}>()]);

   const risks=[...health.issues];
   if(!health.checked||+now-health.checked>900000)risks.push('Нет свежей проверки CRM');
   if(health.delivery==='failed')risks.push('Сбой доставки уведомлений');
   const tasks=workflowProjection(state,actor).tasks;
   const payables=bills.results.map(r=>JSON.parse(r.payload));
   const actions=directorActions(state.orders,tasks,payables,now);
   const cash=cashCalendar(state.cash,state.orders,payables,now);
   return reply({...figures,breakdown,cash,actions,at:+now,risks,conflicts,deliveries:trips.length,installations:visits.filter(v=>v.kind!=='measurement').length,
    leads:inquiryProjection(state,actor).filter(i=>i.status==='Новое').length,
    overdueTasks:actions.overdue.length,
    bills:actions.payable.length,billTotal:actions.payable.reduce((sum,b)=>sum+Math.round(b.amount*100),0)/100});
  }
  if(path[0]==='supplier-dossier'){
   if(!internal||viewing||partnerPreview||!['director','manager'].includes(actor.role))throw new Denied(403);
   const company=path[1]??'';
   const match=/^(glass|fire-door)-catalog-rows-(0|[1-9]\d*)$/.exec(company);
   let initial:Record<string,string>;
   if(match){
    const base=(match[1]==='glass'?glassRows:doorRows)[Number(match[2])];
    if(!base)throw new Denied(404);
    if(actor.role!=='director'&&!await db.prepare('SELECT 1 FROM work_catalog_access WHERE company=? AND manager=?').bind(company,member.telegram_id).first())throw new Denied(403);
    const edit=await db.prepare('SELECT fields FROM work_catalog_edits WHERE company=?').bind(company).first<{fields:string}>();
    const row={...base,...(edit?JSON.parse(edit.fields):{})};
    initial={legalName:row.name,inn:row.details.match(/ИНН:\s*(\d+)/)?.[1]??'',ogrn:row.details.match(/ОГРН:\s*(\d+)/)?.[1]??''};
   }else{
    if(actor.role!=='director')throw new Denied(403);
    const row=[...(state.processors??[]),...moscowProcessors].find(r=>r.id===company);
    if(!row)throw new Denied(404);
    initial={legalName:row.name,inn:row.taxId};
   }
   return await supplierDossier(req,db,actor,company,path,config.accountingFiles,initial);
  }
  const accessDb=db;
  if(req.method==='GET'&&(!isOwner||viewing)){
   const dossierRead=route==='accounting'||['engineering-file','measurement-file','accounting-file'].includes(path[0]);
   const dossierAccess=dossierRead&&actor.role==='accountant'&&!!await accessDb.prepare("SELECT id FROM work_accounting_staff WHERE telegram_id=? AND status='active'").bind(actor.id.replace(/^tg-/, '')).first();
   db=visibleUploadDatabase(db,actor.id,actorId(config.ownerId),privateRegisters,dossierAccess?state.orders.map(o=>o.id):[],dossierAccess?(state.installationVisits||[]).filter(v=>v.kind!=='measurement'&&v.status!=='cancelled').map(v=>v.id):[],['engineer','manager','director'].includes(actor.role)&&['engineering','engineering-file','object-documents'].includes(path[0]));
  }
  if(req.method==='GET'&&(route==='visible-uploads'||path[0]==='visible-upload')){
   if(!internal||viewing)throw new Denied();
   if(route==='visible-uploads'){
    const groups=await Promise.all(uploadTables.map(async group=>(await db.prepare('SELECT id,name,created_at FROM '+group+' ORDER BY created_at DESC').all<{id:string;name:string;created_at:string}>()).results.map(row=>({...row,group}))));
    return reply(groups.flat().sort((a,b)=>b.created_at.localeCompare(a.created_at)));
   }
   if(path.length!==3)throw new Denied(404);
   const table=uploadTable(path[1]);
   if(table==='work_accounting_files')return await readAccountingUpload(db,path[2],config.accountingFiles);
   if(table==='work_engineering_files')return await readEngineeringUpload(db,path[2],config.installerFiles);
   return await readInstallerUpload(db,path[2],config.installerFiles);
  }
  if(req.method==='GET'&&route!=='overview'&&!privateRegisters){
   state.directory=state.directory?.filter(contact=>contact.kind==='driver');
   if(!['installation-work','object-coordination','dispatch-board','calendar'].includes(route)&&path[0]!=='installer-file')state.installerProfiles=[];
  }
  if(path[0]==='client-conversation'&&path.length===3){
   if(!internal||viewing||partnerPreview)throw new Denied();
   return reply(await clientConversation(req,path[1],path[2],{db,state,actor,staff:activeActors,token:await customerToken(db,config),staffBotId:config.botId,bridgeKey:config.salesBridgeKey,mail:config.corporateMail,party:state.companyParty??presidentParty,companyRevision:state.companyRevision??0,readOnly:openCabinetSession||!!config.partnerDemo&&[partnerCaseId,partnerInquiryId].includes(path[2]),crm}));
  }
  if(['telegram-chats','telegram-chat','telegram-chat-connect','telegram-chat-assign','telegram-chat-claim','telegram-chat-status','telegram-chat-send'].includes(route)){
   let token=await customerToken(db,config);
   if(route==='telegram-chat-connect'&&req.method==='POST'&&!token){
    if(!isOwner||viewing||!config.notifications?.encryptionKey)throw new Denied();
    const body=await parseBody(req,2048);
    if(typeof body.token!=='string'||!chatBotId(body.token,config.botId))throw new Denied(400,'Проверьте токен клиентского бота');
    token=body.token;
    const encrypted=await encrypt(body.token,config.notifications.encryptionKey,'p1-customer-bot-v1');
    const result=await telegramChat(req,route,db,actor,activeActors,true,token,config.botId);
    await db.prepare('INSERT INTO work_customer_bot(id,ciphertext,iv) VALUES(1,?,?) ON CONFLICT(id) DO NOTHING').bind(encrypted.ciphertext,encrypted.iv).run();
    return reply(result);
   }
   return reply(await telegramChat(req,route,db,actor,activeActors,isOwner,token,config.botId,config.salesBridgeKey,viewing));
  }
  const persist=async(onlyNotificationId?:string,note?:{index:number;original:string})=>{
   if(crm){await crmStore(crm,'/snapshot','PUT',{version:row.version,payload:{...state,actors:[]}});return;}
   let result=await db.prepare('UPDATE work_records SET payload=?,version=version+1 WHERE id=? AND version=?').bind(JSON.stringify({...state,actors:[]}),recordKey,row.version).run();
   // Only notes have this two-field write set. Never replay the whole stale snapshot.
   if(note&&result.meta.changes===0){
    const path='$.orders['+note.index+']';
    // Compare the entire authorized order (including assignments) and append to
    // the live log atomically. If the order moved or changed, require a refresh.
    result=await db.prepare(`UPDATE work_records SET payload=json_set(
      CASE WHEN json_array_length(payload,'$.audit')=1000 THEN json_remove(payload,'$.audit[0]') ELSE payload END,
      ?,?, '$.audit[#]',json(?)), version=version+1
      WHERE id=? AND json_extract(payload,?)=? AND json_array_length(payload,'$.audit') BETWEEN 0 AND 1000`)
     .bind(path+'.revision',state.orders[note.index].revision,JSON.stringify(state.audit.at(-1)),recordKey,path,note.original).run();
   }
   if(result.meta.changes!==1)throw new Denied(409,'Карточка изменена другим сотрудником. Обновите данные.');if(config.notifications)try{await runNotifications(db,config.notifications,onlyNotificationId?{onlyId:onlyNotificationId,max:1}:{max:3})}catch{/* The committed CRM record remains authoritative; the unattended runner recovers delivery. */}};
  type PackFile={order_id:string;id:string;kind:string;status:string;title:string;version:number};
  async function packFiles(ids:string[]){
   if(!ids.length)return [];
   const marks=ids.map(()=>'?').join(',');
   const files=await db.prepare('SELECT order_id,id,kind,status,title,version FROM work_engineering_files WHERE order_id IN ('+marks+') ORDER BY version DESC').bind(...ids).all<PackFile>();
   const linked=await db.prepare("SELECT DISTINCT json_extract(r.payload,'$.orderId') AS order_id,r.id,CASE r.kind WHEN 'act' THEN 'client_act' ELSE 'contract' END AS kind,'released' AS status,r.id AS title,1 AS version FROM work_accounting_records r JOIN work_accounting_files f ON f.record_id=r.id AND f.kind=r.kind WHERE r.kind IN ('act','contract') AND json_extract(r.payload,'$.orderId') IN ("+marks+") AND json_extract(r.payload,'$.status')='signed'").bind(...ids).all<PackFile>();
   return [...files.results,...linked.results];
  }
  async function packStatus(order:Order,files?:PackFile[]){
   const rows=(files??await packFiles([order.id])).filter(f=>f.order_id===order.id);
   const current=new Map<string,typeof rows[number]>();
   for(const source of rows){
    const mapped=source.kind==='vidnal_invoice'&&order.supplierExpenseKind?.[source.id];
    const file=mapped?{...source,kind:mapped,title:'import:'+source.id}:source;
    const key=JSON.stringify([file.kind,file.title]);if(!current.has(key))current.set(key,file);
   }
   const validChecks=new Set<string>();
   const receipts=new Set(rows.filter(f=>f.kind==='supplier_receipt'&&f.status!=='withdrawn').map(f=>f.id));
   const docs:Sources={};const present:string[]=[];let total=0;
   for(const f of current.values()){
    if(f.status==='withdrawn'||order.estimateOnly?.[f.id])continue;
    if(Object.hasOwn(expenseKinds,f.kind)){const check=order.expenseChecks?.[f.id];if(check&&(!check.receiptId||receipts.has(check.receiptId))){validChecks.add(f.id);const key=sourceKeys[f.kind as keyof typeof sourceKeys];docs[key]=(docs[key]??0)+check.kopecks;total+=check.kopecks;present.push(f.kind)}}
    else if(f.status==='released')present.push(f.kind);
   }
   const missing=missingPack(present);
   for(const f of current.values())if(f.status!=='withdrawn'&&Object.hasOwn(expenseKinds,f.kind)&&!order.estimateOnly?.[f.id]&&!validChecks.has(f.id)){
    const label=expenseKinds[f.kind as keyof typeof expenseKinds];if(!missing.includes(label))missing.push(label);
   }
   return {missing,total,docs};
  }
  async function accountingCards(reader:Actor,orders:Order[],records:Parameters<typeof accountingObject>[2],files:Parameters<typeof accountingObject>[3]){
   const engineering=await engineeringFiles(db,state,reader),pack=await packFiles(orders.map(o=>o.id));
   const installationFiles=await stockReceiptFiles(db,'installation_act');
   return Promise.all(orders.map(async order=>{
    const visits=new Set((state.installationVisits||[]).filter(v=>v.orderId===order.id&&v.kind!=='measurement'&&v.status!=='cancelled').map(v=>v.id));
    const mount=installationFiles.filter(f=>visits.has(f.record_id)).map(f=>({id:f.id,name:f.name,path:'measurement-file/'+f.id}));
    const card=accountingObject(order,engineering,records,files,mount,(await packStatus(order,pack)).missing.filter(label=>label!=='Акт выполненных работ'));
    if(config.partnerDemo&&order.id===partnerCaseId)return {...card,status:'ДЕМО · '+card.status,actions:[],canWrite:false};
    return card;
   }));
  }
  if(req.method==='POST'&&route==='team-review-settings'){if(!isOwner)throw new Denied();const b=await parseBody(req);exact(b,['enabled']);if(typeof b.enabled!=='boolean')throw new Denied(400);if(b.enabled)throw new Denied(403,'Доступ предоставляется только по назначенной руководителем роли');state.teamReviewEnabled=false;record(state,actor,'team-review-settings',null,b.enabled?'Включён общий доступ внутренних сотрудников':'Восстановлены ограничения рабочих ролей');await persist();return reply({enabled:b.enabled});}
  const registerRoute=/^procurement-(supplier|buyer)(s|-save|-file-upload|-file\/[^/]+)$/.exec(route);
  if(registerRoute){
   if(!internal||!['director','accountant'].includes(actor.role))throw new Denied();
   const register=registerRoute[1]==='buyer'?'buyer':'supplier';
   const kind=register==='buyer'?'procurement_buyer_document':'procurement_supplier_document';
   await supplierTable(db,register);
   if(req.method==='POST'&&registerRoute[2]==='-save')return reply(await saveProcurementSupplier(db,register,await parseBody(req,30000)));
   const rows=await procurementSuppliers(db,register);
   if(req.method==='GET'&&registerRoute[2]==='s'){
    return reply({rows,files:await stockReceiptFiles(db,kind),fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey});
   }
   const ids=new Set(rows.map(row=>row.id));
   if(req.method==='POST'&&registerRoute[2]==='-file-upload')return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,kind));
   if(req.method==='GET'&&path.length===2)return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,kind,ids);
   throw new Denied(404);
  }
  if(route==='presentations'||route==='presentation-save'||route==='presentation-file-upload'||path[0]==='presentation-file'){
   if(!internal)throw new Denied();const docs=(state.registerDocuments??[]).filter(d=>d.kind==='presentation'),ids=new Set(docs.map(d=>d.id));
   if(req.method==='GET'&&route==='presentations')return reply({documents:docs,fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey,files:(await stockReceiptFiles(db,'register_document')).filter(f=>ids.has(f.record_id))});
   if(req.method==='POST'&&route==='presentation-save'){const b=await parseBody(req,20000);if(b.kind!=='presentation'||b.orderId||b.parentId||state.registerDocuments?.some(d=>d.id===b.id&&d.kind!=='presentation'))throw new Denied(400);const result=saveRegisterDocument(state,{...actor,role:'director'},b);await persist();return reply(result);}
   if(req.method==='POST'&&route==='presentation-file-upload')return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,'register_document'));
   if(req.method==='GET'&&path[0]==='presentation-file'&&path.length===2)return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,'register_document',ids);
   throw new Denied(404);
  }
  if(req.method==='POST'&&route==='register-document-save'){const result=saveRegisterDocument(state,actor,await parseBody(req,20000));await persist();return reply(result);}
  if(route==='register-file-upload'||path[0]==='register-file'){
   documentsAccess(actor);const ids=new Set((state.registerDocuments??[]).filter(d=>registerDocumentVisible(state,actor,d)).map(d=>d.id));
   if(req.method==='POST')return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,'register_document'));
   if(req.method==='GET'&&path.length===2)return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,'register_document',ids);
  }
  if(route.startsWith('phoenix-mail')){
   if(!isOwner||viewing)throw new Denied();
   const runtime=config.corporateMail;
   if(!runtime)throw new Denied(503,'Настройки почты партнёра недоступны');
   if(route==='phoenix-mail'&&req.method==='GET')return reply({...await corporateMailSettings(db,runtime),party:phoenixCompany,details:phoenixDetails});
   if(route==='phoenix-mail-send'&&req.method==='POST')return reply(await sendCorporateMail(req,db,'phoenix:'+actor.id,phoenixCompany,1,runtime));
   throw new Denied(404);
  }
  if(route==='phoenix-assistant'){
   if(!isOwner||viewing||!['GET','POST'].includes(req.method))throw new Denied();
   const body=req.method==='POST'?await parseBody(req,16000):undefined;
   return reply(await phoenixAssistant(db,body,config.notifications?.encryptionKey||'',config.botId,body?.action==='connect'?await customerToken(db,config):undefined,new URL(req.url).origin));
  }
  if(route==='partner-pilot-phoenix'){
   if(!isOwner||viewing)throw new Denied();
   if(req.method!=='GET'&&req.method!=='POST')throw new Denied(405);
   const matches=(state.privatePartners??[]).filter(p=>['феникс','ооофеникс'].includes(p.name.toLowerCase().replace(/[«»"'\s]/g,'')));
   const card=matches.length===1?matches[0]:undefined;
   const pilot=await phoenixPilot(db,req.method==='POST'?await parseBody(req):undefined);
   return reply({...pilot,taxId:card?.taxId||'',city:card?.city||''});
  }
  if(route==='private-partners'||route==='private-partner-save'||route==='private-partner-event'||route==='private-partner-file-upload'||path[0]==='private-partner-file'){
   if(actor.role!=='director'||viewing)throw new Denied();
   if(req.method==='GET'&&route==='private-partners')return reply({rows:state.privatePartners??[],history:state.privatePartnerHistory??[],events:state.privatePartnerEvents??[],sources:state.directory??[],files:(await db.prepare("SELECT id,record_id,name,created_at FROM work_accounting_files WHERE kind='private_partner_document' ORDER BY created_at DESC").all()).results,fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey});
   if(req.method==='POST'&&route==='private-partner-save'){const result=savePrivatePartner(state,await parseBody(req,24000));await persist();return reply(result);}
   if(req.method==='POST'&&route==='private-partner-event'){const result=addPartnerEvent(state,await parseBody(req,16000));await persist();return reply(result);}
   const ids=partnerFileRecords(state);
   if(req.method==='POST'&&route==='private-partner-file-upload')return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,'private_partner_document'));
   if(req.method==='GET'&&path[0]==='private-partner-file'&&path.length===2)return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,'private_partner_document',ids);
  }
  if(route==='processors'||route==='processor-save'||route==='processor-file-upload'||path[0]==='processor-file'){
   if(actor.role!=='director'||viewing)throw new Denied();
   const known=new Set((state.processors??[]).flatMap(row=>[row.id,row.email.toLowerCase()].filter(Boolean)));
   state.processors=[...(state.processors??[]),...moscowProcessors.filter(row=>!known.has(row.id)&&!known.has(row.email.toLowerCase()))];
   if(req.method==='GET'&&route==='processors')return reply({rows:state.processors??[],files:await stockReceiptFiles(db,'processor_document'),fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey});
   if(req.method==='POST'&&route==='processor-save'){const result=saveProcessor(state,actor,await parseBody(req,20000));await persist();return reply(result);}
   const ids=new Set(['archive',...(state.processors??[]).map(p=>p.id)]);
   if(req.method==='POST'&&route==='processor-file-upload')return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,'processor_document'));
   if(req.method==='GET'&&path[0]==='processor-file'&&path.length===2)return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,'processor_document',ids);
  }
  if(req.method==='GET'&&route==='departments'){
   const d=new URL(req.url).searchParams.get('department') as 'marketing'|'lawyer'|'team',data=departmentOverview(state,actor,d),ids=new Set(data.tasks.map(t=>t.id));
   return reply({...data,files:(await stockReceiptFiles(db,'department_document')).filter(f=>ids.has(f.record_id)),fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey});
  }
  if(req.method==='POST'&&route==='department-task-save'){const result=saveDepartmentTask(state,actor,await parseBody(req,24000));await persist();return reply(result);}
  if(req.method==='GET'&&route==='legal'){
   const data=await legalOverview(db,state,actor),ids=new Set(data.documents.map(d=>d.id));
   const orders=state.orders.filter(o=>actor.role!=='manager'||o.managerId===actor.id);
   const registerDocuments=(state.registerDocuments??[]).filter(d=>registerDocumentVisible(state,actor,d));
   const registerIds=new Set(registerDocuments.map(d=>d.id));
   const fullDirectory=['director','accountant'].includes(actor.role);
   const canLegalTasks=['director','lawyer'].includes(actor.role);
   return reply({...data,canLegalTasks,fullDirectory,registerDocuments,
    registerHistory:(state.documentHistory??[]).filter(d=>registerIds.has(d.id)&&registerDocumentVisible(state,actor,d)),
    registerFiles:(await stockReceiptFiles(db,'register_document')).filter(f=>registerIds.has(f.record_id)),
    bills:fullDirectory?state.generatedBills??[]:[],
    parties:fullDirectory?[...Object.values(state.billParties??{}),...(state.generatedBills??[]).flatMap(b=>[b.seller,b.buyer])]:[],
    orders:orders.map(o=>({id:o.id,title:o.title,client:o.client})),
    directory:fullDirectory?state.directory??[]:[],
    clients:orders.map((o:Order&WorkflowFields)=>({id:o.id,name:o.client,phone:o.phone||'',email:o.email||'',address:o.address})),
    files:canLegalTasks?(await stockReceiptFiles(db,'department_document')).filter(f=>ids.has(f.record_id)):[],
    fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey});
  }
  if(req.method==='POST'&&route==='legal-review-save'){const b=await parseBody(req,16000);await legalDocument(db,state,actor,String(b.id));const result=saveLegalReview(state,actor,b);await persist();return reply(result);}
  if(route==='department-file-upload'||path[0]==='department-file'){
   const ids=new Set((state.departmentTasks??[]).filter(t=>taskVisible(actor,t)).map(t=>t.id));
   if(req.method==='POST'&&route==='department-file-upload')return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,'department_document'));
   if(req.method==='GET'&&path.length===2)return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,'department_document',ids);
  }
  if(route==='legal-file-upload'||path[0]==='legal-file'||path[0]==='legal-source'){
   departmentAccess(actor,'lawyer');const legal=await legalOverview(db,state,actor),ids=new Set(legal.documents.map(d=>d.id));
   if(req.method==='POST'&&route==='legal-file-upload')return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,'department_document'));
   if(req.method==='GET'&&path[0]==='legal-file'&&path.length===2)return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,'department_document',ids);
   if(req.method==='GET'&&path[0]==='legal-source'&&path.length===2){const doc=await legalDocument(db,state,actor,path[1]),reader={...actor,role:'director' as const};if(doc.source==='bill'){const b=state.generatedBills?.find(b=>b.id===doc.fileId);if(!b)throw new Denied(404);return new Response(billHtml(b),{headers:{...responseHeaders,'Content-Type':'text/html; charset=utf-8','Content-Disposition':'attachment; filename=invoice.html','Content-Security-Policy':"sandbox; default-src 'none'; style-src 'unsafe-inline'"}});}if(doc.source==='register'||doc.source==='record')throw new Denied(404,'К записи ещё не прикреплён файл');if(doc.source==='installer')return await downloadInstallerFile(db,state,reader,doc.fileId,config.installerFiles);if(doc.source==='installation_act')return await downloadAccountingFile(db,reader,doc.fileId,config.accountingFiles,true,'installation_act');return doc.source==='engineering'?await downloadEngineeringFile(db,state,reader,doc.fileId,config.installerFiles):await downloadAccountingFile(db,reader,doc.fileId,config.accountingFiles);}
  }
  if(req.method==='GET'&&route==='secretary'){
   if(['customer','partner'].includes(actor.role))throw new Denied();return reply({configured:actor.role!=='logistician'&&!!config.knowledge?.apiEnvelope&&!!config.knowledge?.apiEncryptionKey,history:(state.secretaryHistory??[]).filter(h=>h.actorId===actor.id).slice(-30)});
  }
  if(req.method==='POST'&&route==='secretary-command'){const result=await secretaryCommand(state,actor,await parseBody(req,12000),config.knowledge,async query=>(await secretaryCatalog(db,actor,query))??await supplierContactCommand(db,actor,query));await persist();return reply(result);}
  if(req.method==='GET'&&route==='calendar')return reply({items:calendarItems(state,actor)});
  if(req.method==='POST'&&route==='calendar-save'){const result=saveCalendarEvent(state,actor,await parseBody(req));await persist();return reply(result);}
  if(route==='party-file-upload'||path[0]==='party-file'){
   if(!canBill(actor))throw new Denied();
   const ids=new Set(['director','accountant'].includes(actor.role)?[...Object.keys(state.billParties??{}),...state.actors.map(a=>a.id),actor.id]:[actor.id]);
   if(req.method==='POST'&&route==='party-file-upload')return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,new Set([actor.id]),'party_document'));
   if(req.method==='GET'&&path[0]==='party-file'&&path.length===2)return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,'party_document',ids);
  }
  if(req.method==='POST'&&route==='catalog-letters'){
   if(!internal||viewing||partnerPreview)throw new Denied();
   const b=await parseBody(req);
   if(typeof b.email!=='string')throw new Denied(400);
   return reply(await catalogLetters(db,actor.id,b.email));
  }
  if(req.method==='POST'&&route==='sales-mail-poll'){
   if(crm){
    if(!internal||viewing||partnerPreview||!['director','manager'].includes(actor.role))throw new Denied();
    exact(await parseBody(req),[]);
    return reply({checked:false,version:row.version,delay:2000});
   }
   if(!internal||viewing||partnerPreview||(!isOwner&&member.role!=='manager')||!config.corporateMail||!config.installerFiles)throw new Denied();
   exact(await parseBody(req),[]);
   const now=Date.now();
   await db.prepare('CREATE TABLE IF NOT EXISTS work_mail_clock (id INTEGER PRIMARY KEY, next_at INTEGER NOT NULL)').run();
   const claim=await db.prepare('INSERT INTO work_mail_clock(id,next_at) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET next_at=excluded.next_at WHERE work_mail_clock.next_at<=?').bind(now+300000,now).run();
   if(claim.meta.changes){
    try{
     await importSalesMail(db,config.corporateMail,config.installerFiles);
     await routeSalesMail(db);
    }catch{
     await db.prepare('UPDATE work_mail_clock SET next_at=? WHERE id=1 AND next_at=?').bind(Date.now()+60000,now+300000).run();
     throw new Denied(503,'Не удалось проверить входящие');
    }
   }
   const pending=async()=>await db.prepare("SELECT MIN(next_at) AS at FROM work_notification_outbox WHERE kind IN ('mail-manager','mail-owner','mail-late','mail-failed') AND state IN ('pending','retry')").first<{at:number|null}>();
   const due=(await pending())?.at;
   if(config.notifications&&(claim.meta.changes||(due&&due<=Date.now())))await runNotifications(db,config.notifications,{mailOnly:true});
   const next=(await db.prepare('SELECT next_at FROM work_mail_clock WHERE id=1').first<{next_at:number}>())!.next_at;
   const check=(await pending())?.at;
   const current=await db.prepare("SELECT version FROM work_records WHERE id='p1'").first<{version:number}>();
   return reply({checked:!!claim.meta.changes,version:current?.version,delay:Math.max(2000,Math.min(next,check||next)-Date.now()+200)});
  }
  if(req.method==='POST'&&route==='sales-mail-owner-check'){
   if(!isOwner||viewing||partnerPreview||!config.notifications)throw new Denied();
   exact(await parseBody(req),[]);
   return reply(await runNotifications(db,config.notifications,{mailOnly:true}));
  }
  if(req.method==='POST'&&route==='sales-mail-sync'){
   if(!isOwner||viewing||partnerPreview||!config.corporateMail||!config.installerFiles)throw new Denied();
   const counts=await importSalesMail(db,config.corporateMail,config.installerFiles);
   const ids=await routeSalesMail(db);
   if(config.notifications&&ids.length){
    const notices=await runNotifications(db,config.notifications,{mailOnly:true}).catch(()=>({status:'pending'}));
    return reply({...counts,notices});
   }
   return reply(counts);
  }
  if(req.method==='GET'&&path[0]==='sales-mail-file'&&path.length===3){
   if(!internal||viewing||partnerPreview||!config.installerFiles)throw new Denied();
   const event=inquiryProjection(state,actor).flatMap(i=>i.history).find(e=>e.id===path[1]);
   if(event?.social?.names[0]&&path[2]==='0')return socialDownload(config.installerFiles,path[1],event.social.names[0]);
   if(!event?.mail)throw new Denied();
   return downloadSalesMail(config.installerFiles,path[1],path[2]);
  }
  if(req.method==='GET'&&route==='corporate-mail'){
   if(!internal)throw new Denied();
   const settings=await corporateMailSettings(db,config.corporateMail);
   return reply({...settings,party:state.companyParty??presidentParty,companyRevision:state.companyRevision??0,canConnect:isOwner&&!viewing&&settings.canConnect});
  }
  if(req.method==='GET'&&path[0]==='corporate-mail-status'&&path.length===2){
   if(!internal)throw new Denied();
   return reply(await corporateMailStatus(db,actor.id,path[1]));
  }
  if(req.method==='POST'&&route==='corporate-mail-connect'){
   if(!isOwner)throw new Denied();
   return reply(await connectCorporateMail(req,db,config.corporateMail));
  }
  if(req.method==='POST'&&path[0]==='order-supplier-mail'&&path.length===3){
   if(!['director','manager','engineer'].includes(actor.role)||!['material','glass','paint'].includes(path[2]))throw new Denied();
   const order=getOrder(state,actor,path[1]);
   return reply(await sendCorporateMail(req,db,actor.id,state.companyParty??presidentParty,state.companyRevision??0,config.corporateMail,{id:order.id,category:path[2]}));
  }
  if(req.method==='POST'&&route==='corporate-mail-send'){
   if(!internal)throw new Denied();
   return reply(await sendCorporateMail(req,db,actor.id,state.companyParty??presidentParty,state.companyRevision??0,config.corporateMail));
  }
  if(req.method==='GET'&&route==='billing'){
   const data=billingOverview(state,actor);
   const ids=new Set(['director','accountant'].includes(actor.role)?[...Object.keys(state.billParties??{}),...state.actors.map(a=>a.id),actor.id]:[actor.id]);
   return reply({...data,actorId:actor.id,mailEnabled:true,files:(await stockReceiptFiles(db,'party_document')).filter(f=>ids.has(f.record_id)),fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey});
  }
  if(req.method==='POST'&&route==='company-party-save'){const result=saveCompanyParty(state,actor,await parseBody(req));await persist();return reply(result);}
  if(req.method==='POST'&&route==='bill-party-save'){const result=saveOwnBillParty(state,actor,await parseBody(req));await persist();return reply(result);}
  if(req.method==='POST'&&route==='bill-create'){const result=createBill(state,actor,await parseBody(req,24000));await persist();return reply(result);}
  if(req.method==='POST'&&route==='bill-mail-queue'){const result=queueBill(state,actor,await parseBody(req));await persist();return reply(result);}
  if(req.method==='GET' && path[0]==='object-documents' && path.length===3 && path[2]==='contract-template'){
   if(!['director','accountant','manager'].includes(actor.role))throw new Denied();
   const order=getOrder(state,actor,path[1]);
   const kind=new URL(req.url).searchParams.get('kind');
   return reply({document:kind==='supply'?contractForms.supply:contractForms.install,client:order.client,address:order.address});
  }
  if(req.method==='GET'&&path[0]==='object-documents'&&path.length===2){if(!['director','accountant','manager','engineer'].includes(actor.role))throw new Denied();const order=getOrder(state,actor,path[1]);
   if(actor.role==='engineer'){
    const files=(await engineeringFiles(db,state,actor)).filter(f=>f.orderId===order.id);
    return reply({files,latestSourceVersion:0,fileStorage:!!config.installerFiles?.bucket&&!!config.installerFiles?.encryptionKey,canManage:false,canCut:!viewing,canConfirm:false});
   }
   const {missing,total}=await packStatus(order);
   return reply({canConfirm:['director','accountant'].includes(actor.role),checks:order.expenseChecks||{},estimateOnly:order.estimateOnly||{},pack:{missing,total},files:(await engineeringFiles(db,state,actor)).filter(f=>f.orderId===path[1]),latestSourceVersion:(await db.prepare("SELECT MAX(version) AS version FROM work_engineering_files WHERE order_id=? AND kind='contract_appendix' AND released_at<>''").bind(path[1]).first<{version:number}>())?.version||0,fileStorage:!!config.installerFiles?.bucket&&!!config.installerFiles?.encryptionKey,canManage:['director','accountant','manager'].includes(actor.role),canCut:['director','engineer'].includes(actor.role)&&!viewing});}
  if(req.method==='GET'&&path[0]==='vidnal-original'&&path.length===2){
   if(!isOwner||viewing)throw new Denied();
   const file=await readPendingVidnal(db,path[1],config.installerFiles);if(!file)throw new Denied(404);
   return new Response(file.bytes,{headers:{...responseHeaders,'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.row.name)}});
  }
  if(req.method==='POST'&&route==='vidnal-assign'){
   if(!isOwner||viewing)throw new Denied();
   const body=await parseBody(req);exact(body,['id','orderId']);const order=getOrder(state,actor,String(body.orderId));
   const file=await readPendingVidnal(db,String(body.id),config.installerFiles);if(!file)throw new Denied(404);
   const form=new FormData();
   for(const [field,value] of Object.entries({id:file.row.id,orderId:order.id,kind:file.row.folder,title:file.row.name.slice(0,120)}))form.set(field,value);
   form.set('file',new Blob([file.bytes]),file.row.name);
   await uploadEngineeringFile(new Request(req.url,{method:'POST',body:form}),db,state,actor,config.installerFiles);
   await db.prepare('DELETE FROM work_vidnal_pending WHERE id=?').bind(file.row.id).run();
   await config.installerFiles!.bucket!.delete(file.row.object_key);
   return reply({ok:true});
  }
  if(req.method==='POST'&&route==='vidnal-sync'){
   if(!isOwner||viewing||!config.corporateMail||!config.installerFiles)throw new Denied();
   exact(await parseBody(req),[]);
   return reply(await importVidnal(db,config.corporateMail,config.installerFiles));
  }
  if(req.method==='GET'&&route==='object-coordination'){
   const object=objectCoordination(state,actor,new URL(req.url).searchParams.get('orderId')??'');
   const delivery=await visitDeliveryStates(db,state,object.visits);
   return reply({...object,visits:object.visits.map(visit=>({...visit,delivery:delivery[visit.id]}))});
  }
  if(req.method==='POST'&&route==='object-coordination-save'){
   const result=createObjectWork(state,actor,await parseBody(req));await persist();return reply(result);
  }
  if(req.method==='POST'&&route==='logistics-object-task-report'){
   const body=await parseBody(req);
   const task=state.departmentTasks?.find(task=>task.id===body.id&&task.objectWork?.kind==='logistics'&&task.assigneeId===actor.id);
   if(actor.role!=='logistician'||!task)throw new Denied(404,'Поручение недоступно');
   const result=saveDepartmentTask(state,actor,{id:body.id,revision:body.revision,status:body.status,report:body.report,action:'report'});
   await persist();return reply(result);
  }
  if(req.method==='GET'&&route==='engineering'){
   const requests=supplyProjection(state,actor),deliveries=await db.prepare("SELECT entity_id,state FROM work_notification_outbox WHERE kind='supply-request'").all<{entity_id:string;state:string}>();
   return reply({objects:engineeringObjects(state,actor),vidnalPending:isOwner&&!viewing?await pendingVidnal(db):[],requests:requests.map(r=>({...r,delivery:deliveries.results.find(d=>d.entity_id===r.id)?.state||'not_queued'})),files:await engineeringFiles(db,state,actor),fileStorage:!!config.installerFiles?.bucket&&!!config.installerFiles?.encryptionKey,notificationsEnabled:!!(await db.prepare('SELECT enabled FROM work_notification_config WHERE id=?').bind('p1').first<{enabled:number}>())?.enabled});
  }
  if(req.method==='GET'&&path[0]==='engineering-file'&&path.length===2)return await checkedFile(await downloadEngineeringFile(db,state,actor,path[1],config.installerFiles));
  if(req.method==='POST'&&route==='engineering-file-upload')return reply(await uploadEngineeringFile(req,db,state,actor,config.installerFiles,{key:recordKey,version:row.version}));
  if(req.method==='POST'&&route==='engineering-file-status'){
   const body=await parseBody(req);
   if(body.status==='withdrawn')await signal(db,member,'Запрос на снятие документа',String(body.id));
   if(!isOwner){
    const file=await db.prepare('SELECT uploaded_by FROM work_engineering_files WHERE id=?').bind(String(body.id)).first<{uploaded_by:string}>();
    if(!file||file.uploaded_by!==actor.id)throw new Denied(404);
   }
   return reply(await engineeringFileStatus(db,state,actor,body));
  }
  if(req.method==='GET'&&route==='accounting'){
   // All approved accountants share the same register. Owner-only template view
   // reads that register without granting an accountant identity or linking staff.
   const reader=viewing&&!viewMember&&viewRole==='accountant'?actorOf(state,actorId(member.telegram_id)):actor;
   const overview=await accountingOverview(db,state,reader,isOwner&&!viewing),files=await accountingFiles(db,reader);
   return reply({...overview,files,requests:await supplierRequestHistory(db),objects:await accountingCards(reader,state.orders,overview.records,files),fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey});
  }
  if(req.method==='GET'&&path[0]==='accounting-file'&&path.length===2)return await checkedFile(await downloadAccountingFile(db,viewing&&!viewMember&&viewRole==='accountant'?actorOf(state,actorId(member.telegram_id)):actor,path[1],config.accountingFiles));
  if(req.method==='POST'&&route==='accounting-file-upload')return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles));
  if(req.method==='POST'&&route==='accounting-record-save')return reply(await saveAccountingRecord(db,state,actor,await parseBody(req)));
  if(req.method==='POST'&&route==='accounting-record-status')return reply(await accountingRecordStatus(db,actor,await parseBody(req)));
  if(route==='driver-files'||route==='driver-file-upload'||path[0]==='driver-file'){
   if(!['director','manager','accountant'].includes(actor.role))throw new Denied();
   if(actor.role==='accountant')await accountingAccess(db,actor);
   if(req.method==='GET'&&route==='driver-files')return reply({files:await stockReceiptFiles(db,'driver_document'),fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey});
   if(req.method==='GET'&&path[0]==='driver-file'&&path.length===2)return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,'driver_document');
   if(req.method==='POST'&&route==='driver-file-upload'){
    const ids=new Set((state.directory??[]).filter(row=>row.kind==='driver').map(row=>row.id));
    return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,'driver_document'));
   }
  }
  if(req.method==='GET'&&route==='equipment')return reply(equipmentOverview(state,actor));
  if(route==='supplier-file-upload'||path[0]==='supplier-file'){
   if(!directoryRoles.includes(actor.role))throw new Denied();
   const ids=new Set((state.directory??[]).filter(row=>supplierKinds.has(row.kind)).map(row=>row.id));
   if(req.method==='POST'&&route==='supplier-file-upload')return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,'coating_document'));
   if(req.method==='GET'&&path[0]==='supplier-file'&&path.length===2)return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,'coating_document',ids);
  }
  if(route==='coating-file-upload'||path[0]==='coating-file'){
   const view=coatingOverview(state,actor);
   const ids=new Set([...view.rows.map(row=>row.id),...view.partners.filter(row=>row.kind==='coating').map(row=>row.id)]);
   if(req.method==='POST'&&route==='coating-file-upload')return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,'coating_document'));
   if(req.method==='GET'&&path[0]==='coating-file'&&path.length===2)return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,'coating_document',ids);
  }
  if(req.method==='POST'&&route==='receipt-read'){
   if(viewing||partnerPreview||!internal||!['director','engineer','production'].includes(actor.role))throw new Denied();
   return reply(await readReceipt(await parseBody(req,3600000),config.knowledge));
  }
  if(req.method==='GET'&&route==='dispatch-board'){
   if(!['director','engineer','manager','logistician','installer'].includes(actor.role))throw new Denied();
   const routes=logisticsOverview(state,actor);
   const jobs=actor.role==='logistician'?null:installersProjection(state,actor);
   const drivers=new Map(routes.contacts.map(c=>[c.id,c.name]));
   const crews=new Map(jobs?.profiles.map(c=>[c.id,c.name]));
   const trips=routes.rows.filter(r=>!['cancelled','delivered'].includes(r.status)).map(r=>({
    id:r.id,kind:'Рейс',order:r.orderId,start:r.deadline,person:drivers.get(r.driverId)||'Водитель',address:r.destination,
    status:r.status==='in_transit'?'В пути':'Запланирован',confirmed:'',conflict:false
   }));
   const active=jobs?.visits.filter(v=>!['completed','cancelled'].includes(v.status))||[];
   const visits=active.map(v=>({
    id:v.id,kind:v.kind==='measurement'?'Замер':'Монтаж',order:v.orderId,start:v.start,person:crews.get(v.profileId)||'Бригада',
    address:v.address,status:v.status==='confirmed'?'Подтверждено':'Ждём подтверждения',confirmed:v.confirmedBy?.name||'',
    conflict:active.some(x=>x.id!==v.id&&x.profileId===v.profileId&&x.start<v.end&&v.start<x.end)
   }));
   return reply([...trips,...visits]);
  }
  if(req.method==='GET'&&route==='logistics'){
   const view=logisticsOverview(state,actor);
   const deliveries=await db.prepare("SELECT id,state FROM work_notification_outbox WHERE kind='coating-route'").all<{id:string;state:string}>();
   const statuses=new Map(deliveries.results.map(item=>[item.id,item.state]));
   return reply({...view,objectTasks:actor.role==='logistician'?(state.departmentTasks??[])
    .filter(task=>task.assigneeId===actor.id&&task.objectWork?.kind==='logistics')
    .map(({id,title,due,status,report,description,revision,objectWork})=>({id,title,due,status,report,description,revision,work:objectWork})):[],
    rows:view.rows.map(({routeRecipient,...row})=>({...row,delivery:routeRecipient?statuses.get('coating-route:'+row.id+':'+row.routeAssignedAt)??'pending':'unlinked'}))});
  }
  if(req.method==='GET'&&route==='coating'){
   const view=coatingOverview(state,actor),deliveries=await db.prepare("SELECT id,state FROM work_notification_outbox WHERE kind='coating-route'").all<{id:string;state:string}>();
   const status=new Map(deliveries.results.map(row=>[row.id,row.state]));
   const ids=new Set([...view.rows.map(row=>row.id),...view.partners.filter(row=>row.kind==='coating').map(row=>row.id)]);
   const files=(await stockReceiptFiles(db,'coating_document')).filter(file=>ids.has(file.record_id));
   return reply({...view,files,fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey,rows:view.rows.map(({routeRecipient,...row})=>({...row,
    suppliers:actor.role==='engineer'?row.suppliers.map(({id,ready})=>({id,ready,price:null,note:''})):row.suppliers,
    mail:(state.supplierMail??[]).filter(item=>item.coatingId===row.id).map(({id,to,state,createdAt})=>({id,to,state,createdAt})),delivery:routeRecipient?status.get('coating-route:'+row.id+':'+row.routeAssignedAt)??'pending':'unlinked'}))});
  }
  if(!partnerPreview&&['workshop','workshop-contact-save','workshop-timesheet','workshop-attendance-save'].includes(route)){
   mergeWorkshopRoster(state,config.workshopRoster);
   mergeAttendanceImport(state,config.attendanceImport);
  }
  if(route==='workshop-timesheet'||route==='workshop-attendance-save'){
   if(member.role!=='engineer'&&req.method!=='GET')throw new Denied();
   if(actor.role==='accountant'&&!viewing)await accountingAccess(accessDb,actor);
   if(req.method==='GET'&&route==='workshop-timesheet'){
    const month=new URL(req.url).searchParams.get('month')??'';
    const sheet=timesheetOverview(state,actor,month);
    if(member.role!=='engineer'||viewing)sheet.canEdit=false;
    return reply(sheet);
   }
   if(req.method==='POST'&&route==='workshop-attendance-save'){
    const result=saveAttendance(state,actor,await parseBody(req));await persist();return reply(result);
   }
  }
  if(req.method==='GET'&&route==='workshop')return reply(workshopOverview(state,actor));
  if(req.method==='GET'&&route==='installation-objects')return reply(installationObjects(state,actor));
  if(req.method==='POST'&&route==='installation-report-upload'){
   const projection=installersProjection(state,actor);
   if(!projection.canManage&&actor.role!=='installer'&&actor.role!=='engineer')throw new Denied();
   const category=new URL(req.url).searchParams.get('category');
   if(!['installation_before','installation_after','installation_act'].includes(category??''))throw new Denied(400);
   const ids=new Set(projection.visits.filter(v=>v.kind!=='measurement'&&v.status!=='cancelled').map(v=>v.id));
   const result=await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,category as 'installation_before');
   record(state,actor,'installation-report-upload',null,'Загружен отчёт монтажа: '+category);
   await persist();return reply(result);
  }
  if(route==='measurement-file-upload'||path[0]==='measurement-file'){
   const projection=installersProjection(state,actor);
   if(req.method==='GET'&&path[0]==='measurement-file'&&path.length===2){
    const ids=new Set(projection.visits.map(v=>v.id));
    for(const kind of ['measurement_document','installation_before','installation_after','installation_act'] as const){
     const files=await stockReceiptFiles(db,kind);
     if(files.some(f=>f.id===path[1]&&ids.has(f.record_id)))return await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,kind,ids);
    }throw new Denied(404);
   }
   if(req.method==='POST'&&route==='measurement-file-upload'){
    if(!projection.canMeasure&&actor.role!=='installer')throw new Denied();
    const ids=new Set(projection.visits.filter(v=>v.kind==='measurement'&&v.status!=='cancelled').map(v=>v.id));
    return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,ids,'measurement_document'));
   }
  }
  if(req.method==='GET'&&(route==='installers'||route==='installation-work')){const projection=installersProjection(state,actor);
   if(route==='installation-work'){
    if(!['manager','engineer','installer'].includes(actor.role))throw new Denied();
    if(actor.role!=='engineer'){
    const assigned=new Set([...projection.visits,...projection.invoices].map(row=>row.profileId));
    projection.profiles=projection.profiles.filter(p=>assigned.has(p.id)).map(p=>({id:p.id,name:'Исполнитель',phone:'',car:'',notes:'',telegramActorId:'',telegramConnected:false,revision:p.revision}));
    projection.staff=[];
    projection.canEditContacts=false;
    }
   }
   const delivery=actor.role==='installer'?{}:await visitDeliveryStates(db,state,projection.visits);
   return reply({...projection,visits:projection.visits.map(visit=>({...visit,delivery:delivery[visit.id]})),objects:actor.role==='engineer'?engineeringObjects(state,actor).map(({id,title,address})=>({id,title,address})):undefined,measurementFiles:(await Promise.all((['measurement_document','installation_before','installation_after','installation_act'] as const).map(async kind=>(await stockReceiptFiles(db,kind)).map(f=>({...f,name:({'measurement_document':'Замер','installation_before':'До','installation_after':'После','installation_act':'Подписанный акт'}[kind])+' · '+f.name}))))).flat().filter(f=>projection.visits.some(v=>v.id===f.record_id)),measurementStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey,files:actor.role==='engineer'?[]:await installerFiles(db,state,actor),fileStorage:!!config.installerFiles?.bucket&&!!config.installerFiles?.encryptionKey,notificationsEnabled:!!(await db.prepare('SELECT enabled FROM work_notification_config WHERE id=?').bind('p1').first<{enabled:number}>())?.enabled});}
  if(req.method==='GET'&&path[0]==='installer-file'&&path.length===2)return await checkedFile(await downloadInstallerFile(db,state,actor,path[1],config.installerFiles));
  if(req.method==='POST'&&route==='installer-file-upload')return reply(await uploadInstallerFile(req,db,state,actor,config.installerFiles));
  if(req.method==='GET'&&(route==='suppliers'||route==='directory')){
   if(route==='directory'&&actor.role==='accountant'&&!(viewing&&!viewMember))await accountingAccess(db,actor);
   const book=directoryOverview(state,actor);
   const suppliers=book.rows.filter(row=>supplierKinds.has(row.kind));
   const ids=new Set(suppliers.map(row=>row.id));
   return reply({...book,rows:route==='suppliers'?suppliers:book.rows,supplierFiles:(await stockReceiptFiles(db,'coating_document')).filter(file=>ids.has(file.record_id)),fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey});
  }
  const pendingWorkshopReceipts=()=>['director','accountant'].includes(actor.role)
   ? (state.stock??[]).filter(m=>m.workshopReceipt?.at&&m.workshopReceipt.review?.status!=='verified').length : 0;
  if(req.method==='GET'&&route==='workshop-receipt-summary'){
   if(!['director','accountant'].includes(actor.role))throw new Denied();
   if(actor.role==='accountant'&&!viewing)await accountingAccess(db,actor);
   return reply({count:pendingWorkshopReceipts()});
  }
  if(['stock','stock-save','stock-file-upload','workshop-receipt-start','workshop-receipt-update'].includes(route)||path[0]==='stock-file'){
   if(actor.role==='accountant'&&!(viewing&&!viewMember))await accountingAccess(db,actor);
   if(!stockRoles.includes(actor.role))throw new Denied();
   const allowedRows=(state.stock??[]).filter(row=>stockReceiptAllowed(state,actor,row));
   const legacyIds=new Set(allowedRows.filter(row=>!row.workshopReceipt).map(row=>row.id));
   const receipts=new Map(allowedRows.filter(row=>row.workshopReceipt).map(row=>[row.id,row.workshopReceipt!]));
   const workshopFiles=async()=>receipts.size?(await stockReceiptFiles(accessDb)).filter(file=>{
    const receipt=receipts.get(file.record_id);
    return receipt&&(!receipt.at||receipt.fileIds?.includes(file.id));
   }):[];
   if(req.method==='GET'&&route==='stock'){
    const stock=stockOverview(state,actor);
    const files=[...(await stockReceiptFiles(db)).filter(file=>legacyIds.has(file.record_id)),...await workshopFiles()];
    return reply({...stock,files,fileStorage:!!config.accountingFiles?.bucket&&!!config.accountingFiles?.encryptionKey,canReview:actor.role==='accountant'&&!viewing});
   }
   if(req.method==='GET'&&path[0]==='stock-file'&&path.length===2){
    const workshopFile=(await workshopFiles()).find(file=>file.id===path[1]);
    if(workshopFile)return await checkedFile(await downloadAccountingFile(accessDb,actor,path[1],config.accountingFiles,true,'stock_receipt',new Set([workshopFile.record_id])));
    return await checkedFile(await downloadAccountingFile(db,actor,path[1],config.accountingFiles,true,'stock_receipt',legacyIds));
   }
   if(req.method==='POST'&&route==='stock-file-upload'){
    if(!stockOverview(state,actor).canWrite)throw new Denied();
    const writableIds=new Set(allowedRows.filter(row=>row.direction!=='out'&&(!row.workshopReceipt||
     row.workshopReceipt.authorId===actor.id&&!row.workshopReceipt.at)).map(row=>row.id));
    return reply(await uploadAccountingFile(req,db,actor,config.accountingFiles,writableIds));
   }
   if(req.method==='POST'&&route==='workshop-receipt-start'){
    const input=await parseBody(req,16000);
    if(input.manual!==true&&(!config.accountingFiles?.bucket||!config.accountingFiles.encryptionKey))throw new Denied(503,'Хранилище накладных ещё не подключено');
    const result=startWorkshopReceipt(state,actor,input);await persist();return reply(result);
   }
   if(req.method==='POST'&&route==='workshop-receipt-update'){
    const result=updateWorkshopReceipt(state,actor,await parseBody(req),await stockReceiptFiles(db));await persist();return reply(result);
   }
  }
  if(req.method==='GET'&&route==='overview'){
   const flags=new URL(req.url).searchParams;
   const sales=!partnerPreview&&!viewing&&['director','manager'].includes(actor.role);
   const startup=sales&&flags.get('startup')==='1',updates=flags.get('updates')==='1';
   if(updates&&(!sales||startup))throw new Denied(403);
   let salesVersion:number|undefined=row.version;
   if(!crm&&!startup&&config.salesBridgeKey&&['director','manager'].includes(actor.role)){
    try{
     const leads=await telegramSalesLeads(config.salesBridgeKey);
     if(mergeTelegramSales(state,leads,activeActors.filter(a=>a.role==='manager').map(a=>a.id))){
      const saved=await db.prepare('UPDATE work_records SET payload=?,version=version+1 WHERE id=? AND version=?').bind(JSON.stringify({...state,actors:[]}),'p1',row.version).run();
      salesVersion=saved.meta.changes===1?row.version+1:undefined;
      if(saved.meta.changes!==1){const latest=await db.prepare('SELECT payload FROM work_records WHERE id=?').bind('p1').first<{payload:string}>();if(latest)Object.assign(state,JSON.parse(latest.payload),{actors:activeActors,working:true});}
     }
    }catch{/* Sales continues to show the latest saved CRM data. */}
   }
   if(updates)return reply({actor:{id:actor.id,role:actor.role},inquiries:inquiryProjection(state,actor),salesVersion});
   let partnerCase:PartnerCase|undefined;
   if(config.partnerDemo&&internal&&!partnerPreview&&!openCabinetSession){
    const order=state.orders.find(item=>item.id===partnerCaseId);
    if(order&&(visible(actor,order)||actor.role==='logistician')){
     const fixture=await accessDb.prepare('SELECT payload FROM work_partner_case WHERE id=?').bind(partnerCaseId).first<{payload:string}>();
     if(fixture)partnerCase=JSON.parse(fixture.payload) as PartnerCase;
    }
   }
   const result={...dashboard(state,actor,activeActors),pendingWorkshopReceipts:pendingWorkshopReceipts(),
    ...(startup?{syncSales:!crm&&!!config.salesBridgeKey,salesVersion}:{}),
    ...(sales&&crm?{crmLive:true,salesVersion}:{}),
    ...(partnerCase?{partnerCase}:{})};
   if(!partnerPreview&&['director','accountant','manager','production'].includes(actor.role)){
    const files=await packFiles(result.orders.map(item=>String(item.id)));
    for(const item of result.orders){if(item.id===partnerCase?.id)continue;const order=getOrder(state,actor,String(item.id));item.missingPack=(await packStatus(order,files)).missing.filter(label=>label!=='Акт выполненных работ');}
   }
   return reply(result);
  }
  if(req.method==='GET'&&route==='marketplace')return reply(marketplaceOverview(state,actor));
  if(req.method==='GET'&&route==='saved-archive'){
   if(!isOwner||viewing||partnerPreview)throw new Denied();
   const started=Number(new URL(req.url).searchParams.get('started'));
   const bucket=config.installerFiles?.bucket;
   if(!bucket||!config.notifications||!Number.isSafeInteger(started)||started<=0)throw new Denied(400);
   await signal(db,member,'Запрошена резервная копия','Архив CRM');
   try{return await savedArchive(db,bucket,config.notifications.encryptionKey,started)}
   catch{throw new Denied(503,'Не удалось проверить архив. Выберите другую копию.')}
  }
  if(req.method==='GET'&&route==='recovery-snapshot'){
   if(!isOwner||viewing)throw new Denied();
   await signal(db,member,"Запрошен архив восстановления","Архив CRM");
   return await recoverySnapshot(db,config.accountingFiles?.bucket??config.installerFiles?.bucket??config.knowledge?.bucket,new URL(req.url).searchParams.get('scope')==='knowledge'?'knowledge':'work');
  }
  if(req.method==='GET'&&(route==='backup'||route==='storage-status')){
   if(!isOwner||viewing)throw new Denied();
   const fileTables=[
    ['Документы объектов','work_engineering_files'],
    ['Бухгалтерия, склад и перевозчики','work_accounting_files'],
    ['Документы монтажников','work_installer_files'],
   ] as const;
   if(route==='storage-status'){
    const [files,notifications]=await Promise.all([
     Promise.all(fileTables.map(async ([label,table])=>[label,(await db.prepare('SELECT COUNT(*) AS n FROM '+table).first<{n:number}>())?.n??0])),
     notificationStatus(db,config.notifications),
    ]);
    return reply({changes:await recentChanges(db),backups:await backupPanel(db),checkedAt:new Date().toISOString(),records:{Объекты:state.orders.length,Обращения:state.inquiries?.length??0,Задачи:state.tasks?.length??0,Контакты:state.directory?.length??0,'Складские операции':state.stock?.length??0},files:Object.fromEntries(files),notifications:notifications.counts});
   }
   const [accounting,inventory]=await Promise.all([
    db.prepare('SELECT id,kind,payload,revision,updated_at FROM work_accounting_records ORDER BY id').all(),
    Promise.all(fileTables.map(async ([label,table])=>[label,(await db.prepare('SELECT id,kind,name,mime,size,created_at FROM '+table+' ORDER BY id').all()).results])),
   ]);
   await signal(db,member,'Запрошена выгрузка рабочих данных','JSON');
   return new Response(JSON.stringify({format:'p1-work-backup-1',createdAt:new Date().toISOString(),records:{...state,actors:[]},accounting:accounting.results,fileInventory:Object.fromEntries(inventory)},null,2),{headers:{...responseHeaders,'Content-Type':'application/json','Content-Disposition':'attachment; filename="P1-CONTROL-backup.json"'}});
  }

  if(req.method!=='POST')throw new Denied(404);
  const b=await parseBody(req,route==='accounting-writeoff'?100000:16000);
  if(route==='object-cost-save'){
   if(!isOwner||viewing||partnerPreview||actor.role!=='director')throw new Denied();
   exact(b,['id','revision','basis','amounts','final']);
   const o=state.orders.find(x=>x.id===b.id);
   if(!o)throw new Denied(404);
   const row=objectCosts(o,(await packStatus(o)).docs,state.costSheets?.find(x=>x.id===o.id));
   const sheet=saveSheet(row,b);
   state.costSheets=[...(state.costSheets??[]).filter(x=>x.id!==o.id),sheet];
   record(state,actor,route,o.id,sheet.final?'Сверена себестоимость объекта':'Сохранён черновик затрат');
   await persist();return reply({ok:true});
  }
  if(route==='cash-calendar-save'){
   if(!isOwner||viewing||partnerPreview||actor.role!=='director')throw new Denied();
   exact(b,b.kind==='opening'?['kind','revision','day','facts','sum']:['kind','revision','day','id','contract','paid','parts']);
   const bills=await db.prepare("SELECT payload FROM work_accounting_records WHERE kind='payable'").all<{payload:string}>();
   state.cash=saveCash(state.cash,state.orders,bills.results.map(r=>JSON.parse(r.payload)),b,new Date());
   record(state,actor,route,b.kind==='plan'?String(b.id):null,b.kind==='plan'?'Обновлён график поступлений':'Сверен доступный остаток');
   await persist();return reply({ok:true});
  }
  if(route==='supplier-mail-queue'){
   exact(b,['id','revision']);const result=queueSupplierMail(state,actor,b.id,b.revision);
   await persist();return reply(result);
  }
  if(route==='engineering-delivery-save'){const result=saveEngineeringDelivery(state,actor,b);await persist();return reply(result);}
  if(route==='logistics-save'){const result=saveLogistics(state,actor,b);await persist();return reply(result);}
  if(route==='equipment-save'||route==='coating-save'){const result=route==='equipment-save'?saveEquipment(state,actor,b):saveCoating(state,actor,b);await persist();return reply(result);}
  if(route==='directory-save'||route==='stock-save'){
   const result=route==='directory-save'?saveDirectory(state,actor,b):receiveStock(state,actor,b);
   await persist();return reply(result);
  }
  if(route==='execution-handoff'){exact(b,['orderId','revision']);if(!['director','manager'].includes(actor.role))throw new Denied();const o=getOrder(state,actor,String(b.orderId));if(workflowStages(o).executionStage!=='Не запущено')throw new Denied(409,'Объект уже передан в исполнение');if(!state.actors.some(a=>a.id===o.engineerId&&a.role==='engineer'&&a.active))throw new Denied(409,'Сначала назначьте подтверждённого инженера в разделе «Работа»');if(!o.address.trim())throw new Denied(409,'Заполните адрес объекта');const source=await db.prepare("SELECT status FROM work_engineering_files WHERE order_id=? AND kind='contract_appendix' AND released_at<>'' ORDER BY version DESC LIMIT 1").bind(o.id).first<{status:string}>();if(source?.status!=='released')throw new Denied(409,'Сначала загрузите приложение №1 — исходную спецификацию');const result=executeWorkflow(state,actor,'workflow',{orderId:o.id,revision:b.revision,pipeline:'execution',stage:'Проектирование'});await persist();return reply(result);}
  if(route==='workshop-contact-save'){const result=saveWorkshopContact(state,actor,b);await persist();return reply(result);}
  if(['supply-save','supply-status'].includes(route)){const result=executeSupply(state,actor,route,b);await persist();return reply(result);}
  if(route==='installer-assign'){const result=assignInstallerCrew(state,actor,b);await persist();return reply(result);}
  if(route==='visit-save'){
   const result=executeInstaller(state,actor,route,b);
   const visit=state.installationVisits?.find(visit=>visit.id===result.id);
   await persist(visit?'visit-update:'+visit.id+':'+visit.revision:undefined);
   const delivery=visit?(await visitDeliveryStates(db,state,[visit]))[visit.id]:undefined;
   return reply({...result,delivery});
  }
  if(['installer-contact-save','installer-save','visit-confirm','visit-result','invoice-save','invoice-status'].includes(route)){
   const result=executeInstaller(state,actor,route,b);await persist();return reply(result);
  }
  if(route.startsWith('inquiry-')){
   if(!crm){const result=executeInquiry(state,actor,route,b);await persist();return reply(result);}
   // Inquiry commands change only the snapshot. Replay against the latest state
   // when another card won the commit; executeInquiry still checks this card's revision.
   for(let attempt=0;attempt<3;attempt++){
    const current=await crmStore<{payload:WorkState;version:number}>(crm,'/snapshot');
    const next=current.payload;next.actors=activeActors;next.working=true;
    const result=executeInquiry(next,actor,route,b);
    try{
     await crmStore(crm,'/snapshot','PUT',{version:current.version,payload:{...next,actors:[]}});
     return reply(result);
    }catch(error){if(!(error instanceof Denied)||error.status!==409||attempt===2)throw error;}
   }
  }
  if(route.startsWith('market-')){const existing=new Set(state.orders.map(o=>o.id));const result=executeMarketplace(state,actor,route,b);for(const o of state.orders)if(!existing.has(o.id))firstTask(state,actor,o);await persist();return reply(result);}
  if((route==='workflow'&&b.pipeline==='execution'&&b.stage==='Завершено')||(route==='status'&&b.stage==='Завершён')){
   const order=getOrder(state,actor,String(b.orderId));const pack=await packStatus(order);if(pack.missing.length)throw new Denied(409,'Не закрыт комплект: '+pack.missing.join(', '));if(!order.shipment)throw new Denied(409,'Сначала оформите отпуск из цеха');
   const systemReader:Actor={id:'accounting-completeness',name:'',role:'director',active:true};
   const registry=await db.prepare("SELECT payload FROM work_accounting_records WHERE json_extract(payload,'$.orderId')=?").bind(order.id).all<{payload:string}>();
   const [account]=await accountingCards(systemReader,[order],registry.results.map(r=>JSON.parse(r.payload)),await accountingFiles(db,systemReader));
   if(!account.closed)throw new Denied(409,'Бухгалтерский комплект по объекту ещё открыт');

  }
  if(['task-create','task-complete','task-reschedule','workflow','details','note'].includes(route)){const previous = route==='workflow'&&b.pipeline==='sales' ? workflowStages(getOrder(state,actor,String(b.orderId))).salesStage : undefined;
   const index=route==='note'?state.orders.findIndex(order=>order.id===b.orderId):-1;
   const note=index<0?undefined:{index,original:JSON.stringify(state.orders[index])};
   const result=executeWorkflow(state,actor,route,b);
   if(previous&&previous!==b.stage){
    const inquiry=state.inquiries?.find(i=>i.orderId===b.orderId);
    if(inquiry?.stageTaskId){cancelTeamHandoff(state,inquiry.stageTaskId);inquiry.stageTaskId=undefined;}
   }
   await persist(undefined,note);return reply(result);}
  if(route==='create'){
   if(!['director','manager'].includes(actor.role))throw new Denied();exact(b,['requestId','title','client','address','system','quantity','area','installationMode','installationFee','deliveryMode','receiverName','receiverPhone','due','managerId','engineerId','productionId','installerId','phone','email','source','clientType','contactChannel','telegramContact','maxContact']);
   const key=b.requestId===undefined?'':text(b.requestId,36,true);
   let digest='';
   if(key){
    if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(key))throw new Denied(400,'Некорректный номер запроса');
    const bytes=new TextEncoder().encode(JSON.stringify(Object.keys(b).sort().map(k=>[k,b[k]])));
    digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
    const previous=state.orderRequests?.find(row=>row.key===key&&row.actor===actor.id);
    if(previous){
     getOrder(state,actor,previous.orderId);
     if(previous.digest!==digest)throw new Denied(409,'Сделка уже создана. Обновите список и откройте её для изменения.');
     return reply({id:previous.orderId});
    }
   }
   if(state.orders.length>=100)throw new Denied(409,'Достигнут лимит первого рабочего контура: 100 объектов');
   const assigned=(key:string,role:Role,fallback='')=>{const value=b[key]===undefined||b[key]===''?fallback:text(b[key],40);if(value&&!(key==='managerId'&&value===actor.id&&actor.role==='director')&&!activeActors.some(a=>a.id===value&&a.role===role))throw new Denied(400,'Ответственный сотрудник недоступен');return value;};
   const managerId=actor.role==='manager'?actor.id:assigned('managerId','manager',actor.id);if(actor.role==='manager'&&b.managerId&&b.managerId!==actor.id)throw new Denied();
   const quantity=integer(b.quantity,1,10000),area=b.area;if(typeof area!=='number'||!Number.isFinite(area)||area<0||area>100000)throw new Denied(400,'Проверьте площадь');
   const phone=b.phone===undefined?'':text(b.phone,50),email=b.email===undefined?'':text(b.email,160);if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Denied(400,'Проверьте email');
   const clientType=String(b.clientType??'unspecified') as ClientType;if(!Object.hasOwn(clientTypes,clientType))throw new Denied(400,'Выберите тип клиента');
   const order:Order&WorkflowFields={...installationTerms(b),...deliveryTerms(b),id:'P1-'+crypto.randomUUID().slice(0,8).toUpperCase(),title:text(b.title,160,true),client:text(b.client,160,true),address:text(b.address,400,true),system:text(b.system,160,true),quantity,area:Math.round(area*100)/100,due:date(b.due),managerId,engineerId:assigned('engineerId','engineer'),productionId:assigned('productionId','production'),installerId:assigned('installerId','installer'),stage:'Новая заявка',task:'',assembly:'',installation:'',report:'',readiness:0,contract:0,paid:0,purchase:0,cost:0,quote:0,revision:1,source:b.source===undefined?'Telegram · P1 CONTROL':text(b.source,160),phone,email,clientType,...customerContact(b),salesStage:'Новая заявка',executionStage:'Не запущено',priority:'normal'};
   if(key)(state.orderRequests??=[]).push({key,actor:actor.id,digest,orderId:order.id});
   state.orders.unshift(order);firstTask(state,actor,order);record(state,actor,'create',order.id,'Создана рабочая карточка объекта');await persist();return reply({id:order.id});
  }
  if(route==='installation-interest'){
   exact(b,['orderId']);
   if(actor.role!=='installer')throw new Denied();
   const job=state.orders.find(row=>row.id===b.orderId&&openInstallation(state,row));
   if(!job)throw new Denied(409,'Заказ уже недоступен');
   job.installationApplicants??=[];
   if(!job.installationApplicants.includes(actor.id)){job.installationApplicants.push(actor.id);job.revision++;record(state,actor,route,job.id,'Монтажник откликнулся на заказ');await persist()}
   return reply({ok:true});
  }
  const o=getOrder(state,actor,String(b.orderId));
  if(route==='accounting-import-expense'){
   await accountingAccess(db,actor);exact(b,['orderId','revision','fileId','kind']);
   const kind=String(b.kind) as keyof typeof expenseKinds,id=text(b.fileId,64,true);
   if(o.revision!==b.revision||o.expenseChecks?.[id])throw new Denied(409,'Обновите карточку');
   if(!Object.hasOwn(expenseKinds,kind)||!await db.prepare("SELECT id FROM work_engineering_files WHERE order_id=? AND id=? AND kind='vidnal_invoice' AND status!='withdrawn'").bind(o.id,id).first())throw new Denied(400,'Выберите входящий счёт этого объекта');
   o.supplierExpenseKind??={};o.supplierExpenseKind[id]=kind;if(o.estimateOnly)delete o.estimateOnly[id];o.revision++;record(state,actor,route,o.id,'Определена статья входящего счёта');
  }else if(route==='accounting-final-act'){
   await accountingAccess(db,actor);exact(b,['orderId','revision','recordId']);
   if(o.revision!==b.revision)throw new Denied(409,'Обновите карточку');
   const recordId=text(b.recordId,64,true);
   const act=await db.prepare("SELECT r.id FROM work_accounting_records r JOIN work_accounting_files f ON f.record_id=r.id AND f.kind='act' WHERE r.id=? AND r.kind='act' AND json_extract(r.payload,'$.orderId')=? AND json_extract(r.payload,'$.status')='signed'").bind(recordId,o.id).first();
   if(!act)throw new Denied(400,'Выберите подписанный акт с файлом этого заказа');
   o.realizationRecordId=recordId;o.revision++;record(state,actor,route,o.id,'Указан итоговый документ реализации');
  }else if(route==='accounting-writeoff'){
   await accountingAccess(db,actor);exact(b,['orderId','revision','fingerprint','amounts']);
   if(o.revision!==b.revision)throw new Denied(409,'Обновите карточку');
   const [before]=await accountingCards(actor,[o],[],[]);
   if(before.fingerprint!==b.fingerprint)throw new Denied(409,'Состав расходов изменился');
   if(b.amounts!==undefined){
    if(!Array.isArray(b.amounts)||b.amounts.length>300)throw new Denied(400);
    for(const amount of b.amounts){
     if(!amount||typeof amount!=='object')throw new Denied(400);
     const purchase=before.purchases.find(p=>p.id===amount.id&&!p.estimate&&p.kopecks===null&&p.receipts[0]?.id===amount.receiptId);
     if(!purchase||!amount.receiptId||o.expenseChecks?.[purchase.id])throw new Denied(409,'Сверьте первичные документы');
     o.expenseChecks??={};o.expenseChecks[purchase.id]={kopecks:integer(amount.kopecks,1,10000000000),receiptId:amount.receiptId,by:actor.id,at:new Date().toISOString()};
    }
   }
   const [card]=await accountingCards(actor,[o],[],[]);
   if(!card.canWrite)throw new Denied(409,'Комплект расходов изменился или ещё не готов');
   o.writeoff={fingerprint:card.fingerprint,by:actor.id,at:new Date().toISOString()};o.revision++;
   record(state,actor,route,o.id,'Бухгалтер подтвердил списание по комплекту заказа');
  }else if(route==='expense-estimate'){
   exact(b,['orderId','revision','fileId','estimate']);
   if(!['director','accountant'].includes(actor.role))throw new Denied();
   if(o.revision!==b.revision||o.shipment)throw new Denied(409,'Обновите карточку заказа');
   const id=text(b.fileId,64,true);
   const file=await db.prepare('SELECT kind FROM work_engineering_files WHERE id=? AND order_id=?').bind(id,o.id).first<{kind:string}>();
   if(typeof b.estimate!=='boolean'||!file||!(Object.hasOwn(expenseKinds,file.kind)||file.kind==='vidnal_invoice')||o.expenseChecks?.[id])throw new Denied(400,'Выберите неподтверждённый счёт заказа');
   o.estimateOnly??={};o.estimateOnly[id]=b.estimate;o.revision++;
   record(state,actor,route,o.id,b.estimate?'Счёт оставлен для расчёта':'Счёт возвращён к закупкам');
  }else if(route==='expense-confirm'){
   exact(b,['orderId','revision','fileId','kopecks','receiptId']);
   if(!['director','accountant'].includes(actor.role))throw new Denied();
   if(o.revision!==b.revision)throw new Denied(409,'Обновите карточку');
   const id=text(b.fileId,64,true),kopecks=integer(b.kopecks,1,10000000000);
   const file=await db.prepare('SELECT kind,status FROM work_engineering_files WHERE id=? AND order_id=?').bind(id,o.id).first<{kind:string;status:string}>();
   if(!file||!Object.hasOwn(expenseKinds,file.kind)||file.status==='withdrawn')throw new Denied(400,'Выберите счёт расходов объекта');
   const receiptId=text(b.receiptId,64,true);
   const receipt=await db.prepare("SELECT id FROM work_engineering_files WHERE order_id=? AND kind='supplier_receipt' AND title=? AND status!='withdrawn' ORDER BY version DESC LIMIT 1").bind(o.id,id).first<{id:string}>();
   if(!receipt||receipt.id!==receiptId)throw new Denied(409,'Приложите накладную, УПД или акт к этому счёту');
   if(o.estimateOnly?.[id])throw new Denied(409,'Счёт оставлен только для расчёта');
   if(o.expenseChecks?.[id])throw new Denied(409,'Расход уже подтверждён');
   o.expenseChecks??={};o.expenseChecks[id]={kopecks,by:actor.id,at:new Date().toISOString(),receiptId};o.revision++;
   record(state,actor,route,o.id,'Проверен расход по объекту');
  }else if(route==='shipment-release'){
   exact(b,['orderId','revision','batchId','quantity']);
   if(!['director','engineer','production'].includes(actor.role))throw new Denied();
   const partial=b.batchId!==undefined||b.quantity!==undefined;
   const batchId=partial?text(b.batchId,36,true):'';
   if(partial&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(batchId))throw new Denied(400,'Проверьте номер партии');
   const prior=o.batches?.find(batch=>batch.id===batchId);
   if(prior){
    if(prior.quantity!==b.quantity||prior.by!==actor.id)throw new Denied(409,'Партия уже зарегистрирована');
    return reply({ok:true});
   }
   if(o.shipment&&partial)throw new Denied(409,'Заказ уже отгружен');
   if(o.shipment)return reply({ok:true});
   if(o.batches?.length&&!partial)throw new Denied(409,'Укажите количество в оставшейся партии');
   if(b.revision!==o.revision)throw new Denied(409,'Обновите карточку');
   if(!(o.contract>0 && o.paid>=o.contract && o.readiness===100))throw new Denied(409,actor.role==='engineer'?'Отпуск пока закрыт. Проверьте готовность с руководителем.':'Для отпуска нужны полная оплата и готовность изделий 100%');
   const missing=(await packStatus(o)).missing.filter(label=>label!=='Акт выполненных работ');if(missing.length)throw new Denied(409,actor.role==='engineer'?'Комплект документов ещё не готов.':'Не закрыт комплект: '+missing.join(', '));
   const release={at:new Date().toISOString(),by:actor.id,name:actor.name};
   if(partial){
    const remaining=o.quantity-(o.batches??[]).reduce((sum,batch)=>sum+batch.quantity,0);
    const quantity=integer(b.quantity,1,remaining);
    (o.batches??=[]).push({...release,id:batchId,quantity});
    record(state,actor,route,o.id,`Отгружено изделий — ${quantity}. Остаток — ${remaining-quantity}`);
    if(quantity<remaining){
     o.revision++;
     await persist();
     return reply({ok:true});
    }
   }
   o.shipment=release;o.revision++;
   o.updRequest={orderId:o.id,createdAt:o.shipment.at,status:'awaiting_diadok'};
   record(state,actor,route,o.id,'Товар отпущен из цеха. Создано задание на УПД в Диадок');
  }else if(route==='payment-plan'){
   exact(b,['orderId','plan','revision']);
   if(!['director','accountant'].includes(actor.role))throw new Denied();
   if(b.revision!==o.revision)throw new Denied(409,'Обновите карточку');
   if(b.plan!=='full'&&b.plan!=='split')throw new Denied(400,'Выберите схему оплаты');
   o.paymentPlan=b.plan;o.revision++;
   record(state,actor,route,o.id,b.plan==='full'?'100% предоплата':'80% + 20% перед отгрузкой');
  }else if(route==='payment'){
   exact(b,['orderId','amount','requestId','revision']);if(!['director','accountant'].includes(actor.role))throw new Denied();const id=text(b.requestId,36,true);if(!/^[a-f0-9-]{36}$/i.test(id))throw new Denied(400);
   const amount=integer(b.amount,1);const previous=state.payments.find(x=>x.id===id);if(previous){if(previous.orderId!==o.id||previous.amount!==amount||previous.actorId!==actor.id)throw new Denied(409);return reply({ok:true});}
   if(b.revision!==o.revision)throw new Denied(409,'Обновите карточку');if(o.paid+amount>o.contract)throw new Denied(400,'Оплата превышает остаток по договору');o.paid+=amount;o.revision++;state.payments.push({id,orderId:o.id,amount,actorId:actor.id,at:new Date().toISOString()});record(state,actor,route,o.id,'Зарегистрирована оплата');
  }else if(route==='acceptance'){
   exact(b,['orderId','text','revision']);if(actor.role!=='director')throw new Denied();if(b.revision!==o.revision)throw new Denied(409,'Обновите карточку');o.report=text(b.text,1000,true);o.revision++;record(state,actor,route,o.id,'Сохранён отчёт по приёмке');
  }else if(route==='commercial'){
   exact(b,['orderId','quote','contract','revision']);if(!['director','accountant'].includes(actor.role))throw new Denied();if(b.revision!==o.revision)throw new Denied(409,'Обновите карточку');const contract=integer(b.contract);if((o.batches?.length||o.shipment)&&contract!==o.contract)throw new Denied(409,'Отгрузка уже началась');if(contract<o.paid)throw new Denied(400,'Сумма договора меньше зарегистрированных оплат');o.quote=integer(b.quote);o.contract=contract;o.revision++;record(state,actor,route,o.id,'Обновлены суммы предложения и договора');
  }else if(route==='task'){
   exact(b,['orderId','text','revision']);if(b.revision!==o.revision)throw new Denied(409,'Обновите карточку');const value=text(b.text,1000,true);
   if(['director','engineer'].includes(actor.role))o.task=value;else if(actor.role==='production')o.assembly=value;else if(actor.role==='installer')o.report=value;else throw new Denied();o.revision++;record(state,actor,route,o.id,'Обновлено задание или отчёт');
  }else if(route==='assign'){
   exact(b,['orderId','managerId','engineerId','productionId','installerId','engineerName','productionName','installerName','revision']);if(!['director','manager'].includes(actor.role))throw new Denied();if(b.revision!==o.revision)throw new Denied(409,'Обновите карточку');
   const oldAssignments=[o.managerId,o.engineerId,o.productionId,o.installerId];
   const changes:Partial<Order>={},descriptions:string[]=[];
   if(b.managerId!==undefined){
    if(actor.role!=='director')throw new Denied();const value=text(b.managerId,40,true),target=activeActors.find(a=>a.id===value);
    if(!target||target.role!=='manager'&&!(target.role==='director'&&(value===actor.id||value===o.managerId)))throw new Denied(400,'Сотрудник недоступен');
    changes.managerId=value;descriptions.push('Менеджер: '+target.name);
   }
   for(const [idKey,nameKey,role,label] of [['engineerId','engineerName','engineer','Инженер'],['productionId','productionName','production','Производство'],['installerId','installerName','installer','Монтажная бригада']] as const){
    if(b[idKey]===undefined&&b[nameKey]===undefined)continue;
    const id=b[idKey]===undefined?'':text(b[idKey],40),name=b[nameKey]===undefined?'':assigneeName(b[nameKey]);
    if(id&&name)throw new Denied(400,'Выберите сотрудника команды или укажите имя вручную');
    const target=id?activeActors.find(a=>a.id===id&&a.role===role):undefined;if(id&&!target)throw new Denied(400,'Сотрудник недоступен');
    if(idKey==='installerId'&&(id!==o.installerId||name!==(o.installerName??'')))changes.installerProfileId=undefined;
    changes[idKey]=id;changes[nameKey]=name;
    descriptions.push(label+': '+(target?.name||(name?name+' (вручную)':'не назначен')));
   }
   Object.assign(o,changes);
   const newAssignments=[o.managerId,o.engineerId,o.productionId,o.installerId];
   for(const t of state.tasks||[]){if(t.orderId!==o.id||t.status!=='open')continue;const i=oldAssignments.indexOf(t.assigneeId);if(i<0||oldAssignments[i]===newAssignments[i])continue;const target=newAssignments[i]||o.managerId;if(activeActors.some(a=>a.id===target)){t.assigneeId=target;Object.assign(t,{assignedAt:new Date().toISOString()});t.revision++;}}
   o.revision++;record(state,actor,route,o.id,'Обновлены ответственные и открытые задания'+(descriptions.length?'. '+descriptions.join('; '):''));
  }else if(['status','readiness'].includes(route)){
   if(route==='status'&&o.stage==='Производство'&&o.readiness!==100)throw new Denied(409,'Сначала подтвердите готовность изделий 100%');
   if(route==='status'&&o.stage==='Производство'&&!o.shipment)throw new Denied(409,'Сначала подтвердите отпуск из цеха');
   if(route==='status'&&o.stage==='Монтаж'&&!o.shipment)throw new Denied(409,'Сначала оформите отпуск из цеха');
   if(route==='status'&&o.stage==='Монтаж'&&!o.report)throw new Denied(409,'Сначала добавьте отчёт по монтажу');
   if(route==='readiness'&&(o.shipment||o.batches?.length)&&b.value!==100)throw new Denied(409,'Отгрузка уже началась');
   execute(state,actor,route,b);
  }else throw new Denied(404);
  await persist();return reply({ok:true});
 }catch(e){if(e instanceof Denied)return reply({error:e.message},e.status);console.error('P1 working request failed',e instanceof Error?e.message:e);return reply({error:'Операция не завершена. Обновите данные и повторите.'},500);}
}
function safeMember(m:Member){return {telegramId:m.telegram_id,id:actorId(m.telegram_id),name:m.name,username:m.username,role:m.role,status:m.status,requestedRole:isRequestableWorkRole(m.requested_role)?m.requested_role:null};}
