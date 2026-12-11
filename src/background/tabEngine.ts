import type { LiveGroup, LiveState, LiveTab } from '../types/schema';
import { getSettings } from './settings';

/**
 * Determines whether a live Chrome tab is safe and eligible to be discarded.
 */
export function isEligibleForDiscard(tab: chrome.tabs.Tab): boolean {
  if (
    !tab.id ||
    tab.active ||
    tab.pinned ||
    tab.audible ||
    tab.discarded ||
    tab.autoDiscardable === false ||
    !tab.url?.startsWith('http')
  ) {
    return false;
  }
  return true;
}

async function discardEligibleTabs(
  tabs: chrome.tabs.Tab[],
): Promise<{ discardedCount: number }> {
  let discardedCount = 0;

  for (const tab of tabs) {
    if (!isEligibleForDiscard(tab) || tab.id === undefined) {
      continue;
    }

    try {
      await chrome.tabs.discard(tab.id);
      discardedCount += 1;
    } catch {
      // Ignore tabs that Chrome refuses to discard
    }
  }

  return { discardedCount };
}

/**
 * Discards eligible idle tabs across all windows, or all eligible inactive tabs when forceAll is true.
 */
export async function discardIdleTabs(
  forceAll?: boolean,
): Promise<{ discardedCount: number }> {
  const settings = await getSettings();
  if (!forceAll && !settings.autoDiscardEnabled) {
    return { discardedCount: 0 };
  }

  const allTabs = await chrome.tabs.query({});
  const now = Date.now();
  const minIdleMs = settings.idleMinutes * 60 * 1000;

  const eligible = allTabs.filter((tab) => {
    if (!isEligibleForDiscard(tab)) {
      return false;
    }
    if (!forceAll) {
      return now - (tab.lastAccessed ?? now) >= minIdleMs;
    }
    return true;
  });

  return discardEligibleTabs(eligible);
}

/**
 * Discards all eligible tabs within a specific native Chrome Tab Group.
 */
export async function discardGroupTabs(
  groupId: number,
): Promise<{ discardedCount: number }> {
  const groupTabs = await chrome.tabs.query({ groupId });
  return discardEligibleTabs(groupTabs);
}

/**
 * Focuses a window and activates a specific Chrome tab inside it.
 */
export async function focusTab(tabId: number, windowId: number): Promise<void> {
  await chrome.windows.update(windowId, { focused: true });
  await chrome.tabs.update(tabId, { active: true });
}

function toLiveTab(tab: chrome.tabs.Tab & { id: number }): LiveTab {
  return {
    id: tab.id,
    windowId: tab.windowId,
    groupId: tab.groupId,
    title: tab.title || tab.url || 'Untitled Tab',
    url: tab.url || tab.pendingUrl || '',
    favIconUrl: tab.favIconUrl,
    active: Boolean(tab.active),
    pinned: Boolean(tab.pinned),
    audible: Boolean(tab.audible),
    discarded: Boolean(tab.discarded),
    lastAccessed: tab.lastAccessed,
  };
}

/**
 * Reads live native Chrome Tab Groups, live tabs, and optimizer settings.
 */
export async function getLiveState(): Promise<LiveState> {
  const [chromeGroups, allTabs, settings] = await Promise.all([
    chrome.tabGroups.query({}),
    chrome.tabs.query({}),
    getSettings(),
  ]);

  const sortedValidTabs = allTabs
    .filter((tab): tab is chrome.tabs.Tab & { id: number } => tab.id !== undefined)
    .sort((a, b) => a.index - b.index);

  const tabsByGroupId = new Map<number, LiveTab[]>();
  const ungroupedTabs: LiveTab[] = [];

  for (const tab of sortedValidTabs) {
    const liveTab = toLiveTab(tab);
    if (
      tab.groupId === chrome.tabGroups.TAB_GROUP_ID_NONE ||
      tab.groupId === -1
    ) {
      ungroupedTabs.push(liveTab);
      continue;
    }

    const groupList = tabsByGroupId.get(tab.groupId);
    if (groupList) {
      groupList.push(liveTab);
    } else {
      tabsByGroupId.set(tab.groupId, [liveTab]);
    }
  }

  const groups: LiveGroup[] = chromeGroups.map((cg) => ({
    id: cg.id,
    windowId: cg.windowId,
    title: cg.title ?? '',
    color: cg.color,
    collapsed: cg.collapsed,
    tabs: tabsByGroupId.get(cg.id) ?? [],
  }));

  return {
    groups,
    ungroupedTabs,
    settings,
  };
}
