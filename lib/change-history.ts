export const historySchema='CREATE TABLE IF NOT EXISTS work_change_history(id INTEGER PRIMARY KEY AUTOINCREMENT,at INTEGER NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,detail TEXT NOT NULL)';
export async function recentChanges(db:D1Database){
 await db.prepare(historySchema).run();
 return (await db.prepare('SELECT id,at,actor,action,target,detail FROM work_change_history ORDER BY id DESC LIMIT 30').all()).results;
}

// Use the same revision predicate as the mutation in one transaction.
export async function trackedUpdate(db:D1Database,table:'work_accounting_records'|'work_engineering_files',id:string,revision:unknown,actor:string,action:string,target:string,detail:string,write:D1PreparedStatement){
 const result=await db.batch([
  db.prepare(historySchema),
  db.prepare('INSERT INTO work_change_history(at,actor,action,target,detail) SELECT ?,?,?,?,? FROM '+table+' WHERE id=? AND revision=?').bind(Date.now(),actor,action,target,detail,id,revision),
  write,
 ]);
 return result[2];
}
