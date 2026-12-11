import { route } from '../http.ts';
import { audit } from '../../db.ts';
import { investigate } from '../../engine.ts';
import { z } from 'zod';
route('post', '/investigate', ['investigator'], async (c, r, u) => { const { lines } = z.object({ lines: z.array(z.string().trim().min(3).max(2000)).min(20).max(90) }).strict().parse(r.body); const bank = (await c.query('select * from questions')).rows; const membership = new Map<number, number[]>((await c.query('select question,array_agg(paper order by paper) ids from paper_questions group by question')).rows.map(x => [x.question, x.ids])); const result = investigate(lines, bank, membership); await c.query('insert into reports(author,result) values($1,$2)', [u.id, JSON.stringify(result)]); await audit(c, u.id, 'investigation completed'); return result; });
route('get', '/reports', ['investigator'], async (c, r, u) => (await c.query('select id,at,result from reports where author=$1 order by id desc limit 20', [u.id])).rows);
