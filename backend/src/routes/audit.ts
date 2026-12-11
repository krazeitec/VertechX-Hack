import { createHmac } from 'node:crypto';
import { route, admin } from '../http.ts';
import { audit, secret } from '../../db.ts';
import { digest } from '../../engine.ts';
import { assignmentMac } from '../../gate.ts';
route('get', '/audit', admin, async (c) => (await c.query('select id,actor,event,detail,at,previous,hash from audit order by id desc limit 200')).rows);
route('post', '/audit/verify', admin, async (c, _r, u) => {
    const start = Date.now();
    const auditKey = secret('AUDIT_KEY');
    const papers = (await c.query('select p.id,p.centre,p.hash,p.assignment_mac,p.snapshot,e.release_time from papers p join examinations e on e.id=p.exam order by p.id')).rows;
    const affectedCentres: number[] = [];
    for (const p of papers) {
        const snapOk = digest(p.snapshot) === p.hash;
        const macOk = assignmentMac(auditKey, p.centre, p.id, p.hash, new Date(p.release_time)) === p.assignment_mac;
        if (!snapOk || !macOk) affectedCentres.push(p.centre);
    }
    const events = (await c.query('select id,actor,event,detail,previous,hash from audit order by id asc')).rows;
    let prev = 'origin';
    const brokenAuditIds: number[] = [];
    for (const ev of events) {
        const expected = createHmac('sha256', auditKey).update(JSON.stringify([prev, ev.actor, ev.event, ev.detail])).digest('hex');
        if (ev.previous !== prev || ev.hash !== expected) brokenAuditIds.push(Number(ev.id));
        prev = ev.hash;
    }
    await audit(c, u.id, 'integrity verified', `papers=${papers.length} invalid=${affectedCentres.length} audit=${events.length}`);
    return {
        papersChecked: papers.length,
        papersValid: papers.length - affectedCentres.length,
        papersInvalid: affectedCentres.length,
        affectedCentres,
        auditChecked: events.length,
        auditValid: brokenAuditIds.length === 0,
        brokenAuditIds,
        durationMs: Date.now() - start
    };
});
