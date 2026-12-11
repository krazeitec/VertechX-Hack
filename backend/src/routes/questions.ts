import { route, positive, admin, fail } from '../http.ts';
import { audit, hash } from '../../db.ts';
import { digest, norm } from '../../engine.ts';
import { C } from '../../../shared/config.ts';
import { z } from 'zod';
route('get', '/questions', ['setter', 'admin'], async (c, r, u) => { const f = z.object({ page: z.coerce.number().int().min(1).max(1000).default(1), q: z.string().max(200).default(''), topic: z.coerce.number().int().optional(), setter: z.coerce.number().int().optional(), difficulty: z.coerce.number().optional() }).strict().parse(r.query); return (await c.query('select id,text,topic,difficulty,setter,status from questions where ($1::int is null or setter=$1) and text ilike $2 and ($3::int is null or topic=$3) and ($4::real is null or difficulty=$4) order by id desc limit 100 offset $5', [u.role === 'setter' ? u.id : f.setter, '%' + f.q + '%', f.topic, f.difficulty, (f.page - 1) * 100])).rows; });
const question = z.object({ id: positive.optional(), text: z.string().trim().min(8).max(2000), topic: positive, difficulty: z.number().min(-3).max(3), options: z.array(z.string().trim().min(1).max(500)).min(2).max(8), answer: z.number().int().nonnegative() }).strict();
route('post', '/questions', ['setter'], async (c, r, u) => {
    const f = question.parse(r.body);
    if (f.answer >= f.options.length || new Set(f.options).size !== f.options.length)
        fail(400, 'Check options and answer index');
    await c.query('select pg_advisory_xact_lock($1)', [u.id]);
    const values = [f.text, f.topic, u.id, f.difficulty, JSON.stringify(f.options), f.answer, digest(JSON.stringify([f.text, f.topic, u.id, f.difficulty, f.options, f.answer])), norm(f.text)];
    if (f.id) {
        const old = (await c.query('select * from questions where id=$1 and setter=$2 for update', [f.id, u.id])).rows[0];
        if (!old)
            fail(404, 'Question unavailable');
        if ((await c.query('select 1 from paper_questions where question=$1 limit 1', [f.id])).rowCount)
            fail(409, 'Assigned question is frozen');
        await c.query('insert into versions(question,body) values($1,$2)', [f.id, JSON.stringify(old)]);
        await c.query("update questions set text=$1,topic=$2,setter=$3,difficulty=$4,options=$5,answer=$6,hash=$7,normalized=$8,status='pending',modified=now() where id=$9", [...values, f.id]);
    }
    else {
        if (Number((await c.query('select count(*) from questions where setter=$1', [u.id])).rows[0].count) >= C.perSetter)
            fail(409, 'Setter quota reached. Edit an existing question.');
        await c.query("insert into questions(text,topic,setter,difficulty,options,answer,hash,normalized,status) values($1,$2,$3,$4,$5,$6,$7,$8,'pending')", values);
    }
    await audit(c, u.id, 'question submitted', values[6] as string);
    return { status: 'pending' };
});
route('post', '/approve', admin, async (c, r, u) => { const { id } = z.object({ id: positive }).strict().parse(r.body); if (!(await c.query("update questions set status='approved',modified=now() where id=$1 and status='pending'", [id])).rowCount)
    fail(409, 'No pending submission'); await audit(c, u.id, 'question approved', String(id)); return { status: 'approved' }; });
