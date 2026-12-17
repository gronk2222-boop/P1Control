import {strToU8,zipSync} from 'fflate';

export type Workbook={title:string;widths:number[];rows:(string|number)[][];money?:number[];landscape?:boolean};
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml';
function escapeXml(value:string){
 return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
function col(n:number):string{
 return (n>26?col(Math.floor((n-1)/26)):'')+String.fromCharCode(65+(n-1)%26);
}
function relationships(type:string,target:string,styles=false){
 return strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/>'+(styles?'<Relationship Id="rId2" Type="'+rel+'/styles" Target="styles.xml"/>':'')+'</Relationships>');
}
export function excelFile({title,widths,rows,money=[],landscape=false}:Workbook){
 if(!widths.length||!rows.length||rows.length>1048576||widths.length>16384||rows.some(row=>row.length!==widths.length))throw Error('Проверьте размер таблицы');
 const sheetName=escapeXml(title.replace(/[\\/:*?[\]']/g,' ').trim().slice(0,31)||'Лист');
 const range='A1:'+col(widths.length)+rows.length;
 const columns=widths.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join('');
 const data=rows.map((row,r)=>{
  const cells=row.map((value,c)=>{
   const address=col(c+1)+(r+1);
   if(typeof value==='number'){
    if(!Number.isFinite(value))throw Error('Некорректное число');
    return '<c r="'+address+'" s="'+(!r?1:money.includes(c)?2:3)+'"><v>'+value+'</v></c>';
   }
   if(!value)return '';
   if(value.length>32767)throw Error('Слишком длинное содержимое ячейки');
   // User text is always an inline string, never a formula or an inferred number.
   const text=escapeXml(value.replace(/_x([a-fA-F0-9]{4})_/g,'_x005F_x$1_'));
   return '<c r="'+address+'" s="'+(r?0:1)+'" t="inlineStr"><is><t xml:space="preserve">'+text+'</t></is></c>';
  }).join('');
  return '<row r="'+(r+1)+'"'+(r?'':' ht="32" customHeight="1"')+'>'+cells+'</row>';
 }).join('');
 const sheet='<worksheet xmlns="'+main+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="'+range+'"/><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>'+columns+'</cols><sheetData>'+data+'</sheetData><autoFilter ref="'+range+'"/><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="'+(landscape?'landscape':'portrait')+'" fitToWidth="1" fitToHeight="0"/><headerFooter><oddHeader>&amp;C&amp;A</oddHeader><oddFooter>&amp;R&amp;P / &amp;N</oddFooter></headerFooter></worksheet>';
 const styles='<styleSheet xmlns="'+main+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="[&gt;0]0.##;[&lt;0]-0.##;0"/></numFmts>'+
 '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'+
 '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF20394A"/><bgColor indexed="64"/></patternFill></fill></fills>'+
 '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
 '<cellXfs count="4">'+[0,0,4,164].map((num,i)=>'<xf numFmtId="'+num+'" fontId="'+(i===1?1:0)+'" fillId="'+(i===1?2:0)+'" borderId="0" xfId="0" applyAlignment="1" applyNumberFormat="1"><alignment vertical="center" '+(i===1?'horizontal="center" ':'')+(i<2?'wrapText="1"':'')+'/></xf>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 const zip=zipSync({
  '[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+mime+'.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="'+mime+'.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+mime+'.worksheet+xml"/></Types>'),
  '_rels/.rels':relationships('officeDocument','xl/workbook.xml'),
  'xl/workbook.xml':strToU8('<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="'+sheetName+'" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">&apos;'+sheetName+'&apos;!$1:$1</definedName></definedNames></workbook>'),
  'xl/_rels/workbook.xml.rels':relationships('worksheet','worksheets/sheet1.xml',true),
  'xl/styles.xml':strToU8(styles),'xl/worksheets/sheet1.xml':strToU8(sheet)
 },{level:3});
 return new Blob([new Uint8Array(zip).buffer],{type:mime+'.sheet'});
}
