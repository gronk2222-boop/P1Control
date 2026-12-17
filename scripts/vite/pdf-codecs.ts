import {createHash} from 'node:crypto';
import type {Plugin} from 'vite';

// fontkit 1.1.1 ships codecs and font layout as one ES module. Split at
// the format registry, with the original bindings intact. A new release
// must use the untouched bundle until its interface has been checked.
export function pdfCodecs():Plugin {
 const moduleId='virtual:p1-pdf-codecs';
 const bindings='buffer_1,restructure,commonjsGlobal,utils_2,utils_1,lib,createCommonjsModule,nextTick';
 let codecs='';
 return {
  name:'p1-pdf-codecs',apply:'build',enforce:'pre',
  resolveId(id){if(id===moduleId)return '\0'+moduleId},
  load(id){if(id==='\0'+moduleId)return codecs},
  transform(code,id){
   if(!id.endsWith('/@pdf-lib/fontkit/dist/fontkit.es.js'))return;
   const boundary=code.indexOf('var formats = [];');
   if(boundary<0||createHash('sha256').update(code).digest('hex')!=='62ad9c769e6a7a9028b0c711504908f0a231955b39619aaabd56dd4eabe800be')return;
   // Resolve pako at the original import site (pnpm uses isolated dependencies).
   const start=code.indexOf('\n')+1;
   codecs=code.slice(start,boundary)+'\nexport {'+bindings+'};';
   return {code:code.slice(0,start)+'import {'+bindings+'} from "'+moduleId+'";\n'+code.slice(boundary),map:null};
  }
 };
}
