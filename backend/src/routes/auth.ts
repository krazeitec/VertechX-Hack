import { api, route, all, jwtKey, fail } from '../http.ts';
import { audit, check } from '../../db.ts';
import { hasSupabaseAuth, supabaseAuth, supabaseAdmin, toAuthEmail } from '../supabase.ts';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
api.use('/login', rateLimit({ windowMs: 60000, limit: 15 }));
route('post', '/login', [], async (c, r) => {
    const f = z.object({ username: z.string().max(80), password: z.string().min(1).max(256) }).strict().parse(r.body);
    if (hasSupabaseAuth && supabaseAuth) {
        const email = toAuthEmail(f.username);
        const { data, error } = await supabaseAuth.auth.signInWithPassword({ email, password: f.password });
        if (error || !data.session || !data.user)
            fail(401, 'Invalid credentials');
        let u = (await c.query('select * from users where auth_id=$1', [data.user.id])).rows[0];
        if (!u) {
            u = (await c.query('select * from users where name=$1 or email=$2', [f.username, email])).rows[0];
            if (u) await c.query('update users set auth_id=$1,email=$2 where id=$3', [data.user.id, email, u.id]);
        }
        if (!u) fail(401, 'Invalid credentials');
        await audit(c, u.id, 'login');
        return { token: data.session.access_token, user: { name: u.name, role: u.role } };
    }
    const u = (await c.query('select * from users where name=$1', [f.username])).rows[0];
    if (!u || !check(f.password, u.password))
        fail(401, 'Invalid credentials');
    await audit(c, u.id, 'login');
    return { token: jwt.sign({ session: u.session }, jwtKey, { subject: String(u.id), expiresIn: '1h', algorithm: 'HS256' }), user: { name: u.name, role: u.role } };
});
route('get', '/me', all, async (c, r, u) => ({ name: u.name, role: u.role }));
route('post', '/logout', all, async (c, r, u) => {
    if (hasSupabaseAuth && supabaseAdmin) {
        const token = (r.headers.authorization || '').replace(/^Bearer /, '');
        if (token) await supabaseAdmin.auth.admin.signOut(token).catch(() => {});
    }
    await c.query('update users set session=session+1 where id=$1', [u.id]);
    await audit(c, u.id, 'logout');
    return { signedOut: true };
});
