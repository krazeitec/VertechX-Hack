import React, { useState, useEffect, useRef } from 'react';
import { Brand } from '../components/Brand';
import { Results } from '../components/Results';
import { api } from '../services/api';
import offlineTemplate from '../../offline-template.html?raw';

type User = { name: string; role: string };

function download(value: any, name: string) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const pages: Record<string, string[]> = {
    admin: ['Overview', 'Question bank', 'Generation', 'Release desk', 'Offline SMS', 'Results', 'Directory', 'Topics', 'Activity'],
    setter: ['Question bank', 'Topics'],
    trustee: ['Release desk'],
    centre: ['Centre portal'],
    investigator: ['Investigations'],
    invigilator: ['Invigilator desk'],
};

const overviewLabels: Record<string, string> = {
    questions: 'Question bank items',
    centres: 'Total centres',
    online_centres: 'Online centres',
    offline_centres: 'Offline centres',
    papers: 'Generated papers',
    offline_boxes_opened: 'Offline boxes opened',
    decisions: 'Trustee votes cast',
    submitted_exams: 'Submitted exams',
};

function formatCountdown(releaseIso?: string) {
    if (!releaseIso) return 'Not scheduled';
    const diff = new Date(releaseIso).getTime() - Date.now();
    if (diff <= 0) return 'Release time reached';
    const s = Math.floor(diff / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
}

export default function App() {
    const [user, U] = useState<User | null>(null);
    const [page, P] = useState('');
    const [data, D] = useState<any>(null);
    const [topics, T] = useState<{ id: number; name: string }[]>([]);
    const [msg, M] = useState('');
    const [err, E] = useState(false);
    const [busy, B] = useState(false);
    const [, tick] = useState(0);

    // Online student exam state
    const [exam, setExam] = useState<{
        attemptId: number;
        student_name: string;
        status: string;
        tab_switches: number;
        questions: { id: number; text: string; options: string[] }[];
        score?: number;
        total_marks?: number;
    } | null>(null);
    const [answers, setAnswers] = useState<Record<string, number>>({});
    const answersRef = useRef(answers);
    answersRef.current = answers;

    function enter(u: User) {
        U(u);
        P(pages[u.role][0]);
    }

    useEffect(() => {
        if (sessionStorage.token) {
            api('/me').then(enter).catch(() => sessionStorage.removeItem('token'));
        }
    }, []);

    // Live 1s countdown ticker on Centre / Release pages
    useEffect(() => {
        if (page !== 'Centre portal' && page !== 'Release desk') return;
        const id = setInterval(() => tick(x => x + 1), 1000);
        return () => clearInterval(id);
    }, [page]);

    // Load topics dropdown for setters
    useEffect(() => {
        if (user && (user.role === 'setter' || user.role === 'admin')) {
            api('/topics').then(T).catch(() => {});
        }
    }, [user]);

    // Tab-switch anti-cheat listener during active online exam
    useEffect(() => {
        if (!exam || (exam.status !== 'in_progress' && exam.status !== 'resumed')) return;
        let handling = false;
        const onViolation = async () => {
            if (handling) return;
            handling = true;
            try {
                const res = await api('/exam/violation', { attemptId: exam.attemptId, answers: answersRef.current });
                setExam(prev => prev ? { ...prev, status: res.status, tab_switches: res.tab_switches, score: res.score, total_marks: res.total_marks, questions: [] } : null);
                E(true);
                M(res.message);
            } catch (e) {
                E(true);
                M((e as Error).message);
            }
        };
        const onVisibility = () => { if (document.hidden) onViolation(); };
        const onBlur = () => { onViolation(); };
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('blur', onBlur);
        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('blur', onBlur);
        };
    }, [exam?.attemptId, exam?.status]);

    async function run(f: () => Promise<any>) {
        B(true); M(''); E(false);
        try { await f(); }
        catch (e) { E(true); M((e as Error).message); }
        finally { B(false); }
    }

    const paths: Record<string, string> = {
        'Topics': '/topics',
        'Directory': '/directory',
        'Overview': '/overview',
        'Question bank': '/questions',
        'Generation': '/generation',
        'Release desk': '/release',
        'Offline SMS': '/admin/offline-boxes',
        'Activity': '/audit',
        'Centre portal': '/assignment',
        'Investigations': '/reports',
        'Invigilator desk': '/invigilator/attempts',
        'Results': '/results',
    };

    useEffect(() => {
        let live = true;
        D(null); M(''); E(false);
        if (user && paths[page]) {
            api(paths[page]).then(v => live && D(v)).catch(e => {
                if (live) { E(true); M(e.message); }
            });
        }
        return () => { live = false; };
    }, [page, user]);

    function form(title: string, fields: string[], act: (f: Record<string, string>) => Promise<any>, label = title) {
        return (
            <form onSubmit={e => {
                e.preventDefault();
                const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
                run(() => act(f));
            }}>
                <h3>{title}</h3>
                {fields.map(k => (
                    <label key={k}>
                        {k.replace('_optional', ' (optional)').replaceAll('_', ' ')}
                        {k === 'questions' && (
                            <input
                                aria-label="Load leaked questions from a text file"
                                type="file"
                                accept=".txt,text/plain"
                                onChange={async (e) => {
                                    const input = e.currentTarget;
                                    const file = input.files?.[0];
                                    const area = input.form?.querySelector('textarea');
                                    if (file && area) {
                                        if (file.size > 180000) { E(true); M('File exceeds 180 KB'); return; }
                                        area.value = await file.text();
                                    }
                                }}
                            />
                        )}
                        {k === 'decision' ? (
                            <select name={k}>
                                <option value="approve">approve</option>
                                <option value="reject">reject</option>
                            </select>
                        ) : k === 'topic' && topics.length > 0 ? (
                            <select name={k} required>
                                {topics.map(t => <option key={t.id} value={t.id}>{t.id}. {t.name}</option>)}
                            </select>
                        ) : k === 'questions' || k === 'text' ? (
                            <textarea required name={k} />
                        ) : (
                            <input
                                required={!k.endsWith('_optional')}
                                name={k}
                                type={['password', 'credential'].includes(k) ? 'password' : k === 'release_time' ? 'datetime-local' : 'text'}
                            />
                        )}
                    </label>
                ))}
                <button disabled={busy}>{label}</button>
            </form>
        );
    }

    const action = (path: string, f: any) => api(path, f).then(v => { D(v); E(false); M('Action completed'); });

    if (!user) {
        return (
            <main className="login">
                <section className="intro">
                    <Brand />
                    <div>
                        <small>GHOST PAPER &middot; PREVENT. CONTAIN. TRACE.</small>
                        <h1>Secure examination<br />workspace</h1>
                        <p>Role-isolated access for Admin, 40 Setters, 5 Trustees, 400 Online Centres, 100 Offline Centres, 400 Invigilators, and Investigators.</p>
                        <div className="intro-points">
                            <span>&#10003; 500 unique papers (9/topic, &le;6/setter, &lt;0.15 spread)</span>
                            <span>&#10003; Tab-switch locked online exams + invigilator 1-chance recovery</span>
                            <span>&#10003; &le;200-byte SMS-ready Ed25519 offline box unlock</span>
                        </div>
                    </div>
                    <span style={{ color: 'var(--muted)', fontSize: '0.84rem' }}>
                        ZeroLeak &middot; <a href="./index.html" style={{ color: 'var(--text)' }}>Back to home</a>
                    </span>
                </section>
                <section className="signin">
                    {form('Sign in to ZeroLeak', ['username', 'password'], async (f) => {
                        const r = await api('/login', f);
                        sessionStorage.token = r.token;
                        enter(r.user);
                    }, 'Sign in')}
                    {msg && <p className="banner err" role="alert" style={{ marginTop: 14 }}>{msg}</p>}
                </section>
            </main>
        );
    }

    return (
        <div className="shell">
            <aside>
                <Brand />
                <small>WORKSPACE</small>
                {pages[user.role].map(n => (
                    <button className={page === n ? 'active' : ''} key={n} onClick={() => P(n)}>{n}</button>
                ))}
                <button className="signout" onClick={() => run(async () => {
                    await api('/logout', {});
                    delete sessionStorage.token;
                    setExam(null);
                    U(null);
                    M('');
                })}>
                    Sign out
                </button>
            </aside>

            <main>
                <header className="topbar">
                    <small>GHOST PAPER &middot; EXAMINATION OPERATIONS</small>
                    <div className="user-pill">
                        <span>{user.name}</span>
                        <span className="role-tag">{user.role}</span>
                    </div>
                </header>

                <div className="page-head">
                    <h1>{page}</h1>
                    {page === 'Activity' && (
                        <button disabled={busy} onClick={() => run(() => action('/audit/verify', {}))}>
                            Verify assignments &amp; audit chain
                        </button>
                    )}
                </div>

                {msg && <p className={'banner ' + (err ? 'err' : 'ok')} role={err ? 'alert' : 'status'}>{msg}</p>}
                {busy && <p className="banner info">Working…</p>}

                {page === 'Overview' && data ? (
                    <>
                        <div className="cards">
                            {Object.entries(data).map(([k, v]) => (
                                <article key={k}>
                                    <small>{overviewLabels[k] || k}</small>
                                    <strong>{String(v)}</strong>
                                </article>
                            ))}
                        </div>
                        <section className="panel">
                            <h3>Security &amp; distribution posture</h3>
                            <dl>
                                <div><dt>Paper constraints</dt><dd>9/topic &middot; &le;6/setter &middot; &lt;0.15 spread</dd></div>
                                <div><dt>Release gate</dt><dd>3 of 5 trustees + UTC release time</dd></div>
                                <div><dt>Centre split</dt><dd>400 online + 100 offline</dd></div>
                                <div><dt>Offline unlock</dt><dd>146 / 200 UTF-8 bytes (SMS-ready)</dd></div>
                            </dl>
                        </section>
                    </>
                ) : page === 'Centre portal' ? (
                    <>
                        {data && (
                            <div className="cards">
                                <article><small>Centre Mode</small><strong style={{ textTransform: 'uppercase' }}>{data.mode || '—'}</strong></article>
                                <article><small>Trustee Approvals</small><strong>{data.approvals ?? 0} / {data.required_approvals ?? 3}</strong></article>
                                <article><small>Exam Countdown</small><strong style={{ fontSize: '1.35rem' }}>{formatCountdown(data.release_time)}</strong></article>
                                {data.mode === 'offline' && (
                                    <article>
                                        <small>Offline Box Status</small>
                                        <strong style={{ fontSize: '1.35rem', color: data.box_opened_at ? 'var(--accent)' : 'var(--warn)' }}>
                                            {data.box_opened_at ? 'OPENED' : 'LOCKED'}
                                        </strong>
                                    </article>
                                )}
                            </div>
                        )}

                        {data?.mode === 'online' ? (
                            !exam ? (
                                <section className="actions">
                                    {form('Start Online Examination', ['student_name', 'credential'], async (f) => {
                                        const res = await api('/exam/start', f);
                                        setAnswers(res.answers || {});
                                        setExam(res);
                                        if (res.status === 'flagged_1') {
                                            E(true);
                                            M('Exam paused due to tab switch. Contact your centre invigilator for your one final chance.');
                                        } else {
                                            E(false);
                                            M('Examination active. Do NOT switch browser tabs.');
                                        }
                                    }, 'Begin Exam')}
                                </section>
                            ) : (
                                <section className="panel">
                                    <div className="toolbar">
                                        <h3>Student: {exam.student_name} &middot; Status: {exam.status}</h3>
                                        <span className={'badge ' + (exam.status === 'in_progress' || exam.status === 'resumed' ? 'pass' : 'fail')}>
                                            Tab switches: {exam.tab_switches}
                                        </span>
                                    </div>

                                    {exam.status === 'flagged_1' && (
                                        <div className="banner err">
                                            Your exam was paused after a tab switch. Ask your centre invigilator to grant your one final chance, then sign back in with your name and credential to resume.
                                            <div style={{ marginTop: 10 }}>
                                                <button onClick={() => setExam(null)}>Return to Start / Resume</button>
                                            </div>
                                        </div>
                                    )}

                                    {(exam.status === 'submitted' || exam.status === 'auto_submitted') && (
                                        <div className="banner ok">
                                            Examination {exam.status === 'auto_submitted' ? 'auto-submitted (2nd tab switch)' : 'submitted'}. Score: {exam.score} / {exam.total_marks}
                                        </div>
                                    )}

                                    {(exam.status === 'in_progress' || exam.status === 'resumed') && (
                                        <div>
                                            <div className="banner info">Anti-cheat active: Switching tabs will immediately pause or auto-submit your exam.</div>
                                            {exam.questions.map((q, idx) => (
                                                <div className="exam-q" key={q.id}>
                                                    <b>{idx + 1}. {q.text}</b>
                                                    <div className="exam-opts">
                                                        {q.options.map((opt, oi) => (
                                                            <label className="exam-opt" key={oi}>
                                                                <input
                                                                    type="radio"
                                                                    name={'q_' + q.id}
                                                                    checked={answers[String(q.id)] === oi}
                                                                    onChange={() => setAnswers(a => ({ ...a, [String(q.id)]: oi }))}
                                                                />
                                                                <span>{opt}</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))}
                                            <button className="emerald" disabled={busy} onClick={() => run(async () => {
                                                const res = await api('/exam/submit', { attemptId: exam.attemptId, answers });
                                                setExam(prev => prev ? { ...prev, status: res.status, score: res.score, total_marks: res.total_marks, questions: [] } : null);
                                                M(`Exam submitted! Score: ${res.score} / ${res.total_marks}`);
                                            })}>
                                                Submit Examination
                                            </button>
                                        </div>
                                    )}
                                </section>
                            )
                        ) : (
                            <>
                                <section className="actions">
                                    {data?.mode === 'offline' && form('Prepare offline package', ['credential'], async (f) => {
                                        const b = await api('/bundle', f);
                                        const url = URL.createObjectURL(new Blob([offlineTemplate.replace('__PACKAGE__', JSON.stringify({ bundle: b, publicKey: b.publicKey }))], { type: 'text/html' }));
                                        const a = document.createElement('a');
                                        a.href = url;
                                        a.download = 'ZeroLeak-centre-' + b.centre + '.html';
                                        a.click();
                                        setTimeout(() => URL.revokeObjectURL(url), 1000);
                                        E(false);
                                        M('Encrypted offline portal downloaded');
                                    }, 'Download encrypted package')}
                                    {form('Open Box with SMS Unlock Code', ['credential', 'token'], async (f) => {
                                        const res = await api('/box/open', f);
                                        D((prev: any) => ({ ...prev, box_opened_at: res.box_opened_at }));
                                        E(false);
                                        M('Offline box verified and marked OPENED');
                                    }, 'Open Box')}
                                </section>
                                <section className="panel">
                                    {data === null && !msg ? <p style={{ color: 'var(--muted)' }}>Loading records…</p> : <Results value={data} />}
                                </section>
                            </>
                        )}
                    </>
                ) : page === 'Invigilator desk' ? (
                    <section className="panel">
                        <div className="toolbar">
                            <h3>Online Centre #{data?.centre_id ?? '—'} &middot; Student Monitoring</h3>
                            <button onClick={() => run(async () => D(await api('/invigilator/attempts')))}>Refresh</button>
                        </div>
                        {!data?.attempts?.length ? (
                            <p style={{ color: 'var(--muted)' }}>No student exam attempts at this centre yet.</p>
                        ) : (
                            <div className="scroll">
                                <table>
                                    <thead>
                                        <tr><th>ID</th><th>Student</th><th>Status</th><th>Tab Switches</th><th>Action</th></tr>
                                    </thead>
                                    <tbody>
                                        {data.attempts.map((a: any) => (
                                            <tr key={a.id}>
                                                <td>{a.id}</td>
                                                <td>{a.student_name}</td>
                                                <td><span className={'badge ' + (a.status === 'submitted' ? 'pass' : a.status === 'flagged_1' || a.status === 'auto_submitted' ? 'fail' : 'warn')}>{a.status}</span></td>
                                                <td>{a.tab_switches}</td>
                                                <td>
                                                    {a.status === 'flagged_1' ? (
                                                        <button className="emerald" disabled={busy} onClick={() => run(async () => {
                                                            await api('/invigilator/grant-chance', { attemptId: a.id });
                                                            D(await api('/invigilator/attempts'));
                                                            M(`Granted 1 final chance to ${a.student_name}`);
                                                        })}>Grant 1 Final Chance</button>
                                                    ) : '—'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                ) : (
                    <>
                        <section className="actions">
                            {page === 'Directory' && (
                                <>
                                    {form('Update existing account', ['id', 'username', 'password'], f => action('/directory', { id: +f.id, name: f.username, password: f.password }))}
                                    {form('Provision investigator', ['username', 'password'], f => action('/directory', { name: f.username, password: f.password }))}
                                </>
                            )}
                            {page === 'Topics' && user.role === 'admin' && form('Rename topic', ['id', 'name'], f => action('/topics', { id: +f.id, name: f.name }))}
                            {page === 'Generation' && form('Preview assigned paper', ['paper_id'], f => api('/preview?id=' + encodeURIComponent(f.paper_id)).then(D), 'Preview')}
                            {page === 'Generation' && form('Generate 500 papers & set release time', ['release_time'], f => action('/generate', { release_time: new Date(f.release_time).toISOString() }), 'Generate papers')}
                            {page === 'Question bank' && (
                                <>
                                    {form('Search questions', ['search_optional', 'topic_optional', 'difficulty_optional', 'setter_optional', 'page_optional'], f => {
                                        const params = new URLSearchParams();
                                        for (const [key, v] of Object.entries(f)) {
                                            if (v) params.set(key === 'search_optional' ? 'q' : key.replace('_optional', ''), v);
                                        }
                                        return api('/questions?' + params).then(D);
                                    }, 'Search')}
                                    {user.role === 'setter'
                                        ? form('Upload MCQ question (75 max)', ['question_id_optional', 'text', 'topic', 'difficulty', 'options_separated_by_pipe', 'answer_index'], f => action('/questions', { id: f.question_id_optional ? +f.question_id_optional : undefined, text: f.text, topic: +f.topic, difficulty: +f.difficulty, options: f.options_separated_by_pipe.split('|'), answer: +f.answer_index }))
                                        : form('Approve submission (Admin cannot edit)', ['question_id'], f => action('/approve', { id: +f.question_id }))}
                                </>
                            )}
                            {page === 'Release desk' && user.role === 'trustee' && form('Record decision (3 of 5 required)', ['decision'], f => action('/vote', f), 'Submit approve or reject')}
                            {page === 'Offline SMS' && user.role === 'admin' && form('Send <=200B SMS Unlock Code to Offline Centres', ['centre_id_optional'], f => action('/admin/send-sms', f.centre_id_optional ? { centre_id: +f.centre_id_optional } : {}), 'Dispatch SMS Code')}
                            {page === 'Investigations' && form('Analyse suspected leak', ['questions'], f => action('/investigate', { lines: f.questions.split(/\r?\n/).filter(Boolean) }), 'Analyse questions')}
                        </section>

                        <section className="panel">
                            {data === null && !msg ? (
                                <p style={{ color: 'var(--muted)' }}>Loading records…</p>
                            ) : (
                                <>
                                    <Results value={data} />
                                    {data && page === 'Investigations' && (
                                        <button style={{ marginTop: 14 }} onClick={() => download(data, 'zeroleak-export.json')}>
                                            Save result
                                        </button>
                                    )}
                                </>
                            )}
                        </section>
                    </>
                )}
            </main>
        </div>
    );
}
