import type {SmtpSocket} from './corporate-smtp.ts';
function decodeHeader(value:string){
 return value.replace(/(\?=)\s+(=\?)/g,'$1$2').replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi,(raw,charset,encoding,data)=>{
  try{const bytes:string=encoding.toLowerCase()==='b'?atob(data):data.replaceAll('_',' ').replace(/=([0-9a-f]{2})/gi,(_:string,h:string)=>String.fromCharCode(parseInt(h,16)));return new TextDecoder(charset).decode(Uint8Array.from(bytes,c=>c.charCodeAt(0)))}catch{return raw}
 });
}
// Read headers only. No command in this session changes or deletes a message.
export type MailImportConsumer={
  oversize?:(uid:string)=>Promise<void>;
  accepts?:(headers:string)=>boolean;
  skip?:(uid:string)=>Promise<void>;
  processed:(uid:string)=>Promise<boolean>;
  receive:(uid:string,raw:Uint8Array)=>Promise<void>;
};
// UIDL survives POP3 message renumbering. Consumers acknowledge only durable imports.
export function createMailInbox(open:()=>SmtpSocket,address:string){
 return async(password:string,verifyOnly=false,consumer?:MailImportConsumer)=>{
  const sock=open();void sock.closed.catch(()=>{});
  const started=Date.now();
  const timer=setTimeout(()=>void sock.close().catch(()=>{}),consumer?90000:20000),reader=sock.readable.getReader(),writer=sock.writable.getWriter();
  const decoder=new TextDecoder(),encoder=new TextEncoder();let buffer='';
  async function line(){
   while(!buffer.includes('\r\n')){
    const chunk=await reader.read();if(chunk.done||buffer.length>65536)throw Error('Incomplete mail response');
    if(consumer){for(let i=0;i<chunk.value.length;i+=8192)buffer+=String.fromCharCode(...chunk.value.subarray(i,i+8192))}else buffer+=decoder.decode(chunk.value,{stream:true});
   }
   const end=buffer.indexOf('\r\n'),value=buffer.slice(0,end);buffer=buffer.slice(end+2);return value;
  }
  async function command(text?:string){
   if(text)await writer.write(encoder.encode(text+'\r\n'));
   const result=await line();if(!result.startsWith('+OK'))throw Error('Mail request rejected');return result;
  }
  try{
   await sock.opened;await command();await command('USER '+address);await command('PASS '+password);
   const count=Number((await command('STAT')).split(/\s+/)[1]);
   if(!Number.isSafeInteger(count)||count<0)throw Error('Invalid message count');
   const messages:{from:string;subject:string;date:string}[]=[];
   if(consumer&&!verifyOnly){
    await command('UIDL');
    const entries:{index:number;uid:string}[]=[];
    for(;;){
     const row=await line();if(row==='.')break;
     const match=/^(\d+) ([!-~]{1,70})$/.exec(row);
     if(!match||entries.length>=count)throw Error('Invalid mailbox index');
     entries.push({index:Number(match[1]),uid:match[2]});
    }
    let imported=0,checked=0;
    for(const {index,uid} of entries.reverse()){
     if(await consumer.processed(uid))continue;
     if(++checked>30||Date.now()-started>12000)break;
     if(consumer.accepts&&consumer.skip){
      await command('TOP '+index+' 0');let headers='';
      for(;;){const row=await line();if(row==='.')break;headers+=row+'\n';if(headers.length>131072)throw Error('Header too large')}
      if(!consumer.accepts(headers.replace(/\n[ \t]+/g,' '))){await consumer.skip(uid);continue}
     }
     if(consumer.oversize){
      const size=Number((await command('LIST '+index)).split(/\s+/)[2]);
      if(size>20*1024*1024){await consumer.oversize(uid);continue}
     }
     await command('RETR '+index);
     const chunks:Uint8Array[]=[];let size=0;
     for(;;){
      const row=await line();if(row==='.')break;
      const chunk=Uint8Array.from((row.startsWith('..')?row.slice(1):row)+'\r\n',c=>c.charCodeAt(0));
      size+=chunk.length;if(size>20*1024*1024)throw Error('Mail exceeds import size limit');
      chunks.push(chunk);
     }
     const raw=new Uint8Array(size);let offset=0;
     for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length}
     await consumer.receive(uid,raw);
     if(++imported===5)break;
    }
    return messages;
   }
   for(let i=count;!verifyOnly&&i>Math.max(0,count-10);i--){
    await command('TOP '+i+' 0');let headers='';
    for(;;){const text=await line();if(text==='.')break;headers+=text+'\n';if(headers.length>131072)throw Error('Header too large');}
    const unfolded=headers.replace(/\n[ \t]+/g,' ');
    const field=(key:string)=>decodeHeader(unfolded.match(new RegExp('^'+key+': *(.*)$','im'))?.[1]||'');
    messages.push({from:field('From'),subject:field('Subject'),date:field('Date')});
   }
   return messages;
  }finally{clearTimeout(timer);await sock.close().catch(()=>{});reader.releaseLock();writer.releaseLock()}
 };
}
