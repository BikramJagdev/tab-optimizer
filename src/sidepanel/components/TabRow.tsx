import React, { useEffect, useState } from 'react';
import { Globe, Pin, Volume2 } from 'lucide-react';
import type { LiveTab } from '../../types/schema';

interface TabRowProps {
  tab: LiveTab;
  onFocusTab: (tabId: number, windowId: number) => void | Promise<void>;
}

function extractDomain(rawUrl: string): string {
  if (!rawUrl) {
    return 'New Tab';
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname) {
      return parsed.hostname.replace(/^www\./, '');
    }
    return parsed.protocol.replace(/:$/, '') || rawUrl;
  } catch {
    return rawUrl;
  }
}

export const TabRow: React.FC<TabRowProps> = ({ tab, onFocusTab }) => {
  const [faviconFailed, setFaviconFailed] = useState(false);

  useEffect(() => {
    setFaviconFailed(false);
  }, [tab.favIconUrl]);

  const domain = extractDomain(tab.url);

  const handleActivate = () => {
    void onFocusTab(tab.id, tab.windowId);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleActivate();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleActivate}
      onKeyDown={handleKeyDown}
      title={`${tab.title || domain}\n${tab.url}`}
      className={`group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
        tab.active
          ? 'bg-blue-50/80 hover:bg-blue-100/70'
          : 'hover:bg-slate-100/90'
      }`}
    >
      {/* Left: Favicon + Title + Domain */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white shadow-sm ring-1 ring-slate-200/80">
          {tab.favIconUrl && !faviconFailed ? (
            <img
              src={tab.favIconUrl}
              alt=""
              className={`h-4 w-4 object-contain ${tab.discarded ? 'opacity-70' : ''}`}
              loading="lazy"
              onError={() => setFaviconFailed(true)}
            />
          ) : (
            <Globe className="h-3.5 w-3.5 text-slate-400" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span
              className={`truncate text-[12.5px] font-medium leading-tight ${
                tab.discarded ? 'text-slate-600' : 'text-slate-800'
              }`}
            >
              {tab.title || domain}
            </span>
          </div>

          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-none text-slate-500">
            <span className="truncate">{domain}</span>
          </div>
        </div>
      </div>

      {/* Right: Subtle state indicators + Sleeping/Open status pill */}
      <div className="flex shrink-0 items-center gap-1">
        {tab.pinned && (
          <span
            title="Pinned tab"
            aria-label="Pinned tab"
            className="flex h-5 w-5 items-center justify-center rounded text-slate-400"
          >
            <Pin className="h-3 w-3" />
          </span>
        )}

        {tab.audible && (
          <span
            title="Playing audio"
            aria-label="Playing audio"
            className="flex h-5 w-5 items-center justify-center rounded text-indigo-500"
          >
            <Volume2 className="h-3.5 w-3.5" />
          </span>
        )}

        {tab.active && (
          <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-blue-700">
            Active
          </span>
        )}

        <span
          title={
            tab.discarded
              ? 'Sleeping in 0-RAM discarded state'
              : 'Open and loaded in RAM'
          }
          className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none ${
            tab.discarded
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-slate-200 bg-slate-100 text-slate-600'
          }`}
        >
          {tab.discarded ? 'Sleeping' : 'Open'}
        </span>
      </div>
    </div>
  );
};
