import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { socket } from '../socket';
import { api } from '../api';

export default function IncidentList() {
  const navigate = useNavigate();
  const [incidents, setIncidents] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [isConnected, setIsConnected] = useState(socket.connected);

  useEffect(() => {
    api<any[]>('/incidents').then(setIncidents).catch((e) => setError(e.message));
    socket.on('connect', () => setIsConnected(true));
    socket.on('disconnect', () => setIsConnected(false));
    
    socket.on('initial_data', (data) => {
      setIncidents(data || []);
    });

    socket.on('incident_update', (updatedIncident) => {
      setIncidents((prev) => {
        const exists = prev.find(i => i.id === updatedIncident.id);
        if (exists) {
          return prev.map(i => i.id === updatedIncident.id ? updatedIncident : i);
        }
        return [updatedIncident, ...prev];
      });
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('initial_data');
      socket.off('incident_update');
    };
  }, []);

  return (
    <div className="space-y-6">
      <header className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Attack Stories (Incidents)</h1>
          <p className="text-slate-400">Correlated attacks generated from raw Wazuh alerts.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-red-500'}`}></div>
          <span className="text-xs text-slate-400 font-mono">
            {isConnected ? 'LIVE (Socket Connected)' : 'OFFLINE (API data only)'}
          </span>
        </div>
      </header>
      {error && <p className="px-6 py-3 text-sm text-amber-400">Could not load incidents: {error}</p>}

      <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 text-sm">
            <tr>
              <th className="px-6 py-4 font-medium">ID</th>
              <th className="px-6 py-4 font-medium">Attack Story</th>
              <th className="px-6 py-4 font-medium">Risk Score</th>
              <th className="px-6 py-4 font-medium">Severity</th>
              <th className="px-6 py-4 font-medium">Status</th>
              <th className="px-6 py-4 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {incidents.map((incident) => (
              <tr key={incident.id} className="hover:bg-slate-800/50 transition-colors">
                <td className="px-6 py-4 text-slate-300 font-mono text-sm">{incident.id}</td>
                <td className="px-6 py-4">
                  <div className="font-medium text-white">{incident.title}</div>
                  <div className="text-sm text-slate-400 mt-1 truncate max-w-md">{incident.description}</div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <div className="w-full bg-slate-800 rounded-full h-2 max-w-[4rem]">
                      <div className="bg-red-500 h-2 rounded-full" style={{ width: `${incident.riskScore}%` }}></div>
                    </div>
                    <span className="text-sm text-slate-300">{incident.riskScore}/100</span>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <span className={`px-2 py-1 rounded text-xs font-medium ${
                    incident.severity === 'CRITICAL' ? 'bg-red-500/20 text-red-400' : 'bg-orange-500/20 text-orange-400'
                  }`}>
                    {incident.severity}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <span className="text-sm text-slate-300">{incident.status || 'NEW'}</span>
                </td>
                <td className="px-6 py-4">
                  <button 
                    onClick={() => navigate(`/incidents/${incident.id}`)}
                    className="flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300 font-medium"
                  >
                    Investigate <ArrowRight className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
            {!incidents.length && <tr><td colSpan={6} className="px-6 py-10 text-center text-slate-500">No incidents have been received from the backend yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
