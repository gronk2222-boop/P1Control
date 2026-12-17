import {corporateSender} from './corporate-mail-shared.ts';

export type SmtpSocket={
 readable:ReadableStream<Uint8Array>;
 writable:WritableStream<Uint8Array>;
 opened:Promise<unknown>;
 closed:Promise<unknown>;
 close:()=>Promise<void>;
};
type Attachment={name:string;bytes:Uint8Array};
export type CorporateMessage={id:string;to:string;subject:string;body:string;attachment?:Attachment};
export type SmtpTransport=(password:string,message?:CorporateMessage)=>Promise<void>;
export class SmtpFailure extends Error {
 readonly kind:'credentials'|'rejected'|'unavailable'|'unknown';
 constructor(kind:SmtpFailure['kind']){super(kind);this.kind=kind;}
}
const encoder=new TextEncoder();
const crlf='\r\n';

function base64(bytes:Uint8Array,wrap=false){
 const chunks:string[]=[];
 // Keep the chunks aligned to both Base64 groups and MIME line boundaries.
 const chunkSize=57*128;
 for(let offset=0;offset<bytes.length;offset+=chunkSize){
  const encoded=btoa(String.fromCharCode(...bytes.subarray(offset,offset+chunkSize)));
  chunks.push(wrap?encoded.match(/.{1,76}/g)!.join(crlf):encoded);
 }
 return chunks.join(wrap?crlf:'');
}
function encodedHeader(value:string){
 const words:string[]=[];
 let bytes:number[]=[];
 for(const character of value){
  const next=encoder.encode(character);
  if(bytes.length+next.length>42){words.push(base64(new Uint8Array(bytes)));bytes=[];}
  bytes.push(...next);
 }
 if(bytes.length)words.push(base64(new Uint8Array(bytes)));
 return words.map(word=>'=?UTF-8?B?'+word+'?=').join(crlf+' ');
}
function filenameParams(name:string){
 const chunks:string[]=[];
 let part='';
 for(const character of name){
  const encoded=encodeURIComponent(character).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
  if(part.length+encoded.length>49){chunks.push(part);part='';}
  part+=encoded;
 }
 if(part)chunks.push(part);
 const safeName=name.replace(/[^a-zA-Z0-9._-]/g,'_')||'file';
 return ['filename="'+safeName+'"',...chunks.map((chunk,index)=>'filename*'+index+'*='+(index===0?"UTF-8''":'')+chunk)].join(';'+crlf+' ');
}
function mime(message:CorporateMessage,sender:string,name:string){
 const headers=[
  'From: '+encodedHeader(name)+' <'+sender+'>','To: <'+message.to+'>',
  'Subject: '+encodedHeader(message.subject),'Date: '+new Date().toUTCString(),
  'Message-ID: <'+message.id+'@'+sender.split('@')[1]+'>','MIME-Version: 1.0',
 ];
 const textPart=['Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',base64(encoder.encode(message.body),true)];
 if(!message.attachment)return [...headers,...textPart].join(crlf);
 const boundary='p1-'+message.id;
 return [...headers,'Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,...textPart,'--'+boundary,
  'Content-Type: application/octet-stream','Content-Transfer-Encoding: base64',
  'Content-Disposition: attachment;'+crlf+' '+filenameParams(message.attachment.name),'',base64(message.attachment.bytes,true),
  '--'+boundary+'--'].join(crlf);
}

export function createCorporateSmtp(open:()=>SmtpSocket,sender:string=corporateSender,name='ТД Президент'):SmtpTransport{
 return async (password,message)=>{
  let dataStarted=false,expired=false,authenticating=false;
  let cancel:ReturnType<typeof setTimeout>|undefined;
  let closeSocket:(()=>void)|undefined;
  const run=async ()=>{
   const socket=open();
   void socket.closed.catch(()=>{});
   const reader=socket.readable.getReader(),writer=socket.writable.getWriter(),decoder=new TextDecoder();
   let buffer='';
   closeSocket=()=>void socket.close().catch(()=>{});
   async function read(expected:number|number[]){
    const lines:string[]=[];
    let responseCode=0;
    while(lines.length<64){
     const end=buffer.indexOf(crlf);
     if(end<0){
      const next=await reader.read();
      if(next.done)throw new Error('SMTP connection closed');
      buffer+=decoder.decode(next.value,{stream:true});
      if(buffer.length>32768)throw new Error('SMTP response too long');
      continue;
     }
     const match=/^(\d{3})([ -])(.*)$/.exec(buffer.slice(0,end));
     buffer=buffer.slice(end+2);
     if(!match||responseCode&&responseCode!==Number(match[1]))throw new Error('Invalid SMTP response');
     responseCode=Number(match[1]);
     lines.push(match[3]);
     if(match[2]==='-')continue;
     if(!(Array.isArray(expected)?expected.includes(responseCode):responseCode===expected)){
      if(authenticating&&responseCode===535)throw new SmtpFailure('credentials');
      if(responseCode>=400&&responseCode<=499)throw new SmtpFailure('unavailable');
      if(responseCode>=500&&responseCode<=599)throw new SmtpFailure('rejected');
      throw new Error('Unexpected SMTP response');
     }
     return {code:responseCode,lines};
    }
    throw new Error('SMTP response too long');
   }
   async function command(text:string,expected:number|number[]){
    if(expired)throw new Error('SMTP timeout');
    await writer.write(encoder.encode(text+crlf));
    return read(expected);
   }
   try{
    await socket.opened;
    await read(220);
    const hello=await command('EHLO p1-control-prototype.invalid',250);
    const mechanisms=hello.lines.flatMap(line=>/^AUTH[ =](.+)$/i.exec(line)?.[1].toUpperCase().split(/\s+/)??[]);
    authenticating=true;
    if(mechanisms.includes('PLAIN')){
     const token=base64(encoder.encode('\0'+sender+'\0'+password));
     const auth=await command('AUTH PLAIN '+token,[235,334]);
     if(auth.code===334)await command(token,235);
    }else if(mechanisms.includes('LOGIN')){
     await command('AUTH LOGIN',334);
     await command(base64(encoder.encode(sender)),334);
     await command(base64(encoder.encode(password)),235);
    }else{
     throw new SmtpFailure('unavailable');
    }
    authenticating=false;
    if(message){
     await command('MAIL FROM:<'+sender+'>',250);
     await command('RCPT TO:<'+message.to+'>',[250,251]);
     await command('DATA',354);
     const payload=encoder.encode(mime(message,sender,name)+crlf+'.'+crlf);
     if(expired)throw new Error('SMTP timeout');
     dataStarted=true;
     await writer.write(payload);
     await read(250);
    }
   }finally{
    reader.releaseLock();
    writer.releaseLock();
   }
  };
  const deadline=new Promise<never>((_,reject)=>{
   cancel=setTimeout(()=>{expired=true;reject(new Error('SMTP timeout'));},12000);
  });
  try{await Promise.race([run(),deadline]);}
  catch(error){
   if(error instanceof SmtpFailure)throw error;
   throw new SmtpFailure(dataStarted?'unknown':'unavailable');
  }finally{clearTimeout(cancel);closeSocket?.();}
 };
}
