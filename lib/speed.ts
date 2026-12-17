import {Denied} from './model.ts';
import {indicators,type Measurement,type Indicator,type SpeedReport} from './speed-shared.ts';

import {build} from './app-build.ts';
const day=86400000;
const bucket=(now:number)=>Math.floor((now+10800000)/day);
async function setup(db:D1Database){
 await db.prepare('CREATE TABLE IF NOT EXISTS work_speed(day INTEGER,build INTEGER,metric TEXT,n INTEGER,errors INTEGER,slow INTEGER,total INTEGER,PRIMARY KEY(day,build,metric))').run();
}
function valid(value:unknown):value is Measurement{
 if(!value||typeof value!=='object')return false;
 const v=value as Measurement;
 return Object.keys(v).length===3&&typeof v.key==='string'&&Object.hasOwn(indicators,v.key)&&Number.isInteger(v.ms)&&v.ms>=0&&v.ms<=180000&&typeof v.ok==='boolean';
}
export async function measure(db:D1Database,body:Record<string,unknown>,now=Date.now(),release=build){
 const samples=body.samples;
 if(Object.keys(body).length!==1||!Array.isArray(samples)||!samples.length||samples.length>24||!samples.every(valid))throw new Denied(400);
 const sums=new Map<Indicator,{n:number;errors:number;slow:number;total:number}>();
 for(const {key,ms,ok} of samples){
  const item=sums.get(key)??{n:0,errors:0,slow:0,total:0};
  item.n++;
  if(!ok)item.errors++;
  else{item.total+=ms;if(ms>indicators[key][1])item.slow++}
  sums.set(key,item);
 }
 await setup(db);
 const today=bucket(now);
 await db.batch([...Array.from(sums,([key,x])=>db.prepare(`INSERT INTO work_speed VALUES(?,?,?,?,?,?,?)
 ON CONFLICT(day,build,metric) DO UPDATE SET n=n+excluded.n,errors=errors+excluded.errors,slow=slow+excluded.slow,total=total+excluded.total`).bind(today,release,key,x.n,x.errors,x.slow,x.total)),
 db.prepare('DELETE FROM work_speed WHERE day<?').bind(today-29)]);
}
export async function speedReport(db:D1Database,now=Date.now(),release=build):Promise<SpeedReport>{
 await setup(db);
 const {results}=await db.prepare(`SELECT build,metric,sum(n) AS n,sum(errors) AS errors,sum(slow) AS slow,sum(total) AS total
 FROM work_speed WHERE day>=? AND build<=? GROUP BY build,metric ORDER BY build DESC`).bind(bucket(now)-29,release).all<{build:number;metric:Indicator;n:number;errors:number;slow:number;total:number}>();
 const previous=results.find(r=>r.build<release)?.build??null;
 const avg=(r:typeof results[number])=>r.n>r.errors?r.total/(r.n-r.errors):null;
 const rows=results.filter(r=>r.build===release).map(r=>{
  const before=results.find(b=>b.build===previous&&b.metric===r.metric);
  const average=avg(r),old=before?avg(before):null;
  const change=before&&old&&average!==null&&before.n-before.errors>=10&&r.n-r.errors>=10?(average-old)*100/old:null;
  return {key:r.metric,count:r.n,errors:r.errors,slow:r.slow,average,previous:old,change};
 });
 return {build:release,previous,rows};
}
