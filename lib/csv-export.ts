export function csvText(rows:(string|number)[][]) {
 const csv=rows.map(row=>row.map(value=>{
  const text=String(value);
  // Keep phone numbers as text and neutralize spreadsheet formulas.
  const cell=typeof value==='string'&&/^[\s\u0000-\u001f]*[=+@-]/.test(text)?"'"+text:text;
  return '"'+cell.replaceAll('"','""')+'"';
 }).join(';')).join('\r\n');
 return '\uFEFF'+csv;
}
export function csvBlob(rows:(string|number)[][]) {
 return new Blob([csvText(rows)],{type:'text/csv;charset=utf-8'});
}
export function downloadCsv(name:string, rows:(string|number)[][]) {
 const url=URL.createObjectURL(csvBlob(rows));
 const link=document.createElement('a');
 link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
