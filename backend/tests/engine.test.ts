import test from 'node:test'
import assert from 'node:assert/strict'
import {generate,investigate,digest} from '../engine.ts'
import {pack,issue,unlock} from '../offline.ts'
import {generateKeyPairSync} from 'node:crypto'
import {fixture} from '../../database/seed-data.ts'
import {C} from '../../shared/config.ts'
const bank=Array.from({length:C.questions},(_,i)=>fixture(i))
test('fixed seed bank and all 500 assignments satisfy independent distribution and Rasch checks',()=>{
assert.equal(new Set(bank.map(x=>x.text)).size,3000)
for(let s=1;s<=40;s++)assert.equal(bank.filter(q=>q.setter===s).length,75)
const a=generate(bank,'test'),b=generate(bank,'test');assert.equal(a.papers.length,500);assert.deepEqual(a.papers,b.papers);const keys=new Set<string>()
for(const p of a.papers){assert.equal(new Set(p.map(x=>x.id)).size,90);keys.add(p.map(x=>x.id).sort().join(','));for(let t=1;t<=10;t++)assert.equal(p.filter(x=>x.topic===t).length,9);for(let s=1;s<=40;s++)assert.ok(p.filter(x=>x.setter===s).length<=6)}
assert.equal(keys.size,500);assert.ok(a.spread[0]<=.15);for(const ability of [-1,0,1]){const scores=a.papers.map(p=>p.reduce((a,q)=>a+1/(1+Math.exp(q.difficulty-ability)),0));assert.ok(Math.max(...scores)-Math.min(...scores)<=.5)}
assert.throws(()=>generate(bank.slice(1),'test'))})
test('signed offline token fits 200 bytes and enforces binding, expiry and ciphertext integrity',()=>{const k=generateKeyPairSync('ed25519'),priv=k.privateKey.export({type:'pkcs8',format:'der'}).toString('base64'),pub=k.publicKey.export({type:'spki',format:'der'}).toString('base64'),plain='[{"id":1}]',p={id:401,centre:401,hash:digest(plain)},b=pack(p,plain,'master'),t=issue(p,100,'master',priv);assert.equal(Buffer.byteLength(t),146);assert.deepEqual(unlock(b,t,401,100,pub),JSON.parse(plain));for(const time of [99,3700])assert.throws(()=>unlock(b,t,401,time,pub));assert.throws(()=>unlock(b,t,402,100,pub));assert.throws(()=>unlock({...b,data:'AAAA'},t,401,100,pub));assert.throws(()=>unlock(b,t.slice(2),401,100,pub))})
test('investigation retains evidence, edited words, mixed sources and uncertainty',()=>{const subset=bank.slice(0,20),ids=new Map(subset.map((q,i)=>[q.id,[i<10?1:2]]));const lines=subset.map(q=>q.text);lines[3]=lines[3].replace('bag','container');lines[19]='What colour is the distant moon?';const r=investigate(lines,subset,ids);assert.equal(r.sources.length,2);assert.equal(r.matches[0].level,'confirmed text match');assert.equal(r.matches[3].level,'probable');assert.equal(r.matches[19].level,'inconclusive');assert.ok(r.uncertainty)})
