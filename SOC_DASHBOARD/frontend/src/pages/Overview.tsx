import { useEffect, useState } from 'react';
import { ShieldAlert, Activity, GitMerge, AlertTriangle } from 'lucide-react';
import { api } from '../api';

export default function Overview() {
  const [data, setData] = useState<any>();
  const [error, setError] = useState('');
  useEffect(() => {
    let mounted = true;
    const refresh = () => api<any>('/overview').then((value) => { if (mounted) { setData(value); setError(''); } }).catch((e) => { if (mounted) setError(e.message); });
    refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => { mounted = false; window.clearInterval(timer); };
  }, []);
  const cards = [
    ['Total Alerts (24h)', data?.totalAlerts24h, Activity, 'text-slate-400'],
    ['Correlated Incidents', data?.correlatedIncidents, GitMerge, 'text-blue-400'],
    ['Active Attacks', data?.activeAttacks, ShieldAlert, 'text-red-500'],
    ['High Risk Endpoints', data?.highRiskEndpoints, AlertTriangle, 'text-orange-500'],
  ] as const;
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-white">SOC Command Center</h1>
        <p className="text-slate-400">Live metrics from the SOC backend. {data?.lastPollTime ? `Last alert poll: ${new Date(data.lastPollTime).toLocaleString()}` : ''}</p>
      </header>
      {error && <p className="text-amber-400 text-sm">Backend unavailable: {error}</p>}

      <div className="grid grid-cols-4 gap-4">
        {cards.map(([title, value, icon, color]) => <MetricCard key={title} title={title} value={value ?? '—'} icon={icon} color={color} />)}
      </div>

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 bg-slate-900 border border-slate-800 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-white mb-4">Alert Reduction Funnel</h2>
          <div className="flex flex-col items-center justify-center space-y-4 py-8">
            <div className="w-full max-w-md bg-slate-800 p-4 text-center rounded-md border border-slate-700">
              <span className="block text-2xl font-bold text-slate-300">{data?.totalAlerts24h ?? '—'}</span>
              <span className="text-sm text-slate-400">Raw Wazuh Alerts</span>
            </div>
            <div className="h-8 w-px bg-slate-600"></div>
            <div className="w-full max-w-sm bg-blue-900/30 p-4 text-center rounded-md border border-blue-900">
              <span className="block text-2xl font-bold text-blue-400">{data?.correlatedIncidents ?? '—'}</span>
              <span className="text-sm text-blue-400/80">Correlated Incidents</span>
            </div>
            <div className="h-8 w-px bg-slate-600"></div>
            <div className="w-full max-w-xs bg-red-900/30 p-4 text-center rounded-md border border-red-900">
              <span className="block text-2xl font-bold text-red-500">{data?.activeAttacks ?? '—'}</span>
              <span className="text-sm text-red-500/80">Active Attacks</span>
            </div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-white mb-4">Top MITRE Techniques</h2>
          <ul className="space-y-4">
            {(data?.topMitreTechniques || []).map((item: any) => <li key={item.id} className="flex justify-between items-center"><span className="text-slate-300">{item.id}</span><span className="text-xs text-slate-400">{item.count} incidents</span></li>)}
            {data && data.topMitreTechniques.length === 0 && <li className="text-sm text-slate-500">No technique data received yet.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ title, value, icon: Icon, color }: any) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex items-center justify-between">
      <div>
        <p className="text-sm font-medium text-slate-400">{title}</p>
        <p className="text-3xl font-bold text-white mt-2">{value}</p>
      </div>
      <div className={`p-3 bg-slate-950 rounded-full ${color}`}>
        <Icon className="w-6 h-6" />
      </div>
    </div>
  );
}
