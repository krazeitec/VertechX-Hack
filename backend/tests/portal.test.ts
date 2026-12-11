import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {webcrypto,generateKeyPairSync} from 'node:crypto'
import {pack,issue} from '../offline.ts'
import {digest} from '../engine.ts'
test('downloaded portal consumes server bundle and token using Web Crypto without network access',async()=>{
 const keys=generateKeyPairSync('ed25519'),publicKey=keys.publicKey.export({type:'spki',format:'der'}).toString('base64'),priv=keys.privateKey.export({type:'pkcs8',format:'der'}).toString('base64')
 const plain=JSON.stringify([{id:5,text:'Compute seven plus eight',options:['15','16']}]),p={centre:401,id:401,hash:digest(plain)},bundle=pack(p,plain,'master'),token=issue(p,Math.floor(Date.now()/1000),'master',priv)
 class Element{ textContent='';value='';children:Element[]=[];onclick?:()=>Promise<void>;append(e:Element){this.children.push(e)} replaceChildren(){this.children=[]}}
 const els=Object.fromEntries(['package','centre','open','message','token','paper'].map(id=>['#'+id,new Element()]));els['#package'].textContent=JSON.stringify({bundle,publicKey});els['#token'].value=token
 const document={querySelector:(id:string)=>els[id],createElement:()=>new Element()}
 const template=readFileSync('frontend/offline-template.html','utf8');const script=template.match(/<script>([\s\S]*?)<\/script>/)![1]
 runInNewContext(script,{document,crypto:webcrypto,atob,Uint8Array,DataView,TextDecoder})
 await els['#open'].onclick!();assert.equal(els['#paper'].children[0]?.textContent,'Compute seven plus eight');assert.match(els['#message'].textContent,/verified/)
 els['#token'].value='bad';await els['#open'].onclick!();assert.equal(els['#paper'].children.length,0);assert.match(els['#message'].textContent,/Unable/)
})
