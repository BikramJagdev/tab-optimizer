import { exportAllVaultData } from '../db';
import type { MigrationResult, SavedTab } from '../types/schema';

const CHUNK_SIZE = 5;
const CHUNK_SETTLE_DELAY_MS = 400;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function resolveTargetWindowId(): Promise<number | undefined> {
  try {
    const lastWindow = await chrome.windows.getLastFocused();
    if (lastWindow.id !== undefined && lastWindow.type === 'normal') {
      return lastWindow.id;
    }
  } catch {
    // Fallback to Chrome's default window selection when creating tabs
  }
  return undefined;
}

/**
 * Restores legacy IndexedDB vault groups and tabs into collapsed native Chrome Tab Groups
 * in throttled chunks, discarding each batch immediately to keep RAM usage near zero.
 * Never modifies or deletes IndexedDB records.
 */
export async function migrateVaultToChrome(): Promise<MigrationResult> {
  const { groups, tabs } = await exportAllVaultData();

  const tabsByGroupId = new Map<string, SavedTab[]>();
  for (const tab of tabs) {
    const existing = tabsByGroupId.get(tab.groupId);
    if (existing) {
      existing.push(tab);
    } else {
      tabsByGroupId.set(tab.groupId, [tab]);
    }
  }

  const targetWindowId = await resolveTargetWindowId();

  let groupsRestored = 0;
  let tabsRestored = 0;

  for (const group of groups) {
    const groupTabs = tabsByGroupId.get(group.id) ?? [];
    if (groupTabs.length === 0) {
      continue;
    }

    const groupTabIds: number[] = [];

    for (let i = 0; i < groupTabs.length; i += CHUNK_SIZE) {
      const chunk = groupTabs.slice(i, i + CHUNK_SIZE);
      const createdIds: number[] = [];

      for (const savedTab of chunk) {
        if (!savedTab.url) {
          continue;
        }

        try {
          const created = await chrome.tabs.create({
            url: savedTab.url,
            active: false,
            ...(targetWindowId !== undefined ? { windowId: targetWindowId } : {}),
          });
          if (created.id !== undefined) {
            createdIds.push(created.id);
          }
        } catch {
          // Skip tabs that fail to create (e.g., invalid/restricted URLs)
        }
      }

      if (createdIds.length === 0) {
        continue;
      }

      await delay(CHUNK_SETTLE_DELAY_MS);

      for (const createdId of createdIds) {
        let finalId = createdId;
        try {
          const discarded = await chrome.tabs.discard(createdId);
          finalId = discarded?.id ?? createdId;
        } catch {
          // Some internal URLs cannot be discarded; keep the created tab ID
        }
        groupTabIds.push(finalId);
      }
    }

    if (groupTabIds.length > 0) {
      try {
        const nativeGroupId = await chrome.tabs.group({
          tabIds: groupTabIds as [number, ...number[]],
        });
        await chrome.tabGroups.update(nativeGroupId, {
          title: group.name,
          color: group.color as chrome.tabGroups.TabGroup['color'],
          collapsed: true,
        });
        groupsRestored += 1;
        tabsRestored += groupTabIds.length;
      } catch (error) {
        console.error(`Failed to group restored tabs for "${group.name}":`, error);
      }
    }
  }

  return { groupsRestored, tabsRestored };
}
