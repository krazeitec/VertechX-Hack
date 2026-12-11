// Destructive only to the single demo exam lifecycle. Use a freshly seeded disposable DB.
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
const base='http://localhost:4000/api',pw=process.env.DEMO_PASSWORD
async function req(path,token,body,expected=200){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+(token||''),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const result=await r.json();assert.equal(r.status,expected,JSON.stringify(result).slice(0,300));return result}
const login=async username=>(await req('/login',null,{username,password:pw})).token
await req('/login',null,{username:'admin',password:'incorrect'},401)
const admin=await login('admin'),setter=await login('setter1'),centre=await login('centre1'),offline=await login('centre401'),other=await login('centre2'),investigator=await login('investigator')
const credential=i=>createHmac('sha256',process.env.CENTRE_SECRET).update(String(i)).digest('hex')
await req('/preview?id=1',setter,null,403)
const q={text:'Calculate the product of seven and nine.',options:['63','64'],topic:1,difficulty:-1,answer:0}
await req('/questions',setter,q,409);await req('/questions',setter,{...q,id:1});await req('/approve',admin,{id:1})
await req('/generate',admin,{release_time:new Date(Date.now()+12000).toISOString()})
await req('/retrieve',centre,{credential:credential(1)},403)
for(let i=1;i<=3;i++){const t=await login('trustee'+i);await req('/preview?id=1',t,null,403);await req('/vote',t,{decision:'approve'});if(i===1)await req('/vote',t,{decision:'approve'},409)}
await req('/retrieve',centre,{credential:credential(1)},403)
await new Promise(r=>setTimeout(r,12500))
await req('/retrieve',other,{credential:credential(1)},403);await req('/retrieve',centre,{credential:credential(1),centre:2},400)
const paper=await req('/retrieve',centre,{credential:credential(1)});assert.equal(paper.length,90);assert.ok(paper.every(q=>!('answer' in q)))
await req('/bundle',offline,{credential:credential(401)});const {token}=await req('/retrieve',offline,{credential:credential(401)});assert.equal(token.length,146)
const report=await req('/investigate',investigator,{lines:paper.slice(0,20).map(q=>q.text)});assert.equal(report.matches.length,20)
await req('/logout',centre,{});await req('/assignment',centre,null,401);console.log('Demo API release journey passed')
