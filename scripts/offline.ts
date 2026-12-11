import {readFileSync} from 'node:fs'
import {unlock} from '../backend/offline.ts'
const [path,token,centre]=process.argv.slice(2)
console.log(JSON.stringify(unlock(JSON.parse(readFileSync(path,'utf8')),token,Number(centre),Math.floor(Date.now()/1000),process.env.VERIFY_KEY!),null,2))
