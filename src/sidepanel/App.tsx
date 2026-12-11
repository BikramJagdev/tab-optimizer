import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SearchX } from 'lucide-react';
import type {
  BgMessage,
  LiveState,
  LiveTab,
  MigrationResult,
  OptimizerSettings,
} from '../types/schema';
import { GroupList } from './components/GroupList';
import { MigrationBanner } from './components/MigrationBanner';
import { type StatusFilter, TopBar } from './components/TopBar';

interface ToastState {
  message: string;
  isError: boolean;
}

type BgResponse<T> = { ok: true; result: T } | { ok: false; error: string };

const DEFAULT_SETTINGS: OptimizerSettings = {
  autoDiscardEnabled: true,
  idleMinutes: 15,
  discardOnGroupCollapse: true,
};

async function sendBgMessage<T>(msg: BgMessage): Promise<T> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    throw new Error('Chrome runtime messaging is unavailable.');
  }
  const response = (await chrome.runtime.sendMessage(msg)) as
    | BgResponse<T>
    | undefined;
  if (!response) {
    throw new Error('No response from background service worker.');
  }
  if (!response.ok) {
    throw new Error(response.error || 'Background request failed.');
  }
  return response.result;
}

export default function App(): React.ReactElement {
  const [liveState, setLiveState] = useState<LiveState | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const refreshTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  const refreshLiveState = useCallback(async (): Promise<void> => {
    try {
      const nextState = await sendBgMessage<LiveState>({
        type: 'GET_LIVE_STATE',
      });
      setLiveState(nextState);
    } catch {
      // Surface only when initial load fails or user explicitly triggers actions
    }
  }, []);

  useEffect(() => {
    void refreshLiveState();

    const scheduleRefresh = () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = null;
        void refreshLiveState();
      }, 120);
    };

    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.onCreated.addListener(scheduleRefresh);
      chrome.tabs.onRemoved.addListener(scheduleRefresh);
      chrome.tabs.onUpdated.addListener(scheduleRefresh);
      chrome.tabs.onMoved.addListener(scheduleRefresh);
      chrome.tabs.onActivated.addListener(scheduleRefresh);
      chrome.tabs.onAttached.addListener(scheduleRefresh);
      chrome.tabs.onDetached.addListener(scheduleRefresh);
    }

    if (typeof chrome !== 'undefined' && chrome.tabGroups) {
      chrome.tabGroups.onCreated.addListener(scheduleRefresh);
      chrome.tabGroups.onUpdated.addListener(scheduleRefresh);
      chrome.tabGroups.onRemoved.addListener(scheduleRefresh);
      chrome.tabGroups.onMoved.addListener(scheduleRefresh);
    }

    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }

      if (typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.onCreated.removeListener(scheduleRefresh);
        chrome.tabs.onRemoved.removeListener(scheduleRefresh);
        chrome.tabs.onUpdated.removeListener(scheduleRefresh);
        chrome.tabs.onMoved.removeListener(scheduleRefresh);
        chrome.tabs.onActivated.removeListener(scheduleRefresh);
        chrome.tabs.onAttached.removeListener(scheduleRefresh);
        chrome.tabs.onDetached.removeListener(scheduleRefresh);
      }

      if (typeof chrome !== 'undefined' && chrome.tabGroups) {
        chrome.tabGroups.onCreated.removeListener(scheduleRefresh);
        chrome.tabGroups.onUpdated.removeListener(scheduleRefresh);
        chrome.tabGroups.onRemoved.removeListener(scheduleRefresh);
        chrome.tabGroups.onMoved.removeListener(scheduleRefresh);
      }
    };
  }, [refreshLiveState]);

  const { totalCount, sleepingCount, openCount } = useMemo(() => {
    if (!liveState) {
      return { totalCount: 0, sleepingCount: 0, openCount: 0 };
    }

    let sleeping = 0;
    let open = 0;

    const countTabs = (tabs: LiveTab[]) => {
      for (const tab of tabs) {
        if (tab.discarded) {
          sleeping += 1;
        } else {
          open += 1;
        }
      }
    };

    for (const group of liveState.groups) {
      countTabs(group.tabs);
    }
    countTabs(liveState.ungroupedTabs);

    return {
      totalCount: sleeping + open,
      sleepingCount: sleeping,
      openCount: open,
    };
  }, [liveState]);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const isFiltering = trimmedQuery.length > 0 || statusFilter !== 'all';

  const { filteredGroups, filteredUngroupedTabs } = useMemo(() => {
    if (!liveState) {
      return {
        filteredGroups: [],
        filteredUngroupedTabs: [],
      };
    }

    const matchesStatus = (tab: LiveTab): boolean => {
      if (statusFilter === 'open') {
        return !tab.discarded;
      }
      if (statusFilter === 'inactive') {
        return tab.discarded;
      }
      return true;
    };

    const matchesQuery = (tab: LiveTab): boolean => {
      if (!trimmedQuery) {
        return true;
      }
      return (
        tab.title.toLowerCase().includes(trimmedQuery) ||
        tab.url.toLowerCase().includes(trimmedQuery)
      );
    };

    const nextGroups = liveState.groups
      .map((group) => {
        const statusTabs = group.tabs.filter(matchesStatus);
        const groupTitle = (group.title.trim() || 'Untitled Group').toLowerCase();
        const groupMatches =
          trimmedQuery.length > 0 && groupTitle.includes(trimmedQuery);

        if (groupMatches) {
          const matchingTabs = statusTabs.filter(matchesQuery);
          const tabsToShow =
            matchingTabs.length > 0 ? matchingTabs : statusTabs;
          if (statusFilter !== 'all' && tabsToShow.length === 0) {
            return null;
          }
          return { ...group, tabs: tabsToShow };
        }

        const matchingTabs = statusTabs.filter(matchesQuery);
        if (
          (trimmedQuery.length > 0 || statusFilter !== 'all') &&
          matchingTabs.length === 0
        ) {
          return null;
        }

        return { ...group, tabs: matchingTabs };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null);

    const nextUngrouped = liveState.ungroupedTabs.filter(
      (tab) =>
        matchesStatus(tab) &&
        (trimmedQuery.length === 0 ||
          matchesQuery(tab) ||
          'ungrouped tabs'.includes(trimmedQuery)),
    );

    return {
      filteredGroups: nextGroups,
      filteredUngroupedTabs: nextUngrouped,
    };
  }, [liveState, statusFilter, trimmedQuery]);

  const handleFocusTab = useCallback(
    async (tabId: number, windowId: number): Promise<void> => {
      try {
        await sendBgMessage<boolean>({ type: 'FOCUS_TAB', tabId, windowId });
      } catch {
        showNotice('Failed to focus tab.', true);
      }
    },
    [showNotice],
  );

  const handleDiscardGroup = useCallback(
    async (groupId: number): Promise<void> => {
      try {
        const { discardedCount } = await sendBgMessage<{
          discardedCount: number;
        }>({
          type: 'DISCARD_GROUP',
          groupId,
        });
        await refreshLiveState();
        showNotice(
          discardedCount > 0
            ? `Put ${discardedCount} tab${discardedCount === 1 ? '' : 's'} to sleep (0 RAM).`
            : 'No eligible tabs to sleep in this group.',
        );
      } catch {
        showNotice('Failed to sleep tab group.', true);
      }
    },
    [refreshLiveState, showNotice],
  );

  const handleToggleChromeGroupCollapse = useCallback(
    async (groupId: number, collapsed: boolean): Promise<void> => {
      try {
        await chrome.tabGroups.update(groupId, { collapsed });
        await refreshLiveState();
      } catch {
        showNotice('Failed to update Chrome tab group.', true);
      }
    },
    [refreshLiveState, showNotice],
  );

  const handleDiscardIdle = useCallback(async (): Promise<{
    discardedCount: number;
  }> => {
    const result = await sendBgMessage<{ discardedCount: number }>({
      type: 'DISCARD_IDLE',
      forceAll: true,
    });
    await refreshLiveState();
    return result;
  }, [refreshLiveState]);

  const handleUpdateSettings = useCallback(
    async (patch: Partial<OptimizerSettings>): Promise<OptimizerSettings> => {
      const updated = await sendBgMessage<OptimizerSettings>({
        type: 'UPDATE_SETTINGS',
        settings: patch,
      });
      setLiveState((prev) => (prev ? { ...prev, settings: updated } : prev));
      return updated;
    },
    [],
  );

  const handleRestoreVault = useCallback(async (): Promise<MigrationResult> => {
    return sendBgMessage<MigrationResult>({
      type: 'MIGRATE_VAULT_TO_CHROME',
    });
  }, []);

  const hasResults =
    filteredGroups.length > 0 || filteredUngroupedTabs.length > 0;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <TopBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        totalCount={totalCount}
        sleepingCount={sleepingCount}
        openCount={openCount}
        settings={liveState?.settings ?? DEFAULT_SETTINGS}
        onDiscardIdle={handleDiscardIdle}
        onUpdateSettings={handleUpdateSettings}
        onNotify={showNotice}
      />

      <main className="flex-1 space-y-2.5 p-3 pb-12">
        <MigrationBanner
          onRestoreVault={handleRestoreVault}
          onMigrated={refreshLiveState}
          onNotify={showNotice}
        />

        {liveState === null ? (
          <div className="space-y-2.5">
            <div className="h-12 animate-pulse rounded-xl bg-slate-200/70" />
            <div className="h-24 animate-pulse rounded-xl bg-slate-200/60" />
          </div>
        ) : !hasResults ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center">
            <SearchX className="h-7 w-7 text-slate-300" />
            <p className="mt-2 text-[13px] font-medium text-slate-700">
              {isFiltering ? 'No matching tabs or groups' : 'No open tabs found'}
            </p>
            <p className="mt-0.5 text-[11.5px] text-slate-400">
              {isFiltering
                ? 'Try a different keyword or switch the filter back to All.'
                : 'Open a browser tab or restore your legacy groups above.'}
            </p>
          </div>
        ) : (
          <GroupList
            groups={filteredGroups}
            ungroupedTabs={filteredUngroupedTabs}
            forceExpanded={trimmedQuery.length > 0}
            onFocusTab={handleFocusTab}
            onDiscardGroup={handleDiscardGroup}
            onToggleChromeGroupCollapse={handleToggleChromeGroupCollapse}
          />
        )}
      </main>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-3 left-3 right-3 z-40 rounded-lg border px-3 py-2 text-[12px] font-medium shadow-md backdrop-blur-sm ${
            toast.isError
              ? 'border-rose-200 bg-rose-50/95 text-rose-700'
              : 'border-slate-700 bg-slate-900/95 text-white'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
