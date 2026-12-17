import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../../chatgpt-auth';
import {handle,json} from '../../../../lib/api';
export const dynamic='force-dynamic';
async function dispatch(req:Request,{params}:{params:Promise<{path:string[]}>}){
 const user=await getChatGPTUser();
 // Internal development preview only. Production builds have NODE_ENV=production.
 const localPreview=process.env.NODE_ENV==='development'&&['terminal.local','localhost','127.0.0.1'].includes(new URL(req.url).hostname);
 if(!localPreview)return json({error:'Учебный режим отключён'},404);
 if(!env.DB)return json({error:'Хранилище прототипа пока недоступно'},503);
 return handle(req,(await params).path,user?.userId??(localPreview?'isolated-local-preview':null),env.DB);
}
export const GET=dispatch;
export const POST=dispatch;
