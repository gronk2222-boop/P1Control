import type {DatabaseSync,SQLInputValue} from 'node:sqlite';

export type TestDB=D1Database & {sqlite:DatabaseSync};

// Only the D1 operations exercised by the HTTP tests are implemented by SQLite.
export function testDatabase(sqlite:DatabaseSync,afterRead?:(sql:string)=>Promise<void>):TestDB {
 let queue:Promise<unknown>=Promise.resolve();
 function prepare(sql:string){
  let values:SQLInputValue[]=[];
  const statement={
   bind(...args:SQLInputValue[]){values=args;return statement},
   async first(){const row=sqlite.prepare(sql).get(...values)??null;if(afterRead)await afterRead(sql);return row},
   async all(){return {results:sqlite.prepare(sql).all(...values)}},
   async run(){
    if(/^SELECT\b/i.test(sql))return statement.all();
    const result=sqlite.prepare(sql).run(...values);
    return {meta:{changes:Number(result.changes)},success:true};
   }
  };
  return statement;
 }
 function batch(statements:ReturnType<typeof prepare>[]){
  const next=queue.then(async()=>{
   sqlite.exec('BEGIN');
   try{
    const results=[];
    for(const statement of statements)results.push(await statement.run());
    sqlite.exec('COMMIT');
    return results;
   }catch(error){sqlite.exec('ROLLBACK');throw error}
  });
  queue=next.catch(()=>undefined);
  return next;
 }
 return {sqlite,prepare,batch} as unknown as TestDB;
}
