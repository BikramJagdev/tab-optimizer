import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FolderClosed,
  FolderOpen,
  Layers,
  Moon,
} from 'lucide-react';
import type { LiveGroup, LiveTab } from '../../types/schema';
import { TabRow } from './TabRow';

type ChromeGroupColor = chrome.tabGroups.TabGroup['color'];

const GROUP_COLOR_META: Record<
  ChromeGroupColor,
  { label: string; dotClass: string }
> = {
  grey: { label: 'Grey', dotClass: 'bg-slate-500' },
  blue: { label: 'Blue', dotClass: 'bg-blue-500' },
  red: { label: 'Red', dotClass: 'bg-red-500' },
  yellow: { label: 'Yellow', dotClass: 'bg-amber-400' },
  green: { label: 'Green', dotClass: 'bg-emerald-500' },
  pink: { label: 'Pink', dotClass: 'bg-pink-500' },
  purple: { label: 'Purple', dotClass: 'bg-purple-500' },
  cyan: { label: 'Cyan', dotClass: 'bg-cyan-500' },
  orange: { label: 'Orange', dotClass: 'bg-orange-500' },
};

interface GroupListProps {
  groups: LiveGroup[];
  ungroupedTabs: LiveTab[];
  forceExpanded: boolean;
  onFocusTab: (tabId: number, windowId: number) => void | Promise<void>;
  onDiscardGroup: (groupId: number) => Promise<void>;
  onToggleChromeGroupCollapse: (
    groupId: number,
    collapsed: boolean,
  ) => Promise<void>;
}

