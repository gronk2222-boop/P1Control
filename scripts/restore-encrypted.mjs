import {open,readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {recoverStored} from '../lib/backup-clock.ts';
import {restoreRecovery} from './restore-recovery.mjs';

// Read a local copy of a single encrypted directory. No connections to CRM or notification services.
export async function restoreEncrypted(directory,destination,secret){
 const started=Number(resolve(directory).split(/[\\/]/).at(-1));
 const prefix='p1-recovery/v1/'+started+'/';
 const bucket={async get(key){
  const name=key.slice(prefix.length);
  if(!key.startsWith(prefix)||!/^(database|complete|file-\d+)$/.test(name))throw Error('Invalid backup path');
  const bytes=await readFile(join(directory,name));
  return {arrayBuffer:async()=>Uint8Array.from(bytes).buffer};
 }};
 const response=await recoverStored(bucket,secret,started);
 const folder=await mkdtemp(join(tmpdir(),'p1-isolated-'));
 try{
  const input=join(folder,'archive.ndjson');
  const handle=await open(input,'wx',0o600);
  try{for await(const chunk of response.body)await handle.writeFile(chunk)}finally{await handle.close()}
  return await restoreRecovery(input,destination);
 }finally{await rm(folder,{recursive:true,force:true})}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [directory,destination]=process.argv.slice(2);
 if(!directory||!destination||!process.env.P1_NOTIFICATION_ENCRYPTION_KEY)throw Error('Supply backup directory, new restore path and protected runtime key');
 console.log(await restoreEncrypted(directory,destination,process.env.P1_NOTIFICATION_ENCRYPTION_KEY));
}
