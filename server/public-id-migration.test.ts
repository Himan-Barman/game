import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

describe('eight-digit player IDs',()=>{
  it('backfills existing accounts and assigns a unique ID to each new account',async()=>{
    const db=new PGlite();
    try {
      await db.exec("CREATE TABLE users (id integer PRIMARY KEY, username text NOT NULL UNIQUE); INSERT INTO users VALUES (1,'existing_one'),(2,'existing_two');");
      await db.exec(await readFile(join(process.cwd(),'server/migrations/004_public_player_ids.sql'),'utf8'));
      await db.query("INSERT INTO users(id,username) VALUES (3,'new_player')");
      const {rows}=await db.query<{public_id:number}>('SELECT public_id FROM users ORDER BY id');
      expect(rows.map(row=>row.public_id)).toEqual([10000000,10000001,10000002]);
      await expect(db.query("UPDATE users SET public_id=10000000 WHERE id=3")).rejects.toThrow();
      await expect(db.query("UPDATE users SET public_id=9999999 WHERE id=3")).rejects.toThrow();
    } finally {await db.close();}
  });
});
