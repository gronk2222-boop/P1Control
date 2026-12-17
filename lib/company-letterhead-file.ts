import {shareImport} from './work-home.ts';
import type {BillParty} from './billing-shared';
import {companyFontPaths,companyPdfFilename} from './company-letterhead.ts';

const loadFonts=shareImport(()=>Promise.all(companyFontPaths.map(async path=>{
   const response=await fetch(path);
   if(!response.ok)throw new Error('Шрифт для PDF недоступен.');
   return new Uint8Array(await response.arrayBuffer());
  })));

async function generate(party:BillParty){
 const [{createCompanyLetterheadPDF},[regular,bold]]=await Promise.all([
  import('./company-letterhead-pdf.ts'),loadFonts(),
 ]);
 const pdf=await createCompanyLetterheadPDF(party,[regular,bold]);
 return new File([new Uint8Array(pdf).buffer],companyPdfFilename,{type:'application/pdf'});
}

// The cached file only lives as long as this company card. An edit invalidates it.
const files=new WeakMap<BillParty,{snapshot:string;file:Promise<File>}>();
export function companyLetterheadFile(party:BillParty){
 const snapshot=JSON.stringify(party);
 const cached=files.get(party);
 if(cached?.snapshot===snapshot)return cached.file;
 const file=generate({...party}).catch(error=>{
  if(files.get(party)?.file===file)files.delete(party);
  throw error;
 });
 files.set(party,{snapshot,file});
 return file;
}
