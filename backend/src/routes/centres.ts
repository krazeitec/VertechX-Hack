import { route, admin, fail, type User } from '../http.ts';
import { audit, secret } from '../../db.ts';
import { assignmentMac, checkAssignment, mayRelease } from '../../gate.ts';
import { pack, issue, unlock } from '../../offline.ts';
import { z } from 'zod';
import type pg from 'pg';

const assigned = async (c: pg.PoolClient, u: User) =>
    (await c.query(
        'select p.*,c.id centre_id,c.mode,c.credential,e.release_time from centres c left join papers p on p.centre=c.id left join examinations e on e.id=p.exam where c.user_id=$1',
        [u.id]
    )).rows[0];

route('get', '/assignment', ['centre'], async (c, _r, u) => {
    const p = await assigned(c, u);
    const votes = (await c.query("select count(*) filter(where decision='approve')::int approvals, count(*) filter(where decision='reject')::int rejections from votes where exam=1")).rows[0] || { approvals: 0, rejections: 0 };
    if (!p || !p.id) {
        return {
            status: 'Awaiting assignment',
            centre: p?.centre_id ?? null,
            mode: p?.mode ?? null,
            approvals: votes.approvals,
            rejections: votes.rejections,
            required_approvals: 3,
            total_trustees: 5,
            server_time: new Date().toISOString(),
        };
    }
    const released = mayRelease(votes.approvals, votes.rejections, new Date(p.release_time), Date.now());
    return {
        paper: p.id,
        centre: p.centre,
        mode: p.mode,
        release_time: p.release_time,
        box_opened_at: p.box_opened_at,
        sms_sent_at: p.sms_sent_at,
        token: released && p.mode === 'offline' ? p.sms_token : null,
        approvals: votes.approvals,
        rejections: votes.rejections,
        required_approvals: 3,
        total_trustees: 5,
        server_time: new Date().toISOString(),
    };
});

route('get', '/admin/offline-boxes', admin, async (c) => {
    return (await c.query(
        "select c.id centre_id, p.id paper_id, p.sms_sent_at, p.box_opened_at, case when p.box_opened_at is not null then 'OPENED' when p.sms_sent_at is not null then 'SMS_SENT' else 'LOCKED' end status from centres c left join papers p on p.centre=c.id where c.mode='offline' order by c.id"
    )).rows;
});

route('post', '/admin/send-sms', admin, async (c, r, u) => {
    const f = z.object({ centre_id: z.number().int().min(401).max(500).optional() }).strict().parse(r.body);
    const exam = (await c.query('select id, release_time from examinations where id=1')).rows[0];
    if (!exam) fail(409, 'Papers have not been generated yet');
    const votes = (await c.query("select count(*) filter(where decision='approve')::int yes,count(*) filter(where decision='reject')::int veto from votes where exam=1")).rows[0];
    if (!mayRelease(votes.yes, votes.veto, new Date(exam.release_time), Date.now()))
        fail(403, 'Release gate is closed (requires 3 trustee approvals and release time reached)');

    const rows = (await c.query(
        "select p.id, p.centre, p.hash, p.assignment_mac from papers p join centres c on c.id=p.centre where c.mode='offline' and ($1::int is null or c.id=$1) order by c.id",
        [f.centre_id ?? null]
    )).rows;
    if (!rows.length) fail(404, 'No matching offline centre paper found');

    const nowSec = Math.floor(Date.now() / 1000);
    const genKey = secret('GEN_KEY');
    const signKey = process.env.SIGN_KEY!;
    let lastToken = '';
    for (const p of rows) {
        const token = issue(p, nowSec, genKey, signKey);
        await c.query('update papers set sms_token=$1, sms_sent_at=coalesce(sms_sent_at, now()) where id=$2', [token, p.id]);
        lastToken = token;
    }
    await audit(c, u.id, 'sms unlock code sent to offline centres', f.centre_id ? `centre=${f.centre_id}` : `count=${rows.length}`);
    return {
        sent: rows.length,
        centre_id: f.centre_id ?? 'all (401-500)',
        token: lastToken,
        bytes: Buffer.byteLength(lastToken, 'utf8'),
    };
});

route('post', '/box/open', ['centre'], async (c, r, u) => {
    const f = z.object({
        credential: z.string().min(1).max(256),
        token: z.string().min(10).max(256),
    }).strict().parse(r.body);
    const p = await assigned(c, u);
    const denial = checkAssignment(p?.id ? p : undefined, f.credential);
    if (denial) fail(denial.status, denial.message);
    if (p.mode !== 'offline') fail(403, 'Offline centres only');
    try {
        const bundle = pack(p, p.snapshot, secret('GEN_KEY'));
        unlock(bundle, f.token.trim(), p.centre, Math.floor(Date.now() / 1000), process.env.VERIFY_KEY!);
    } catch {
        fail(403, 'Invalid or expired SMS unlock code');
    }
    const res = await c.query('update papers set box_opened_at=coalesce(box_opened_at, now()) where id=$1 returning box_opened_at', [p.id]);
    await audit(c, u.id, 'offline box opened', String(p.id));
    return { box_opened: true, box_opened_at: res.rows[0].box_opened_at };
});

for (const preposition of [true, false]) {
    route('post', preposition ? '/bundle' : '/retrieve', ['centre'], async (c, r, u) => {
        const { credential } = z.object({ credential: z.string().min(1).max(256) }).strict().parse(r.body);
        const p = await assigned(c, u);
        const denial = checkAssignment(p?.id ? p : undefined, credential);
        if (denial) fail(denial.status, denial.message);
        if (p.assignment_mac !== assignmentMac(secret('AUDIT_KEY'), p.centre, p.id, p.hash, new Date(p.release_time)))
            fail(409, 'Assignment authentication failed');
        if (preposition) {
            if (p.mode !== 'offline') fail(403, 'Offline centres only');
            await audit(c, u.id, 'encrypted bundle prepared', String(p.id));
            return { ...pack(p, p.snapshot, secret('GEN_KEY')), publicKey: process.env.VERIFY_KEY };
        }
        const votes = (await c.query("select count(*) filter(where decision='approve')::int yes,count(*) filter(where decision='reject')::int veto from votes where exam=$1", [p.exam])).rows[0];
        if (!mayRelease(votes.yes, votes.veto, new Date(p.release_time), Date.now()))
            fail(403, 'Release gate is closed');
        if (p.mode === 'offline') {
            await c.query('update papers set box_opened_at=coalesce(box_opened_at, now()) where id=$1', [p.id]);
            await audit(c, u.id, 'offline release token issued', String(p.id));
            return { token: issue(p, Math.floor(Date.now() / 1000), secret('GEN_KEY'), process.env.SIGN_KEY!), box_opened: true };
        }
        await audit(c, u.id, 'paper released', String(p.id));
        return JSON.parse(p.snapshot);
    });
}
