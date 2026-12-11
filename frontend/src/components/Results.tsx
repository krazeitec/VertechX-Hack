import React from 'react';

function Badge({ value }: { value: string }) {
    const v = value.toLowerCase();
    const cls = v === 'pass' || v === 'approved' || v === 'true' || v === 'confirmed text match'
        ? 'pass'
        : v === 'fail' || v === 'reject' || v === 'false' || v === 'inconclusive'
            ? 'fail'
            : 'warn';
    return <span className={'badge ' + cls}>{value}</span>;
}

export function Results({ value }: { value: any }) {
    if (value == null) return null;

    if (value.matches) {
        return (
            <div>
                <h3>Candidate sources</h3>
                <Results value={value.sources} />
                <div className="banner info">{value.uncertainty}</div>
                {value.matches.map((m: any, i: number) => (
                    <details key={i}>
                        <summary>
                            <Badge value={m.level} /> &middot; {m.line}
                        </summary>
                        <p style={{ marginTop: 10 }}>{m.reason}</p>
                        {m.question && <p><b>Matched question:</b> {m.question}</p>}
                        <p>Similarity {m.score?.toFixed(3) ?? '—'} &middot; Setter {m.setter ?? '—'}</p>
                        <p>Paper IDs: {m.papers?.length ? m.papers.join(', ') : 'None'}</p>
                        {m.alternatives?.length ? <p>Alternative question IDs: {m.alternatives.join(', ')}</p> : null}
                    </details>
                ))}
            </div>
        );
    }

    if (value.token) {
        const bytes = new TextEncoder().encode(value.token).length;
        return (
            <div>
                <div className="toolbar">
                    <h3>Signed offline release token</h3>
                    <span className={'badge ' + (bytes <= 200 ? 'pass' : 'fail')}>
                        {bytes} / 200 UTF-8 bytes
                    </span>
                </div>
                <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
                    Compact Ed25519-signed release authorization (vs ~250 KB typical PDF). Transfer to the offline workstation and paste into the pre-staged HTML portal.
                </p>
                <label>
                    Token payload
                    <textarea readOnly value={value.token} style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.84rem' }} />
                </label>
            </div>
        );
    }

    if (Array.isArray(value) && value[0]?.result) {
        return (
            <div>
                {value.map(r => (
                    <details key={r.id}>
                        <summary>Report #{r.id} &middot; {new Date(r.at).toLocaleString()}</summary>
                        <div style={{ marginTop: 12 }}><Results value={r.result} /></div>
                    </details>
                ))}
            </div>
        );
    }

    if (Array.isArray(value) && value[0]?.options) {
        return (
            <ol style={{ paddingLeft: 20 }}>
                {value.map(q => (
                    <li key={q.id} style={{ marginBottom: 14 }}>
                        <b>{q.text}</b>
                        <p style={{ color: 'var(--muted)', marginTop: 4 }}>{q.options.join('  ·  ')}</p>
                    </li>
                ))}
            </ol>
        );
    }

    if (Array.isArray(value.spread) || (Array.isArray(value) && Array.isArray(value[0]?.spread))) {
        const row = value.spread ? value : value[0];
        return (
            <div>
                <h3>Fairness validation</h3>
                <p style={{ color: 'var(--muted)', fontSize: '0.92rem' }}>
                    {row.release_time ? 'Scheduled release: ' + new Date(row.release_time).toLocaleString() : row.papers + ' papers assigned'} &middot; Balanced difficulty is an engineering approximation over assigned Rasch parameters.
                </p>
                <Results
                    value={row.spread.map((v: number, i: number) => {
                        const limit = i ? 0.5 : 0.15;
                        return {
                            measure: ['Mean difficulty', 'Expected score at -1', 'Expected score at 0', 'Expected score at +1'][i],
                            spread: v.toFixed(4),
                            limit,
                            status: v <= limit ? 'PASS' : 'FAIL',
                        };
                    })}
                />
            </div>
        );
    }

    if (Array.isArray(value)) {
        if (!value.length) return <p style={{ color: 'var(--muted)' }}>No records yet.</p>;
        const keys = Object.keys(value[0]);
        return (
            <div className="scroll">
                <table>
                    <thead>
                        <tr>{keys.map(k => <th key={k}>{k.replaceAll('_', ' ')}</th>)}</tr>
                    </thead>
                    <tbody>
                        {value.map((row, i) => (
                            <tr key={i}>
                                {keys.map((k, j) => {
                                    const v = row[k];
                                    if (k === 'status' || k === 'decision') {
                                        return <td key={j}><Badge value={String(v)} /></td>;
                                    }
                                    return <td key={j}>{typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? '—')}</td>;
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    }

    return (
        <dl>
            {Object.entries(value).map(([k, v]) => (
                <div key={k}>
                    <dt>{k.replaceAll('_', ' ')}</dt>
                    <dd>{Array.isArray(v) ? (v.length ? v.join(', ') : 'None') : String(v)}</dd>
                </div>
            ))}
        </dl>
    );
}
