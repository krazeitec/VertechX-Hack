import { pool } from '../backend/db.ts';
import { supabaseAdmin, toAuthEmail } from '../backend/src/supabase.ts';

if (!supabaseAdmin) {
    throw new Error('Configure SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in .env');
}

const demoPassword = process.env.DEMO_PASSWORD;
if (!demoPassword) {
    throw new Error('DEMO_PASSWORD is missing from .env');
}

async function listAllAuthUsers() {
    const byEmail = new Map<string, string>();
    let page = 1;
    while (true) {
        const { data, error } = await supabaseAdmin!.auth.admin.listUsers({ page, perPage: 1000 });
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
    const existing = await listAllAuthUsers();
    const { rows } = await pool.query('select id, name, role, auth_id, email from zeroleak.users order by id');
    let created = 0;
    let linked = 0;
    const concurrency = 10;

    for (let i = 0; i < rows.length; i += concurrency) {
        const batch = rows.slice(i, i + concurrency);
        await Promise.all(batch.map(async (row) => {
            const email = (row.email || toAuthEmail(row.name)).toLowerCase();
            let authId = existing.get(email);
            if (!authId) {
                const { data, error } = await supabaseAdmin!.auth.admin.createUser({
                    email,
                    password: demoPassword,
                    email_confirm: true,
                    user_metadata: { name: row.name, role: row.role },
                });
                if (error) {
                    throw new Error(`Failed creating ${email}: ${error.message}`);
                }
                authId = data.user.id;
                created++;
            }
            if (row.auth_id !== authId || row.email !== email) {
                await pool.query('update zeroleak.users set auth_id=$1, email=$2 where id=$3', [authId, email, row.id]);
                linked++;
            }
        }));
    }

    console.log(JSON.stringify({ total: rows.length, created, linked }));
    await pool.end();
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
