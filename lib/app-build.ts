declare const __P1_BUILD__:number;
export const build=typeof __P1_BUILD__==='number'?__P1_BUILD__:1;
export function updateAvailable(value:unknown,current=build){
 return typeof value==='number'&&Number.isSafeInteger(value)&&value>0&&value!==current;
}
