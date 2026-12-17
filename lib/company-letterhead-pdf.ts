import fontkit from '@pdf-lib/fontkit';
import {PDFDocument,rgb,type PDFFont} from 'pdf-lib';
import type {BillParty} from './billing-shared.ts';
import {companyLetterheadSections} from './company-letterhead.ts';

const width=595.28,height=841.89,margin=42,contentWidth=width-2*margin;
const ink=rgb(.10,.15,.19),muted=rgb(.30,.36,.39),gold=rgb(.76,.59,.29),pale=rgb(.97,.96,.93),line=rgb(.88,.89,.89),white=rgb(1,1,1);

function wrap(text:string,font:PDFFont,size:number,maxWidth:number){
 const lines:string[]=[];
 let current='';
 for(const word of text.trim().split(/\s+/)){
  const next=current?current+' '+word:word;
  if(font.widthOfTextAtSize(next,size)<=maxWidth){current=next;continue;}
  if(current){lines.push(current);current='';}
  for(const character of word){
   if(current&&font.widthOfTextAtSize(current+character,size)>maxWidth){lines.push(current);current='';}
   current+=character;
  }
 }
 if(current)lines.push(current);
 return lines;
}

export async function createCompanyLetterheadPDF(party:BillParty,fonts:readonly [Uint8Array,Uint8Array]){
 const doc=await PDFDocument.create();
 doc.registerFontkit(fontkit);
 doc.setTitle('Реквизиты компании — '+party.name);
 doc.setAuthor('Производство №1');
 const [regular,bold]=await Promise.all(fonts.map(bytes=>doc.embedFont(bytes,{subset:true})));
 let page=doc.addPage([width,height]),y=height-margin;

 const company=wrap(party.name,bold,13,contentWidth-40);
 function header(){
  const boxHeight=92+company.length*17;
  page.drawRectangle({x:margin,y:height-margin-boxHeight,width:contentWidth,height:boxHeight,color:ink});
  page.drawRectangle({x:margin,y:height-margin-4,width:contentWidth,height:4,color:gold});
  const brand='ПРОИЗВОДСТВО';
  page.drawText(brand,{x:margin+20,y:height-margin-36,size:14,font:bold,color:white});
  page.drawText('№1',{x:margin+26+bold.widthOfTextAtSize(brand,14),y:height-margin-36,size:14,font:bold,color:gold});
  page.drawText('Реквизиты компании',{x:margin+20,y:height-margin-70,size:24,font:bold,color:white});
  company.forEach((row,i)=>page.drawText(row,{x:margin+20,y:height-margin-91-i*17,size:13,font:bold,color:white}));
  y=height-margin-boxHeight-21;
 }
 function nextPage(){
  page=doc.addPage([width,height]);
  header();
 }
 function sectionTitle(title:string){
  page.drawRectangle({x:margin,y:y-23,width:contentWidth,height:23,color:pale});
  page.drawRectangle({x:margin,y:y-23,width:3,height:23,color:gold});
  page.drawText(title,{x:margin+11,y:y-15.4,size:11,font:bold,color:ink});
  y-=24;
 }

 header();
 for(const section of companyLetterheadSections(party)){
  if(y<115)nextPage();
  sectionTitle(section.title);
  for(const {label,value} of section.rows){
   const labels=wrap(label,regular,9,150),values=wrap(value,bold,10.1,contentWidth-184);
   const count=Math.max(1,labels.length,values.length);
   const capacity=()=>Math.floor((y-62-11)/13.4);
   if(count>capacity()&&y<height-margin-(92+company.length*17)-21-24){nextPage();sectionTitle(section.title)}
   for(let offset=0;offset<count;){
    const size=Math.min(count-offset,capacity());
    if(size<1)throw Error('Название компании не помещается на листе');
    labels.slice(offset,offset+size).forEach((row,i)=>page.drawText(row,{x:margin+11,y:y-16-i*13.4,size:9,font:regular,color:muted}));
    values.slice(offset,offset+size).forEach((row,i)=>page.drawText(row,{x:margin+166,y:y-16-i*13.4,size:10.1,font:bold,color:ink}));
    y-=Math.max(25,11+size*13.4);
    offset+=size;
    page.drawLine({start:{x:margin,y},end:{x:width-margin,y},thickness:.5,color:line});
    if(offset<count){nextPage();sectionTitle(section.title)}
   }
  }
  y-=13;
 }
 for(const sheet of doc.getPages()){
  sheet.drawLine({start:{x:margin,y:54},end:{x:width-margin,y:54},thickness:1,color:gold});
  sheet.drawText('ПРОИЗВОДСТВО №1',{x:margin,y:36,size:8.5,font:bold,color:ink});
  const footer='Реквизиты компании';
  sheet.drawText(footer,{x:width-margin-regular.widthOfTextAtSize(footer,8.5),y:36,size:8.5,font:regular,color:muted});
 }

 return doc.save();
}
