import {createHash,createHmac} from 'node:crypto'
import {C} from '../shared/config.ts'
export const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
export const norm=(s:string)=>s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export type Item={id:number,topic:number,setter:number,difficulty:number,text:string,options:string[]}
export function generate(bank:Item[],seed:string){
 if(bank.length!==C.questions||new Set(bank.map(q=>q.id)).size!==bank.length)throw Error('Generation requires 3,000 distinct approved questions')
 const groups=Array.from({length:C.topics},(_,i)=>bank.filter(q=>q.topic===i+1).sort((a,b)=>a.difficulty-b.difficulty||a.id-b.id))
 if(groups.some(g=>g.length<C.perTopic))throw Error('Insufficient approved questions in a topic')
 const signatures=new Set<string>(),papers:Item[][]=[],metrics:number[][]=[]
 let counter=0,bytes=Buffer.alloc(0)
 function random(){if(bytes.length<4)bytes=createHmac('sha256',seed).update(String(counter++)).digest();const n=bytes.readUInt32BE();bytes=bytes.subarray(4);return n/2**32}
 for(let attempt=0;attempt<C.centres*12&&papers.length<C.centres;attempt++){
 const counts=new Map<number,number>(),paper:Item[]=[]
 for(const group of groups)for(let i=0;i<C.perTopic;i++){const slice=group.slice(Math.floor(group.length*i/C.perTopic),Math.floor(group.length*(i+1)/C.perTopic)).filter(q=>(counts.get(q.setter)||0)<C.cap);if(!slice.length)continue;const q=slice[Math.floor(random()*slice.length)];paper.push(q);counts.set(q.setter,(counts.get(q.setter)||0)+1)}
 if(paper.length!==C.length)continue
 const m=[paper.reduce((a,q)=>a+q.difficulty,0)/C.length,...C.abilities.map(a=>paper.reduce((s,q)=>s+1/(1+Math.exp(q.difficulty-a)),0))]
 if(metrics.some(row=>row.some((v,j)=>Math.abs(v-m[j])>(j?C.scoreSpread:C.meanSpread))))continue
 const key=paper.map(q=>q.id).sort((a,b)=>a-b).join(',');if(signatures.has(key))continue;signatures.add(key);papers.push(paper);metrics.push(m)
 }
 if(papers.length!==C.centres)throw Error('No feasible batch found within generation search budget. Review topic, setter and difficulty coverage.')
 return {papers,spread:metrics[0].map((_,i)=>Math.max(...metrics.map(m=>m[i]))-Math.min(...metrics.map(m=>m[i])))}
}
export function investigate(lines:string[],bank:Item[],membership:Map<number,number[]>){
 const index=bank.map(q=>({q,n:norm(q.text),words:new Set(norm(q.text).split(' '))}))
 const matches=lines.map(line=>{const n=norm(line),words=new Set(n.split(' '));const ranked=index.map(({q,n:source,words:b})=>{let hit=0;for(const w of words)if(b.has(w))hit++;return {q,score:n===source?1:2*hit/(words.size+b.size),exact:n===source}}).sort((a,b)=>b.score-a.score);const top=ranked[0];if(!top||top.score<.74)return {line,level:'inconclusive',papers:[] as number[],reason:'No sufficiently similar question'};const tied=ranked.filter(x=>top.score-x.score<.02);return {line,level:top.exact?'confirmed text match':tied.length===1?'probable':'inconclusive',score:top.score,question:top.q.text,id:top.q.id,setter:top.q.setter,papers:membership.get(top.q.id)||[],alternatives:tied.slice(1,6).map(x=>x.q.id),reason:line===top.q.text?'Exact text':top.exact?'Normalized equality':'Token overlap'}})
 let remaining=matches.filter(m=>m.level!=='inconclusive');const sources=[]
 for(let i=0;i<3&&remaining.length;i++){const votes=new Map<number,number>();for(const m of remaining)for(const p of m.papers)votes.set(p,(votes.get(p)||0)+1);const best=[...votes].sort((a,b)=>b[1]-a[1])[0];if(!best||best[1]<2)break;sources.push({paper:best[0],additionalMatches:best[1]});remaining=remaining.filter(m=>!m.papers.includes(best[0]))}
 return {sources,matches,uncertainty:'Coverage is a heuristic. Shared questions, setter memory and incidental overlap can yield alternative sources. Similarity is uncalibrated. Authorship alone cannot establish disclosure.'}
}
