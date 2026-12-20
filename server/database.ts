import { Pool, type PoolClient } from 'pg';
import { readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

export interface Sql {
  query<T extends Record<string, any> = Record<string, any>>(sql: string, values?: any[]): Promise<{ rows: T[]; rowCount?: number | null }>;
}
export interface Database extends Sql {
  transaction<T>(work: (sql: Sql) => Promise<T>): Promise<T>;
}

export function postgres(url: string) {
  const pool = new Pool({ connectionString: url, max: 8, connectionTimeoutMillis: 5000 });
  const database: Database = {
    query: (sql, values) => pool.query(sql, values),
    async transaction(work) {
      const client: PoolClient = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    },
  };
  return { database, close: () => pool.end() };
}

/** Embedded PostgreSQL for local development and tests; never selected in production. */
export async function openDatabase() {
  if(process.env.DATABASE_URL) return postgres(process.env.DATABASE_URL);
  if(process.env.DEV_DATABASE_DIR && process.env.NODE_ENV!=='production') {
    await mkdir(process.env.DEV_DATABASE_DIR,{recursive:true});
    const {PGlite}=await import('@electric-sql/pglite');
    const pg=new PGlite(process.env.DEV_DATABASE_DIR);
    const execute=async (target:Pick<typeof pg,'query'|'exec'>,sql:string,values?:any[])=>{
      if(!values && (sql.includes('CREATE TABLE users') || sql.includes('CREATE TABLE signup_challenges') || sql.includes('CREATE SEQUENCE broplay_public_id_seq') || sql.includes('CREATE TABLE direct_messages') || sql.includes('ALTER TABLE chat_messages'))) {await target.exec(sql);return {rows:[]};}
      return target.query(sql,values);
    };
    const database:Database={
      query: ((sql,values)=>execute(pg,sql,values)) as Sql['query'],
      transaction:work=>pg.transaction(tx=>work({query:((sql,values)=>execute(tx,sql,values)) as Sql['query']})),
    };
    return {database,close:()=>pg.close()};
  }
  return null;
}

export async function migrate(db: Database) {
  await db.transaction(async sql => {
    await sql.query('CREATE TABLE IF NOT EXISTS migrations (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    await sql.query('LOCK TABLE migrations IN EXCLUSIVE MODE');
    const migrations=['001_platform.sql','002_email_otp.sql','003_signup_challenges.sql','004_public_player_ids.sql','005_private_room_codes.sql','006_direct_messages.sql','007_targeted_room_chat.sql'];
    for (const [index,filename] of migrations.entries()) {
      const version=index+1;
      const applied = await sql.query('SELECT version FROM migrations WHERE version=$1',[version]);
      if (!applied.rows.length) {
        await sql.query(await readFile(join(process.cwd(),'server/migrations',filename),'utf8'));
        await sql.query('INSERT INTO migrations(version) VALUES ($1)',[version]);
      }
    }
  });
}
