import { route, fail } from '../http.ts';
import { audit } from '../../db.ts';
import { z } from 'zod';
route('get', '/release', ['admin', 'trustee'], async (c) => (await c.query("select e.id,e.release_time,count(v.trustee) filter(where decision='approve') approvals,count(v.trustee) filter(where decision='reject') rejections from examinations e left join votes v on v.exam=e.id group by e.id")).rows);
route('post', '/vote', ['trustee'], async (c, r, u) => { const { decision } = z.object({ decision: z.enum(['approve', 'reject']) }).strict().parse(r.body); await c.query('insert into votes(exam,trustee,decision) values(1,$1,$2)', [u.id, decision]); await audit(c, u.id, 'trustee ' + decision, 'exam 1'); return { decision }; });
