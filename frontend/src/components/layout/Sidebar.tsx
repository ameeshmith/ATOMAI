import React from 'react';
import {
  ArrowLeft,
  Database,
  FileText,
  History,
  Plus,
  Settings,
} from 'lucide-react';
import type { SettingsStatus } from '../../types';

export type AppSection = 'overview' | 'datasets' | 'analyses' | 'reports' | 'settings';

interface SidebarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onNewAnalysis: () => void;
  onBackToLanding: () => void;
  settings: SettingsStatus | null;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  onNewAnalysis,
  onBackToLanding,
  settings,
}) => {
  const navItems: { id: AppSection; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'New Analysis', icon: Plus },
    { id: 'analyses', label: 'Recent Analyses', icon: History },
    { id: 'datasets', label: 'My Datasets', icon: Database },
    { id: 'reports', label: 'Reports', icon: FileText },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <aside className="flex h-screen w-56 shrink-0 flex-col border-r border-white/[0.07] bg-black/30 backdrop-blur-xl">
      <div className="flex h-14 items-center justify-between border-b border-white/[0.07] px-4">
        <button
          type="button"
          onClick={onBackToLanding}
          className="font-mono text-sm font-medium tracking-tight text-white transition hover:opacity-75"
        >
          AtomAI
        </button>
        <button
          type="button"
          onClick={onBackToLanding}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.08] bg-zinc-900/60 text-zinc-400 transition hover:border-white/20 hover:text-white"
          title="Back to Intro"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 px-2.5 py-3">
        {navItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'overview') {
                  onNewAnalysis();
                } else {
                  onSelectSection(item.id);
                }
              }}
              className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                isActive
                  ? 'bg-white/10 text-white'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
              }`}
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/[0.07] px-3.5 py-3">
        <div className="flex items-center justify-between font-mono text-[10px]">
          <span className="text-zinc-500">engine</span>
          <span className={settings?.is_demo_mode ? 'text-amber-400' : 'text-[#D4FF3F]'}>
            {settings?.is_demo_mode ? 'demo' : settings?.active_provider}
          </span>
        </div>
        <div className="mt-1 truncate font-mono text-[11px] text-zinc-300">
          {settings?.model_name || 'Atom Deterministic Engine'}
        </div>
      </div>
    </aside>
  );
};
