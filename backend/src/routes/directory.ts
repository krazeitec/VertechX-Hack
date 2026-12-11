import { route, admin, positive, fail } from '../http.ts';
import { audit, hash } from '../../db.ts';
import { hasSupabaseAuth, supabaseAdmin, toAuthEmail } from '../supabase.ts';
import { z } from 'zod';
route('get', '/directory', admin, async (c) => (await c.query('select u.id,u.name,u.role,c.id centre,c.mode from users u left join centres c on c.user_id=u.id order by u.id')).rows);
route('post', '/directory', admin, async (c, r, u) => {
    const f = z.object({ id: positive.optional(), name: z.string().trim().min(2).max(80), password: z.string().min(12).max(128), role: z.enum(['investigator', 'admin']).optional() }).strict().parse(r.body);
    const email = toAuthEmail(f.name);
    if (f.id) {
        const res = await c.query('update users set name=$1,email=$2,password=$3,session=session+1 where id=$4 returning auth_id', [f.name, email, hash(f.password), f.id]);
        if (!res.rowCount) fail(404, 'Account unavailable');
        if (hasSupabaseAuth && supabaseAdmin && res.rows[0]?.auth_id) {
            await supabaseAdmin.auth.admin.updateUserById(res.rows[0].auth_id, { email, password: f.password });
        }
    }
    else {
        const role = f.role || 'investigator';
        let authId: string | null = null;
        if (hasSupabaseAuth && supabaseAdmin) {
            const { data, error } = await supabaseAdmin.auth.admin.createUser({ email, password: f.password, email_confirm: true, user_metadata: { name: f.name, role } });
            if (error) fail(409, error.message);
            authId = data.user.id;
        }
        await c.query('insert into users(auth_id,name,email,password,role) values($1,$2,$3,$4,$5)', [authId, f.name, email, hash(f.password), role]);
    }
    await audit(c, u.id, 'account provisioned or updated', f.name);
    return { name: f.name };
});
route('get', '/topics', ['admin', 'setter'], async (c) => (await c.query('select * from topics order by id')).rows);
route('post', '/topics', admin, async (c, r, u) => { const f = z.object({ id: positive, name: z.string().trim().min(2).max(80) }).strict().parse(r.body); if (!(await c.query('update topics set name=$2 where id=$1', [f.id, f.name])).rowCount)
    fail(404, 'Unknown topic'); await audit(c, u.id, 'topic renamed', String(f.id)); return f; });
