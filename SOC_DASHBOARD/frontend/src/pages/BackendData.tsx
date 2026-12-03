import { useEffect, useState } from 'react';
import { api } from '../api';

const configs: Record<string, { title: string; path: string }> = {
  alerts: { title: 'Live Wazuh alerts', path: '/alerts?limit=500' },
  endpoints: { title: 'Wazuh endpoints', path: '/agents' },
  mitre: { title: 'MITRE ATT&CK coverage', path: '/mitre' },
  manager: { title: 'Wazuh manager status', path: '/manager' },
  health: { title: 'Backend health', path: '/health' },
};

export default function BackendData({ resource }: { resource: keyof typeof configs }) {
  const config = configs[resource];
  const [data, setData] = useState<any>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!config.path) return;
    let mounted = true;
    const refresh = () => api<any>(config.path).then((value) => { if (mounted) { setData(value); setError(''); } }).catch((e) => { if (mounted) setError(e.message); });
    refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => { mounted = false; window.clearInterval(timer); };
  }, [config.path]);
  const rows = Array.isArray(data) ? data : data ? [data] : [];
  return <section className="space-y-5"><header><h1 className="text-2xl font-bold text-white">{config.title}</h1><p className="text-slate-400">{resource === 'ai' ? 'No AI analysis API is currently implemented by the backend.' : 'Loaded from the backend API.'}</p></header>{error && <p className="text-amber-400">API unavailable: {error}</p>}<div className="space-y-3">{rows.map((item, i) => <pre key={item.id || item.wazuhId || i} className="overflow-auto rounded border border-slate-800 bg-slate-900 p-4 text-xs text-slate-300">{JSON.stringify(item, null, 2)}</pre>)}{data && !rows.length && <p className="text-slate-500">No records returned.</p>}</div></section>;
}
