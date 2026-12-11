import { route, fail } from '../http.ts';
import { audit, secret } from '../../db.ts';
import { assignmentMac, checkAssignment, mayRelease } from '../../gate.ts';
import { z } from 'zod';
import type pg from 'pg';

async function gradeAnswers(c: pg.PoolClient, paperId: number, answers: Record<string, number>) {
    const rows = (await c.query(
        'select q.id, q.answer from paper_questions pq join questions q on q.id=pq.question where pq.paper=$1',
        [paperId]
    )).rows;
    let score = 0;
    for (const row of rows) {
        if (answers[String(row.id)] === row.answer) score++;
    }
    return { score, total_marks: rows.length };
}

route('post', '/exam/start', ['centre'], async (c, r, u) => {
    const f = z.object({
        student_name: z.string().trim().min(2).max(80),
        credential: z.string().min(1).max(256),
    }).strict().parse(r.body);

    const p = (await c.query(
        'select p.*,c.mode,c.credential,e.release_time from centres c join papers p on p.centre=c.id join examinations e on e.id=p.exam where c.user_id=$1',
        [u.id]
    )).rows[0];

    const denial = checkAssignment(p, f.credential);
    if (denial) fail(denial.status, denial.message);
    if (p.mode !== 'online') fail(403, 'Online centres only');
    if (p.assignment_mac !== assignmentMac(secret('AUDIT_KEY'), p.centre, p.id, p.hash, new Date(p.release_time)))
        fail(409, 'Assignment authentication failed');

    const votes = (await c.query("select count(*) filter(where decision='approve')::int yes,count(*) filter(where decision='reject')::int veto from votes where exam=$1", [p.exam])).rows[0];
    if (!mayRelease(votes.yes, votes.veto, new Date(p.release_time), Date.now()))
        fail(403, 'Release gate is closed');

    let attempt = (await c.query(
        'select * from student_attempts where centre_id=$1 and paper_id=$2 and student_name=$3 order by id desc limit 1',
        [p.centre, p.id, f.student_name]
    )).rows[0];

    if (!attempt) {
        attempt = (await c.query(
            "insert into student_attempts(centre_id,paper_id,student_name,status) values($1,$2,$3,'in_progress') returning *",
            [p.centre, p.id, f.student_name]
        )).rows[0];
        await audit(c, u.id, 'student exam started', `${f.student_name} centre=${p.centre}`);
    }

    if (attempt.status === 'submitted' || attempt.status === 'auto_submitted') {
        return {
            attemptId: attempt.id,
            student_name: attempt.student_name,
            status: attempt.status,
            tab_switches: attempt.tab_switches,
            score: attempt.score,
            total_marks: attempt.total_marks,
            questions: [],
        };
    }

    return {
        attemptId: attempt.id,
        student_name: attempt.student_name,
        status: attempt.status,
        tab_switches: attempt.tab_switches,
        answers: attempt.answers || {},
        questions: attempt.status === 'flagged_1' ? [] : JSON.parse(p.snapshot),
    };
});

