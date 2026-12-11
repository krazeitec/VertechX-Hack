import { route, admin, fail } from '../http.ts';
import { audit, secret, hash } from '../../db.ts';
import { digest, generate } from '../../engine.ts';
import { assignmentMac } from '../../gate.ts';
import { randomBytes, createHmac } from 'node:crypto';
import { z } from 'zod';
route('post', '/generate', admin, async (c, r, u) => {
    const f = z.object({ release_time: z.string().datetime() }).strict().parse(r.body);
    await c.query('select pg_advisory_xact_lock(8000)');
    if ((await c.query('select 1 from examinations')).rowCount)
        fail(409, 'This exam already has assigned papers');
    await c.query('lock table questions in share mode');
    const bank = (await c.query("select * from questions where status='approved' order by id")).rows;
    if (bank.some(q => q.hash !== digest(JSON.stringify([q.text, q.topic, q.setter, q.difficulty, q.options, q.answer]))))
        fail(409, 'Question integrity failure');
    const ref = randomBytes(16).toString('hex');
    let batch;
    try {
        batch = generate(bank, createHmac('sha256', secret('GEN_KEY')).update(ref).digest('hex'));
    }
    catch (e) {
        fail(422, (e as Error).message);
    }
    const { papers, spread } = batch;
    await c.query('insert into examinations values(1,$1,$2,$3)', [f.release_time, JSON.stringify(spread), ref]);
    for (const [i, items] of papers.entries()) {
        const id = i + 1, snapshot = JSON.stringify(items.map(({ id, text, options }) => ({ id, text, options })));
        await c.query('insert into papers values($1,1,$1,$2,$3,$4)', [id, digest(snapshot), assignmentMac(secret('AUDIT_KEY'), id, id, digest(snapshot), new Date(f.release_time)), snapshot]);
        await c.query('insert into paper_questions select $1, q, ord from unnest($2::int[]) with ordinality t(q,ord)', [id, items.map(q => q.id)]);
    }
    await audit(c, u.id, 'papers assigned', ref);
    return { papers: papers.length, spread };
});
route('get', '/generation', admin, async (c) => (await c.query('select id,release_time,spread from examinations')).rows);
route('get', '/preview', admin, async (c, r, u) => { const id = z.coerce.number().int().positive().parse(r.query.id); const p = (await c.query('select snapshot from papers where id=$1', [id])).rows[0]; if (!p)
    fail(404, 'Paper unavailable'); await audit(c, u.id, 'paper preview', String(id)); return JSON.parse(p.snapshot); });
