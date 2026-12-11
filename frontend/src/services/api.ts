const base = (import.meta as any).env.VITE_API_URL || 'http://localhost:4000/api';
export async function api(path: string, body?: any) { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (sessionStorage.token || '') }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json().catch(() => ({ error: 'The examination API is unavailable' })); if (!r.ok)
    throw Error(j.error || 'Request failed'); return j; }
