import React, { useEffect, useState } from 'react';
import { Moon, Search, Settings, Sparkles, X } from 'lucide-react';
import type { OptimizerSettings } from '../../types/schema';

export type StatusFilter = 'all' | 'open' | 'inactive';

interface TopBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (filter: StatusFilter) => void;
  totalCount: number;
  sleepingCount: number;
  openCount: number;
  settings: OptimizerSettings;
  onDiscardIdle: () => Promise<{ discardedCount: number }>;
  onUpdateSettings: (
    patch: Partial<OptimizerSettings>,
  ) => Promise<OptimizerSettings>;
  onNotify?: (message: string, isError?: boolean) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  totalCount,
  sleepingCount,
  openCount,
  settings,
  onDiscardIdle,
  onUpdateSettings,
  onNotify,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [idleMinutesDraft, setIdleMinutesDraft] = useState(
    String(settings.idleMinutes),
  );
  const [busyDiscard, setBusyDiscard] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setIdleMinutesDraft(String(settings.idleMinutes));
  }, [settings.idleMinutes]);

  const handleDiscardIdleClick = async () => {
    if (busyDiscard) {
      return;
    }
    setBusyDiscard(true);
    try {
      const { discardedCount } = await onDiscardIdle();
      onNotify?.(
        discardedCount > 0
          ? `Put ${discardedCount} idle tab${discardedCount === 1 ? '' : 's'} to sleep (0 RAM).`
          : 'No eligible idle tabs to sleep.',
      );
    } catch {
      onNotify?.('Failed to discard idle tabs.', true);
    } finally {
      setBusyDiscard(false);
    }
  };

  const applySettingsPatch = async (patch: Partial<OptimizerSettings>) => {
    setSavingSettings(true);
    try {
      await onUpdateSettings(patch);
    } catch {
      onNotify?.('Failed to update optimizer settings.', true);
    } finally {
      setSavingSettings(false);
    }
  };

  const commitIdleMinutes = () => {
    const parsed = Number.parseInt(idleMinutesDraft, 10);
    const clamped = Number.isFinite(parsed) ? Math.max(1, parsed) : 15;
    setIdleMinutesDraft(String(clamped));
    if (clamped !== settings.idleMinutes) {
      void applySettingsPatch({ idleMinutes: clamped });
    }
  };

  const filterOptions: Array<{
    key: StatusFilter;
    label: string;
    count: number;
  }> = [
    { key: 'all', label: 'All', count: totalCount },
    { key: 'open', label: 'Open', count: openCount },
    { key: 'inactive', label: 'Inactive', count: sleepingCount },
  ];

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 px-3 pt-3 pb-2.5 backdrop-blur-md">
      {/* Header Title + Live RAM Badge + Settings Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <h1 className="truncate text-sm font-bold tracking-tight text-slate-900">
            FlowOS
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span
            title="Discarded Chrome tabs using 0 RAM"
            className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {sleepingCount} Sleeping (0 RAM)
          </span>

          <span
            title="Tabs currently loaded in RAM"
            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-600"
          >
            {openCount} Open
          </span>

          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-expanded={settingsOpen}
            aria-label="Optimizer settings"
            title="Auto-sleep settings"
            className={`flex h-6 w-6 items-center justify-center rounded-full border transition-colors ${
              settingsOpen
                ? 'border-blue-400 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Instant Search Input */}
      <div className="relative mt-2.5">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search groups, tab titles, or URLs..."
          aria-label="Search groups, tab titles, or URLs"
          className="w-full rounded-lg border border-slate-200 bg-slate-50/80 py-1.5 pl-8 pr-7 text-[12.5px] text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Filter Pills + Discard Idle Action */}
      <div className="mt-2 flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filter tabs by memory state"
          className="flex items-center gap-1"
        >
          {filterOptions.map((option) => {
            const isSelected = statusFilter === option.key;
            return (
              <button
                key={option.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onStatusFilterChange(option.key)}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  isSelected
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>{option.label}</span>
                <span
                  className={`rounded-full px-1 text-[10px] ${
                    isSelected
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {option.count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={busyDiscard}
          onClick={() => void handleDiscardIdleClick()}
          title="Discard all eligible non-active tabs right now to save RAM"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 disabled:opacity-50"
        >
          <Moon className="h-3 w-3" />
          <span>{busyDiscard ? 'Sleeping...' : 'Discard Idle'}</span>
        </button>
      </div>

      {/* Compact Settings Popover Panel */}
      {settingsOpen && (
        <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/95 p-2.5 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-slate-800">
              Auto-Sleep Optimizer Settings
            </span>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              aria-label="Close settings"
              className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2 text-[11.5px] text-slate-700">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span>Auto-discard idle tabs</span>
              <input
                type="checkbox"
                checked={settings.autoDiscardEnabled}
                disabled={savingSettings}
                onChange={(e) =>
                  void applySettingsPatch({
                    autoDiscardEnabled: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>

            <label className="flex items-center justify-between gap-2">
              <span>Idle threshold (minutes)</span>
              <input
                type="number"
                min={1}
                max={1440}
                value={idleMinutesDraft}
                disabled={savingSettings || !settings.autoDiscardEnabled}
                onChange={(e) => setIdleMinutesDraft(e.target.value)}
                onBlur={commitIdleMinutes}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitIdleMinutes();
                  }
                }}
                className="w-16 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-right text-[11.5px] text-slate-800 focus:border-blue-400 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span>Sleep tabs when group collapses</span>
              <input
                type="checkbox"
                checked={settings.discardOnGroupCollapse}
                disabled={savingSettings}
                onChange={(e) =>
                  void applySettingsPatch({
                    discardOnGroupCollapse: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>
          </div>
        </div>
      )}
    </header>
  );
};
