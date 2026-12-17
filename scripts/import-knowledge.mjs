import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const root=process.argv[2];if(!root?.startsWith('/'))throw Error('Use an absolute prepared-catalogue directory');
if(process.stdin.isTTY)process.stdin.setRawMode(true);
process.stdin.setEncoding('utf8');process.stdout.write('Ready for private Site access\n');let input='';
process.stdin.on('data',async chunk=>{input+=chunk;if(!input.includes('\n'))return;process.stdin.pause();try{
 const {serviceToken}=JSON.parse(input.slice(0,input.indexOf('\n')));input='';if(typeof serviceToken!=='string'||serviceToken.length<10)throw Error();
 const runnerKey=createHash('sha256').update('p1-notification-runner-v1:'+serviceToken).digest('hex');
 const origin='https://p1-control-prototype.invalid';
 async function call(route,body,binary=false){for(let attempt=0;attempt<4;attempt++){let response;try{response=await fetch(origin+'/api/work/'+route,{method:'POST',headers:{'Content-Type':binary?'application/pdf':'application/json','OAI-Sites-Authorization':'Bearer '+serviceToken,'X-P1-Dispatch-Key':runnerKey},body:binary?body:JSON.stringify(body),signal:AbortSignal.timeout(90000)});}catch{if(attempt<3)continue;throw Error('Site connection unavailable');}if(response.status===403)throw Error('Site service access refused (403)');if(route==='knowledge-check'&&!response.ok)return {test:'unavailable',http:response.status};if((response.status>=500||response.status===429||response.status===409)&&attempt<3){await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));continue;}if(!response.ok)throw Error('Catalogue import HTTP '+response.status);return await response.json();}throw Error('Import unavailable')}
 const docs=JSON.parse(await fs.readFile(path.join(root,'manifest.json'),'utf8')).sort((a,b)=>a.pages-b.pages);let complete=0,pages=0,index=0,stopped=false;
 async function worker(){while(index<docs.length&&!stopped){const d=docs[index++];try{const {path:file,...meta}=d;const registered=await call('knowledge-import?mode=document',meta);if(registered.status!=='ready'){
  let pdf=await fs.readFile(file);if(createHash('sha256').update(pdf).digest('hex')!==d.sha)throw Error('Source checksum changed');
  for(let part=0;part<d.parts.length;part++)if(!registered.uploadedParts?.includes(part))await call('knowledge-import?mode=pdf&document='+d.id+'&part='+part,pdf.subarray(part*8*1024*1024,(part+1)*8*1024*1024),true);pdf=null;
  for(let first=1;first<=d.pages;first+=8){const batch=[];for(let n=first;n<=Math.min(d.pages,first+7);n++){if(registered.uploadedPages?.includes(n))continue;batch.push({page:n,text:await fs.readFile(path.join(root,d.id,n+'.txt'),'utf8'),image:(await fs.readFile(path.join(root,d.id,n+'.jpg'))).toString('base64')})}if(batch.length){let start=0;while(start<batch.length){let end=start+1;while(end<batch.length&&JSON.stringify(batch.slice(start,end+1)).length<4500000)end++;await call('knowledge-import?mode=pages',{document:d.id,pages:batch.slice(start,end)});start=end;}}}
  await call('knowledge-import?mode=finalize',{document:d.id});
 }complete++;pages+=d.pages;process.stdout.write(JSON.stringify({complete,total:docs.length,pages,brand:d.brand})+'\n');}catch(error){stopped=true;throw error;}}}
 await Promise.all(Array.from({length:12},()=>worker()));
 const check=await call('knowledge-check',{});process.stdout.write(JSON.stringify({finished:true,documents:check.documents?.length??complete,pages:check.pages??pages,chat:check.test,chatHttp:check.http,sources:check.sources})+'\n');process.exit(0);
 }catch(error){process.stdout.write(JSON.stringify({finished:false,error:error.message||'Knowledge import failed'})+'\n');process.exit(1);}});
