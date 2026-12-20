export const fixtures=Object.freeze({sales:{id:'SO-001',customer:'Учебный клиент',currency:'RUB',netMinor:100000},accounting:{id:'INV-001',organization:'Учебная организация',currency:'RUB',netMinor:100000,vatMinor:22000},stock:{id:'ST-001',warehouse:'Учебный склад',item:'PROFILE-001',onHand:6,reserved:4}});
export function prepare(direction,input){
 if(!Object.hasOwn(fixtures,direction)||!input||Array.isArray(input)||typeof input!=='object')throw new Error('Неизвестный поток или неверный документ');
 const shape=fixtures[direction];
 if(Object.keys(input).length!==Object.keys(shape).length||Object.keys(shape).some(k=>!Object.hasOwn(input,k)))throw new Error('Поля документа не соответствуют учебной схеме');
 if(typeof input.id!=='string'||!/^[A-Z0-9][A-Z0-9-]{0,31}$/.test(input.id))throw new Error('Нужен стабильный ID: до 32 латинских букв, цифр и дефисов');
 for(const [k,v] of Object.entries(shape)){
  if(typeof v==='number'&&(!Number.isSafeInteger(input[k])||input[k]<0))throw new Error(k+': ожидается целое неотрицательное число');
  if(typeof v==='string'&&(typeof input[k]!=='string'||!input[k].trim()||input[k].length>120))throw new Error(k+': ожидается непустая строка до 120 символов');
 }
 if(direction!=='stock'&&input.currency!=='RUB')throw new Error('Учебный поток поддерживает только RUB');
 if(direction==='accounting'&&!Number.isSafeInteger(input.netMinor+input.vatMinor))throw new Error('Сумма слишком велика');
 if(direction==='stock'&&input.reserved>input.onHand)throw new Error('Резерв не может превышать остаток');
 const document=Object.fromEntries(Object.keys(shape).map(k=>[k,input[k]]));
 if(direction==='stock')document.available=input.onHand-input.reserved;
 if(direction==='accounting')document.grossMinor=input.netMinor+input.vatMinor;
 return {schema:'p1-onec-demo/v1',mode:'test',direction,externalId:'p1:demo:'+direction+':'+input.id,document};
}
export function simulate(packet,journal){
 const fingerprint=JSON.stringify(packet);
 if(!journal.has(packet.externalId)){journal.set(packet.externalId,fingerprint);return 'accepted';}
 if(journal.get(packet.externalId)!==fingerprint)throw new Error('Конфликт: этот ID уже принят с другими данными');
 return 'replay';
}
