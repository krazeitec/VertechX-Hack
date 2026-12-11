import { route, admin } from '../http.ts';
route('get', '/health', [], async (c) => {
    await c.query('select 1');
    return { status: 'ok', database: 'connected', timestamp: new Date().toISOString() };
});
route('get', '/overview', admin, async (c) => (await c.query("select (select count(*) from questions) questions,(select count(*) from centres) centres,(select count(*) from centres where mode='online') online_centres,(select count(*) from centres where mode='offline') offline_centres,(select count(*) from papers) papers,(select count(*) from papers where box_opened_at is not null) offline_boxes_opened,(select count(*) from votes) decisions,(select count(*) from student_attempts where status in ('submitted','auto_submitted')) submitted_exams")).rows[0]);