export const GroupList: React.FC<GroupListProps> = ({
  groups,
  ungroupedTabs,
  forceExpanded,
  onFocusTab,
  onDiscardGroup,
  onToggleChromeGroupCollapse,
}) => {
  const [localExpandedMap, setLocalExpandedMap] = useState<
    Record<number, boolean>
  >({});
  const [ungroupedExpanded, setUngroupedExpanded] = useState(true);
  const [busyGroupId, setBusyGroupId] = useState<number | null>(null);

  const isGroupExpanded = (group: LiveGroup): boolean => {
    if (forceExpanded) {
      return true;
    }
    const override = localExpandedMap[group.id];
    if (override !== undefined) {
      return override;
    }
    return !group.collapsed;
  };

  const handleToggleLocalExpand = (group: LiveGroup) => {
    if (forceExpanded) {
      return;
    }
    const currentlyExpanded = isGroupExpanded(group);
    setLocalExpandedMap((prev) => ({
      ...prev,
      [group.id]: !currentlyExpanded,
    }));
  };

  const handleSleepGroup = async (
    e: React.MouseEvent,
    groupId: number,
  ): Promise<void> => {
    e.stopPropagation();
    if (busyGroupId !== null) {
      return;
    }
    setBusyGroupId(groupId);
    try {
      await onDiscardGroup(groupId);
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleChromeCollapseToggle = async (
    e: React.MouseEvent,
    group: LiveGroup,
  ): Promise<void> => {
    e.stopPropagation();
    if (busyGroupId !== null) {
      return;
    }
    setBusyGroupId(group.id);
    try {
      await onToggleChromeGroupCollapse(group.id, !group.collapsed);
    } finally {
      setBusyGroupId(null);
    }
  };

  return (
    <div className="space-y-2.5">
      {groups.map((group) => {
        const expanded = isGroupExpanded(group);
        const colorMeta =
          GROUP_COLOR_META[group.color] ?? GROUP_COLOR_META.grey;
        const sleepingCount = group.tabs.filter((t) => t.discarded).length;
        const openCount = group.tabs.length - sleepingCount;
        const isBusy = busyGroupId === group.id;
        const allSleeping =
          group.tabs.length > 0 && sleepingCount === group.tabs.length;

        return (
          <section
            key={group.id}
            className="rounded-xl border border-slate-200/90 bg-white shadow-sm transition-shadow hover:shadow"
          >
            {/* Group Header — clicking toggles local panel preview only */}
            <div
              role="button"
              tabIndex={0}
              aria-expanded={expanded}
              onClick={() => handleToggleLocalExpand(group)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleToggleLocalExpand(group);
                }
              }}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 select-none ${
                forceExpanded ? 'cursor-default' : 'cursor-pointer'
              } ${expanded ? 'border-b border-slate-100' : ''}`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="shrink-0 text-slate-400">
                  {expanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </span>

                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${colorMeta.dotClass}`}
                  title={colorMeta.label}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h2 className="truncate text-[13px] font-semibold text-slate-800">
                      {group.title.trim() || 'Untitled Group'}
                    </h2>
                    <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600">
                      {group.tabs.length}
                    </span>
                    {group.collapsed && (
                      <span
                        title="Collapsed in Chrome tab bar"
                        className="inline-flex shrink-0 items-center rounded bg-slate-100 px-1 py-0.5 text-[9.5px] font-medium text-slate-500"
                      >
                        Collapsed
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[10.5px] leading-none text-slate-500">
                    <span className="font-medium text-emerald-700">
                      {sleepingCount} sleeping
                    </span>
                    <span className="mx-1 text-slate-300">·</span>
                    <span>{openCount} open</span>
                  </p>
                </div>
              </div>

              {/* Group actions (stopPropagation so local expand isn't toggled) */}
              <div
                className="flex shrink-0 items-center gap-1"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={(e) => void handleChromeCollapseToggle(e, group)}
                  title={
                    group.collapsed
                      ? 'Expand group in Chrome tab strip'
                      : 'Collapse group in Chrome tab strip'
                  }
                  aria-label={
                    group.collapsed
                      ? 'Expand group in Chrome'
                      : 'Collapse group in Chrome'
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                >
                  {group.collapsed ? (
                    <FolderOpen className="h-3.5 w-3.5" />
                  ) : (
                    <FolderClosed className="h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={isBusy || allSleeping || group.tabs.length === 0}
                  onClick={(e) => void handleSleepGroup(e, group.id)}
                  title={
                    allSleeping
                      ? 'All tabs in this group are already sleeping'
                      : 'Discard all eligible tabs in this group to free RAM'
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Moon className="h-3 w-3" />
                  <span>Sleep Group</span>
                </button>
              </div>
            </div>

            {expanded && (
              <div className="p-1.5">
                {group.tabs.length === 0 ? (
                  <p className="px-2 py-2.5 text-center text-[11.5px] text-slate-400">
                    No matching tabs in this group.
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {group.tabs.map((tab) => (
                      <TabRow key={tab.id} tab={tab} onFocusTab={onFocusTab} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}

      {/* Ungrouped Tabs */}
      {ungroupedTabs.length > 0 && (
        <section className="rounded-xl border border-slate-200/90 bg-white shadow-sm">
          <div
            role="button"
            tabIndex={0}
            aria-expanded={forceExpanded || ungroupedExpanded}
            onClick={() => {
              if (!forceExpanded) {
                setUngroupedExpanded((prev) => !prev);
              }
            }}
            onKeyDown={(e) => {
              if (!forceExpanded && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                setUngroupedExpanded((prev) => !prev);
              }
            }}
            className={`flex items-center justify-between gap-2 px-3 py-2.5 select-none ${
              forceExpanded ? 'cursor-default' : 'cursor-pointer'
            } ${
              forceExpanded || ungroupedExpanded
                ? 'border-b border-slate-100'
                : ''
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="shrink-0 text-slate-400">
                {forceExpanded || ungroupedExpanded ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </span>

              <Layers className="h-3.5 w-3.5 shrink-0 text-slate-400" />

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate text-[13px] font-semibold text-slate-800">
                    Ungrouped Tabs
                  </h2>
                  <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600">
                    {ungroupedTabs.length}
                  </span>
                </div>
                <p className="mt-0.5 text-[10.5px] leading-none text-slate-500">
                  <span className="font-medium text-emerald-700">
                    {ungroupedTabs.filter((t) => t.discarded).length} sleeping
                  </span>
                  <span className="mx-1 text-slate-300">·</span>
                  <span>
                    {ungroupedTabs.filter((t) => !t.discarded).length} open
                  </span>
                </p>
              </div>
            </div>
          </div>

          {(forceExpanded || ungroupedExpanded) && (
            <div className="space-y-0.5 p-1.5">
              {ungroupedTabs.map((tab) => (
                <TabRow key={tab.id} tab={tab} onFocusTab={onFocusTab} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
