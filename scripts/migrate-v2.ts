import { pool, hash } from '../backend/db.ts';
import { supabaseAdmin, toAuthEmail } from '../backend/src/supabase.ts';
import { C } from '../shared/config.ts';

const demoPassword = process.env.DEMO_PASSWORD;
if (!demoPassword) throw new Error('DEMO_PASSWORD missing in .env');

async function listAllAuthUsers() {
    const byEmail = new Map<string, string>();
    if (!supabaseAdmin) return byEmail;
    let page = 1;
    while (true) {
        const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        for (const u of data.users) {
            if (u.email) byEmail.set(u.email.toLowerCase(), u.id);
        }
        if (data.users.length < 1000) break;
        page++;
    }
    return byEmail;
}

async function main() {
    await pool.query(`
        alter table zeroleak.users drop constraint if exists users_role_check;
        alter table zeroleak.users add constraint users_role_check
            check (role in ('admin','setter','trustee','centre','investigator','invigilator'));
        create table if not exists zeroleak.invigilators (
            user_id int primary key references zeroleak.users(id),
            centre_id int unique not null references zeroleak.centres(id)
        );
        alter table zeroleak.papers add column if not exists box_opened_at timestamptz;
        create table if not exists zeroleak.student_attempts (
            id serial primary key,
            centre_id int not null references zeroleak.centres(id),
            paper_id int not null references zeroleak.papers(id),
            student_name text not null,
            answers jsonb not null default '{}',
            status text not null check (status in ('in_progress','flagged_1','resumed','submitted','auto_submitted')),
            tab_switches int not null default 0,
            chance_granted_by int references zeroleak.users(id),
            score int,
            total_marks int not null default 90,
            started_at timestamptz default now(),
            submitted_at timestamptz
        );
    `);
    console.log('Schema v2 applied.');

    const existingAuth = await listAllAuthUsers();
    const pwHash = hash(demoPassword);
    let created = 0;

    // Provision invigilator1..invigilator400 for the 400 online centres
    const concurrency = 10;
    const ids = Array.from({ length: C.online }, (_, i) => i + 1);
    for (let i = 0; i < ids.length; i += concurrency) {
        const batch = ids.slice(i, i + concurrency);
        await Promise.all(batch.map(async (centreId) => {
            const name = `invigilator${centreId}`;
            const email = toAuthEmail(name);
            let authId = existingAuth.get(email) || null;
            if (supabaseAdmin && !authId) {
                const { data, error } = await supabaseAdmin.auth.admin.createUser({
                    email,
                    password: demoPassword,
                    email_confirm: true,
                    user_metadata: { name, role: 'invigilator', centre_id: centreId },
                });
                if (error) throw new Error(`Auth create failed for ${email}: ${error.message}`);
                authId = data.user.id;
                created++;
            }
            const res = await pool.query(
                `insert into zeroleak.users(auth_id, name, email, role, password)
                 values($1, $2, $3, 'invigilator', $4)
                 on conflict (name) do update set auth_id = coalesce(zeroleak.users.auth_id, excluded.auth_id), email = excluded.email
                 returning id`,
                [authId, name, email, pwHash]
            );
            const userId = res.rows[0].id;
            await pool.query(
                `insert into zeroleak.invigilators(user_id, centre_id) values($1, $2) on conflict (user_id) do nothing`,
                [userId, centreId]
            );
        }));
    }

    console.log(JSON.stringify({ invigilatorsTotal: C.online, authCreated: created }));
    await pool.end();
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
