export function addressWords(value:string){
 return value.toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]+/g,' ').trim().replace(/(?:^| )(?:ул|улица|д|дом|г|город)(?= |$)/g,' ').replace(/ +/g,' ').trim();
}
export function addressedOrders<T extends {id:string;address?:string}>(orders:T[],input:string){
 const words=' '+addressWords(input)+' ';
 const ids:string[]=input.toUpperCase().match(/\bP1-[A-F0-9]{8}\b/g)||[];
 const byAddress=orders.filter(o=>{const address=addressWords(o.address||'');return !!address&&words.includes(' '+address+' ')});
 if(!ids.length)return byAddress;
 const byId=orders.filter(o=>ids.includes(o.id));
 return new Set(ids).size===1&&(!byAddress.length||byAddress.some(o=>o.id===byId[0]?.id))?byId:[];
}
