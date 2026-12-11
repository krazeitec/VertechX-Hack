import pg from 'pg'
import {randomBytes,scryptSync,timingSafeEqual,createHmac} from 'node:crypto'
export function secret(k:string){const v=process.env[k];if(!v||v.length<32)throw Error('Configure '+k);return v}
const connectionString=process.env.DATABASE_URL?.trim()
if(!connectionString)throw Error('Set DATABASE_URL in .env to your Supabase or native PostgreSQL connection string.')
export const pool=new pg.Pool({connectionString,connectionTimeoutMillis:6000})
export function hash(s:string){const salt=randomBytes(16).toString('hex');return salt+'.'+scryptSync(s,salt,32).toString('hex')}
export function check(s:string,h:string){const [salt,key]=h.split('.');return timingSafeEqual(scryptSync(s,salt,32),Buffer.from(key,'hex'))}
export async function transaction<T>(f:(c:pg.PoolClient)=>Promise<T>){const c=await pool.connect();try{await c.query('begin');await c.query('set local search_path to zeroleak');const v=await f(c);await c.query('commit');return v}catch(e){await c.query('rollback');throw e}finally{c.release()}}
export async function audit(c:pg.PoolClient,actor:number,event:string,detail=''){await c.query('select pg_advisory_xact_lock(9100)');const previous=(await c.query('select hash from audit order by id desc limit 1')).rows[0]?.hash||'origin';const hash=createHmac('sha256',secret('AUDIT_KEY')).update(JSON.stringify([previous,actor,event,detail])).digest('hex');await c.query('insert into audit(actor,event,detail,previous,hash) values($1,$2,$3,$4,$5)',[actor,event,detail,previous,hash])}
