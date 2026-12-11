import {writeFileSync} from 'node:fs'
import {randomBytes,generateKeyPairSync} from 'node:crypto'
const r=()=>randomBytes(32).toString('hex')
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
writeFileSync('.env',['DATABASE_URL=','JWT_KEY='+r(),'AUDIT_KEY='+r(),'GEN_KEY='+r(),'DEMO_PASSWORD='+r().slice(0,20),'CENTRE_SECRET='+r(),'SIGN_KEY='+privateKey.export({format:'der',type:'pkcs8'}).toString('base64'),'VERIFY_KEY='+publicKey.export({format:'der',type:'spki'}).toString('base64')].join('\n'),{flag:'wx',mode:0o600})