route('post', '/exam/violation', ['centre'], async (c, r, u) => {
    const f = z.object({
        attemptId: z.number().int().positive(),
        answers: z.record(z.string(), z.number().int().nonnegative()).optional(),
    }).strict().parse(r.body);

    const attempt = (await c.query(
        'select sa.* from student_attempts sa join centres c on c.id=sa.centre_id where sa.id=$1 and c.user_id=$2 for update',
        [f.attemptId, u.id]
    )).rows[0];
    if (!attempt) fail(404, 'Attempt not found');
    if (attempt.status === 'submitted' || attempt.status === 'auto_submitted') {
        return { status: attempt.status, score: attempt.score, total_marks: attempt.total_marks };
    }

    const mergedAnswers = f.answers ?? attempt.answers ?? {};
    const nextSwitches = attempt.tab_switches + 1;

    if (attempt.tab_switches === 0) {
        await c.query(
            "update student_attempts set tab_switches=$1, status='flagged_1', answers=$2 where id=$3",
            [nextSwitches, JSON.stringify(mergedAnswers), attempt.id]
        );
        await audit(c, u.id, 'tab switch flagged', `attempt=${attempt.id} student=${attempt.student_name}`);
        return {
            status: 'flagged_1',
            tab_switches: nextSwitches,
            message: 'Tab switch detected. Your examination is paused. Contact your centre invigilator for one final chance.',
        };
    }

    const { score, total_marks } = await gradeAnswers(c, attempt.paper_id, mergedAnswers);
    await c.query(
        "update student_attempts set tab_switches=$1, status='auto_submitted', answers=$2, score=$3, total_marks=$4, submitted_at=now() where id=$5",
        [nextSwitches, JSON.stringify(mergedAnswers), score, total_marks, attempt.id]
    );
    await audit(c, u.id, 'exam auto-submitted', `attempt=${attempt.id} score=${score}/${total_marks}`);
    return {
        status: 'auto_submitted',
        tab_switches: nextSwitches,
        score,
        total_marks,
        message: 'Second tab switch detected. Your examination paper has been submitted automatically.',
    };
});

route('post', '/exam/submit', ['centre'], async (c, r, u) => {
    const f = z.object({
        attemptId: z.number().int().positive(),
        answers: z.record(z.string(), z.number().int().nonnegative()),
    }).strict().parse(r.body);

    const attempt = (await c.query(
        'select sa.* from student_attempts sa join centres c on c.id=sa.centre_id where sa.id=$1 and c.user_id=$2 for update',
        [f.attemptId, u.id]
    )).rows[0];
    if (!attempt) fail(404, 'Attempt not found');
    if (attempt.status === 'submitted' || attempt.status === 'auto_submitted') {
        return { status: attempt.status, score: attempt.score, total_marks: attempt.total_marks };
    }
    if (attempt.status === 'flagged_1') {
        fail(403, 'Exam is paused pending invigilator approval');
    }

    const { score, total_marks } = await gradeAnswers(c, attempt.paper_id, f.answers);
    await c.query(
        "update student_attempts set status='submitted', answers=$1, score=$2, total_marks=$3, submitted_at=now() where id=$4",
        [JSON.stringify(f.answers), score, total_marks, attempt.id]
    );
    await audit(c, u.id, 'exam submitted', `attempt=${attempt.id} score=${score}/${total_marks}`);
    return { status: 'submitted', score, total_marks };
});

route('get', '/invigilator/attempts', ['invigilator'], async (c, _r, u) => {
    const inv = (await c.query('select centre_id from invigilators where user_id=$1', [u.id])).rows[0];
    if (!inv) fail(403, 'No assigned centre');
    const attempts = (await c.query(
        'select id, centre_id, paper_id, student_name, status, tab_switches, started_at, submitted_at from student_attempts where centre_id=$1 order by id desc',
        [inv.centre_id]
    )).rows;
    return { centre_id: inv.centre_id, attempts };
});

route('post', '/invigilator/grant-chance', ['invigilator'], async (c, r, u) => {
    const { attemptId } = z.object({ attemptId: z.number().int().positive() }).strict().parse(r.body);
    const inv = (await c.query('select centre_id from invigilators where user_id=$1', [u.id])).rows[0];
    if (!inv) fail(403, 'No assigned centre');
    const res = await c.query(
        "update student_attempts set status='resumed', chance_granted_by=$1 where id=$2 and centre_id=$3 and status='flagged_1' and tab_switches=1 returning id, student_name",
        [u.id, attemptId, inv.centre_id]
    );
    if (!res.rowCount) fail(409, 'No eligible paused attempt (only 1 final chance is permitted)');
    await audit(c, u.id, 'invigilator granted final chance', `attempt=${attemptId} centre=${inv.centre_id}`);
    return { status: 'resumed', attemptId };
});

route('get', '/results', ['admin'], async (c) => {
    return (await c.query(
        "select id, centre_id, paper_id, student_name, status, score, total_marks, tab_switches, submitted_at from student_attempts where status in ('submitted','auto_submitted') order by submitted_at desc limit 200"
    )).rows;
});
