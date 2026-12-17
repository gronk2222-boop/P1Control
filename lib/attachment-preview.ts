export async function previewKind(blob:Blob){
 const header=String.fromCharCode(...new Uint8Array(await blob.slice(0,12).arrayBuffer()));
 if(header.startsWith('%PDF-'))return 'pdf';
 if(/^([\x89]PNG|\xff\xd8\xff|RIFF[\s\S]{4}WEBP)/.test(header))return 'photo';
 return 'unsupported';
}

export function sheetScale(width:number,height:number,container:number,density:number,zoom:number){
 const target=Math.max(800,container*Math.min(2,Math.max(1,density)))*zoom;
 return Math.min(target/width,4096/Math.max(width,height),Math.sqrt(8000000/(width*height)));
}

export async function paintPhoto(file:Blob,canvas:HTMLCanvasElement,limit:number,signal?:AbortSignal,white=false){
 const image=await createImageBitmap(file);
 try{
  if(signal?.aborted)return;
  const scale=Math.min(1,limit/Math.max(image.width,image.height));
  canvas.width=Math.max(1,Math.round(image.width*scale));
  canvas.height=Math.max(1,Math.round(image.height*scale));
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Фото не открывается');
  if(white){ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)}
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
 }finally{image.close()}
}
