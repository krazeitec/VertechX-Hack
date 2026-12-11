import {timingSafeEqual,createHash,createHmac} from 'node:crypto'
import {C} from '../shared/config.ts'
export function assignmentMac(master:string,centre:number,id:number,hash:string,releaseTime:Date){return createHmac('sha256',master).update(JSON.stringify(['assignment-v1',centre,id,hash,releaseTime.toISOString()])).digest('hex')}
export function checkAssignment(p:{centre:number,id:number,credential:string,snapshot:string,hash:string}|undefined,credential:string){
 if(!p)return {status:403,message:'No paper assigned'}
 const digest=createHash('sha256').update(credential).digest()
 const stored=Buffer.from(p.credential,'hex')
 if(stored.length!==digest.length||!timingSafeEqual(digest,stored))return {status:403,message:'Invalid centre credential'}
 if(createHash('sha256').update(p.snapshot).digest('hex')!==p.hash)return {status:409,message:'Paper integrity failure'}
}
export function mayRelease(approvals:number,rejections:number,releaseTime:Date,now:number){
 return approvals>=C.quorum&&approvals<=C.trustees&&rejections===0&&now>=releaseTime.getTime()
}
