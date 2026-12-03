import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ReactFlow, { Background, Controls } from 'reactflow';
import 'reactflow/dist/style.css';
import { api } from '../api';
import { socket } from '../socket';

export default function IncidentDetail() {
  const { id } = useParams();
  const [incident, setIncident] = useState<any>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!id) return;
    const refresh = () => api<any>(`/incidents/${encodeURIComponent(id)}`).then((value) => { setIncident(value); setError(''); }).catch((e) => setError(e.message));
    refresh();
    socket.on('incident_update', refresh);
    return () => { socket.off('incident_update', refresh); };
  }, [id]);
  const alerts = incident?.alerts || [];
  const nodes = useMemo(() => alerts.slice(0, 12).map((alert: any, i: number) => ({ id: String(i), data: { label: `${alert.ruleId || 'Alert'}: ${alert.description || 'Event'}` }, position: { x: (i % 3) * 240, y: Math.floor(i / 3) * 100 } })), [alerts]);
  const edges = useMemo(() => alerts.slice(1, 12).map((_alert: any, i: number) => ({ id: `e${i}`, source: String(i), target: String(i + 1), animated: false })), [alerts]);
  if (error) return <section className="space-y-3"><p className="text-amber-400">Could not load incident: {error}</p><Link className="text-blue-400" to="/incidents">Back to incidents</Link></section>;
  if (!incident) return <p className="text-slate-400">Loading incident…</p>;
  return <div className="space-y-6">
    <header className="flex justify-between items-start"><div><div className="flex items-center gap-3 mb-2"><h1 className="text-2xl font-bold text-white">{incident.title}</h1><span className="bg-red-500/20 text-red-400 px-2 py-1 rounded text-xs font-bold">{incident.severity}</span></div><p className="text-slate-400 font-mono text-sm">{incident.id} · {alerts.length} correlated alerts</p><p className="text-slate-400 mt-2">{incident.description}</p></div><div className="bg-slate-900 border border-slate-800 p-3 rounded-lg text-center min-w-[100px]"><div className="text-xs text-slate-400 mb-1">Risk score</div><div className="text-2xl font-bold text-red-500">{incident.riskScore}/100</div></div></header>
    <div className="grid grid-cols-3 gap-6"><section className="bg-slate-900 border border-slate-800 rounded-lg p-5"><h2 className="text-lg font-semibold text-white mb-4">Incident data</h2><dl className="space-y-3 text-sm"><Field label="Confidence" value={`${incident.confidence ?? '—'}%`} /><Field label="Source" value={incident.source || 'Not reported'} /><Field label="Target" value={incident.target || 'Not reported'} /><Field label="MITRE techniques" value={(incident.mitreTechniques || []).join(', ') || 'None reported'} /></dl><p className="text-xs text-slate-500 mt-5">AI analysis is unavailable because the backend has no live AI analysis endpoint.</p></section>
      <section className="col-span-2 bg-slate-900 border border-slate-800 rounded-lg overflow-hidden h-[400px] flex flex-col"><h2 className="p-4 border-b border-slate-800 text-lg font-semibold text-white">Alert sequence</h2><div className="flex-1 bg-slate-950">{nodes.length ? <ReactFlow nodes={nodes} edges={edges} fitView><Background color="#334155" gap={16} /><Controls /></ReactFlow> : <p className="p-6 text-slate-500">No correlated alert details returned.</p>}</div></section></div>
    <section className="bg-slate-900 border border-slate-800 rounded-lg p-5"><h2 className="text-lg font-semibold text-white mb-4">Live alert timeline</h2><div className="space-y-3">{alerts.map((alert: any, i: number) => <article key={alert.wazuhId || i} className="bg-slate-950 border border-slate-800 rounded p-3"><div className="flex justify-between gap-3"><span className="text-slate-200">{alert.description}</span><time className="text-xs font-mono text-slate-500">{alert.timestamp ? new Date(alert.timestamp).toLocaleString() : '—'}</time></div><p className="text-xs text-slate-500 mt-1">Rule {alert.ruleId || '—'} · {alert.severity} · Agent {alert.agentName || '—'}</p></article>)}{!alerts.length && <p className="text-slate-500">No correlated alerts.</p>}</div></section>
  </div>;
}

function Field({ label, value }: { label: string; value: string }) { return <div><dt className="text-slate-500">{label}</dt><dd className="text-slate-200">{value}</dd></div>; }
