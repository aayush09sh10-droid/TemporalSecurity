import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../api';
import { socket } from '../socket';

type Analysis = {
  incidentId: string;
  generatedAt: string;
  method: string;
  summary: string;
  assessment: string;
  evidence: {
    alertCount: number;
    severityCounts: Record<string, number>;
    affectedEndpoints: string[];
    mitreTechniques: string[];
    firstSeen: string | null;
    lastSeen: string | null;
  };
  recommendations: string[];
};

export default function AIAnalyst() {
  const [incidents, setIncidents] = useState<any[]>([]);
  const [incidentId, setIncidentId] = useState('');
  const [analysis, setAnalysis] = useState<Analysis>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api<any[]>('/incidents')
      .then((items) => {
        setIncidents(items);
        if (items.length) setIncidentId(items[0].id);
      })
      .catch((cause) => setError(cause.message));
  }, []);

  useEffect(() => {
    if (!incidentId) {
      setAnalysis(undefined);
      return;
    }
    let current = true;
    setLoading(true);
    const refresh = () => api<Analysis>(`/incidents/${encodeURIComponent(incidentId)}/analysis`)
      .then((result) => { if (current) { setAnalysis(result); setError(''); } })
      .catch((cause) => { if (current) setError(cause.message); })
      .finally(() => { if (current) setLoading(false); });
    refresh();
    const timer = window.setInterval(refresh, 5000);
    const refreshWhenUpdated = (incident: any) => { if (incident.id === incidentId) refresh(); };
    socket.on('incident_update', refreshWhenUpdated);
    return () => { current = false; window.clearInterval(timer); socket.off('incident_update', refreshWhenUpdated); };
  }, [incidentId]);

  return <section className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-bold text-white">Incident Analysis</h1><p className="text-slate-400">Evidence summary generated from live correlated Wazuh alerts.</p></div>
      <label className="text-sm text-slate-400">Incident<select value={incidentId} onChange={(event) => setIncidentId(event.target.value)} className="ml-3 rounded border border-slate-700 bg-slate-900 px-3 py-2 text-slate-200" disabled={!incidents.length}><option value="">Select incident</option>{incidents.map((incident) => <option key={incident.id} value={incident.id}>{incident.id} · {incident.title}</option>)}</select></label>
    </header>

    {error && <p className="rounded border border-amber-900 bg-amber-950/30 p-4 text-amber-300">Could not load analysis: {error}</p>}
    {loading && <p className="text-slate-400">Loading incident analysis…</p>}
    {!loading && !error && !incidents.length && <p className="rounded border border-slate-800 bg-slate-900 p-6 text-slate-400">No incidents are available yet. Analysis will appear after the backend receives and correlates Wazuh alerts.</p>}

    {analysis && <>
      <div className="rounded border border-blue-900 bg-blue-950/30 p-4 text-sm text-blue-200">Rule-based evidence summary · Generated {new Date(analysis.generatedAt).toLocaleString()}. This is not output from a generative AI model.</div>
      <div className="grid gap-4 md:grid-cols-3">
        <Metric title="Correlated alerts" value={analysis.evidence.alertCount} />
        <Metric title="Affected endpoints" value={analysis.evidence.affectedEndpoints.length} />
        <Metric title="MITRE techniques" value={analysis.evidence.mitreTechniques.length} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Incident summary"><p className="text-sm leading-6 text-slate-300">{analysis.summary}</p><p className="mt-4 text-sm leading-6 text-slate-400">{analysis.assessment}</p><div className="mt-5 flex flex-wrap gap-2">{analysis.evidence.mitreTechniques.map((technique) => <span key={technique} className="rounded bg-slate-800 px-2 py-1 font-mono text-xs text-slate-300">{technique}</span>)}</div></Panel>
        <Panel title="Observed evidence"><dl className="space-y-3 text-sm"><Evidence label="Severity counts" value={Object.entries(analysis.evidence.severityCounts).map(([severity, count]) => `${severity}: ${count}`).join(' · ') || 'No severity data'} /><Evidence label="Endpoints" value={analysis.evidence.affectedEndpoints.join(', ') || 'Not reported'} /><Evidence label="First seen" value={analysis.evidence.firstSeen ? new Date(analysis.evidence.firstSeen).toLocaleString() : 'Not available'} /><Evidence label="Last seen" value={analysis.evidence.lastSeen ? new Date(analysis.evidence.lastSeen).toLocaleString() : 'Not available'} /></dl></Panel>
      </div>
      <Panel title="Suggested investigation steps"><ul className="list-disc space-y-2 pl-5 text-sm text-slate-300">{analysis.recommendations.map((item) => <li key={item}>{item}</li>)}</ul></Panel>
    </>}
  </section>;
}

function Metric({ title, value }: { title: string; value: number }) { return <div className="rounded border border-slate-800 bg-slate-900 p-5"><p className="text-sm text-slate-400">{title}</p><p className="mt-2 text-3xl font-bold text-white">{value}</p></div>; }
function Panel({ title, children }: { title: string; children: ReactNode }) { return <div className="rounded border border-slate-800 bg-slate-900 p-5"><h2 className="mb-4 text-lg font-semibold text-white">{title}</h2>{children}</div>; }
function Evidence({ label, value }: { label: string; value: string }) { return <div><dt className="text-slate-500">{label}</dt><dd className="mt-1 break-words text-slate-200">{value}</dd></div>; }
