import React from 'react';
import { NavLink } from 'react-router-dom';
import { Shield, LayoutDashboard, AlertOctagon, Activity, Server, Target, Brain, Settings } from 'lucide-react';
import clsx from 'clsx';

const navItems = [
  { name: 'Overview', path: '/', icon: LayoutDashboard },
  { name: 'Incidents', path: '/incidents', icon: AlertOctagon },
  { name: 'Attack Stories', path: '/stories', icon: Shield },
  { name: 'Alerts', path: '/alerts', icon: Activity },
  { name: 'Endpoints', path: '/endpoints', icon: Server },
  { name: 'MITRE ATT&CK', path: '/mitre', icon: Target },
  { name: 'AI Analyst', path: '/ai-analyst', icon: Brain },
  { name: 'Settings', path: '/settings', icon: Settings },
];

export default function Sidebar() {
  return (
    <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col">
      <div className="p-6 flex items-center gap-3 border-b border-slate-800">
        <Shield className="text-blue-500 w-8 h-8" />
        <div>
          <h1 className="font-bold text-white tracking-wide leading-tight">SOC</h1>
          <p className="text-xs text-slate-400">Attack Intelligence</p>
        </div>
      </div>
      <nav className="flex-1 p-4 space-y-1">
        {navItems.map((item) => (
          <NavLink
            key={item.name}
            to={item.path}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2 rounded-md transition-colors text-sm font-medium',
                isActive
                  ? 'bg-blue-900/40 text-blue-400'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              )
            }
          >
            <item.icon className="w-4 h-4" />
            {item.name}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
