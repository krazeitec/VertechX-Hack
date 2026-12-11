import {readFileSync} from 'node:fs'
import {createHmac} from 'node:crypto'
import {pool,hash,secret,transaction} from '../backend/db.ts'
import {digest,norm} from '../backend/engine.ts'
import {fixture,topics} from './seed-data.ts'
import {C} from '../shared/config.ts'
if(process.env.NODE_ENV==='production')throw Error('Synthetic seed is development-only')
try{await transaction(async c=>{await c.query('select pg_advisory_xact_lock(8111)');if((await c.query("select to_regclass('zeroleak.users') t")).rows[0].t)throw Error('Existing schema found. Setup requires an empty ZeroLeak schema.');await c.query(readFileSync('database/migrations/001.sql','utf8'));const password=hash(process.env.DEMO_PASSWORD!);const add=async(name:string,role:string)=>(await c.query('insert into users(name,role,password) values($1,$2,$3) returning id',[name,role,password])).rows[0].id
for(let i=1;i<=C.setters;i++)await add('setter'+i,'setter');await add('admin','admin');await add('investigator','investigator');for(let i=1;i<=C.trustees;i++)await add('trustee'+i,'trustee')
for(let i=1;i<=C.centres;i++){const uid=await add('centre'+i,'centre');const cred=createHmac('sha256',secret('CENTRE_SECRET')).update(String(i)).digest('hex');await c.query('insert into centres values($1,$2,$3,$4)',[i,uid,i<=C.online?'online':'offline',digest(cred)])}
for(const [i,name] of topics.entries())await c.query('insert into topics values($1,$2)',[i+1,name])
const bank=Array.from({length:C.questions},(_,i)=>{const q=fixture(i);return {...q,normalized:norm(q.text),hash:digest(JSON.stringify([q.text,q.topic,q.setter,q.difficulty,q.options,q.answer]))}})
await c.query("insert into questions(text,topic,setter,difficulty,options,answer,hash,normalized,status) select text,topic,setter,difficulty,options,answer,hash,normalized,'approved' from jsonb_to_recordset($1::jsonb) as q(id int,text text,topic int,setter int,difficulty real,options jsonb,answer int,hash text,normalized text) order by id",[JSON.stringify(bank)])});console.log('Database seeded')}finally{await pool.end()}
