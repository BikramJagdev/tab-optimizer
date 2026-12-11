import Dexie, { type Table } from 'dexie';
import type { GroupColor, SavedTab, TabGroup } from '../types/schema';

const SEEDED_STORAGE_KEY = 'flowosDefaultGroupSeeded';
const GROUPS_UPDATED_KEY = 'flowosGroupsUpdatedAt';

async function notifyGroupsChanged(): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [GROUPS_UPDATED_KEY]: Date.now() });
    }
  } catch {
    // Ignore storage errors when running outside an extension context (e.g. unit tests or Vite preview)
  }
}

async function markDefaultGroupSeeded(): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({
        [SEEDED_STORAGE_KEY]: true,
        [GROUPS_UPDATED_KEY]: Date.now(),
      });
    }
  } catch {
    // Ignore storage errors outside extension context
  }
}

export class FlowOSDB extends Dexie {
  groups!: Table<TabGroup, string>;
  tabs!: Table<SavedTab, string>;

  constructor() {
    super('flowos-tab-optimizer');

    this.version(1).stores({
      groups: 'id, name, updatedAt',
      tabs: 'id, groupId, url, state, createdAt',
    });

    this.on('populate', (tx) => {
      const now = Date.now();
      const inboxGroup: TabGroup = {
        id: crypto.randomUUID(),
        name: 'Inbox',
        color: 'blue',
        isCollapsed: false,
        createdAt: now,
        updatedAt: now,
      };
      void markDefaultGroupSeeded();
      return tx.table<TabGroup, string>('groups').add(inboxGroup);
    });
  }
}

export const db = new FlowOSDB();

export async function ensureDefaultGroup(): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const stored = await chrome.storage.local.get(SEEDED_STORAGE_KEY);
      if (stored[SEEDED_STORAGE_KEY]) {
        return;
      }
    }
  } catch {
    // Continue to DB check if chrome.storage is unavailable
  }

  const count = await db.groups.count();
  if (count > 0) {
    await markDefaultGroupSeeded();
    return;
  }

  const now = Date.now();
  const inboxGroup: TabGroup = {
    id: crypto.randomUUID(),
    name: 'Inbox',
    color: 'blue',
    isCollapsed: false,
    createdAt: now,
    updatedAt: now,
  };

  await db.groups.add(inboxGroup);
  await markDefaultGroupSeeded();
}

export async function createGroup(
  name: string,
  color: GroupColor = 'blue',
): Promise<TabGroup> {
  const now = Date.now();
  const trimmedName = name.trim() || 'Untitled Group';
  const group: TabGroup = {
    id: crypto.randomUUID(),
    name: trimmedName,
    color,
    isCollapsed: false,
    createdAt: now,
    updatedAt: now,
  };

  await db.groups.add(group);
  await notifyGroupsChanged();
  return group;
}

export async function renameGroup(groupId: string, name: string): Promise<void> {
  const trimmedName = name.trim();
  if (!trimmedName) {
    return;
  }

  await db.groups.update(groupId, {
    name: trimmedName,
    updatedAt: Date.now(),
  });
  await notifyGroupsChanged();
}

export async function toggleGroupCollapsed(
  groupId: string,
  isCollapsed?: boolean,
): Promise<void> {
  await db.transaction('rw', db.groups, async () => {
    const group = await db.groups.get(groupId);
    if (!group) {
      return;
    }

    const nextCollapsed =
      isCollapsed !== undefined ? isCollapsed : !group.isCollapsed;
    await db.groups.update(groupId, {
      isCollapsed: nextCollapsed,
      updatedAt: Date.now(),
    });
  });
}

export async function deleteGroup(groupId: string): Promise<void> {
  await db.transaction('rw', db.groups, db.tabs, async () => {
    await db.tabs.where('groupId').equals(groupId).delete();
    await db.groups.delete(groupId);
  });
  await notifyGroupsChanged();
}

export async function addTabToGroup(
  groupId: string,
  tab: {
    title: string;
    url: string;
    favicon?: string;
    chromeTabId?: number;
    state?: SavedTab['state'];
  },
): Promise<SavedTab> {
  const now = Date.now();
  const savedTab: SavedTab = {
    id: crypto.randomUUID(),
    groupId,
    title: tab.title || tab.url,
    url: tab.url,
    favicon: tab.favicon,
    chromeTabId: tab.chromeTabId,
    state: tab.state ?? 'inactive',
    createdAt: now,
  };

  await db.transaction('rw', db.groups, db.tabs, async () => {
    await db.tabs.add(savedTab);
    await db.groups.update(groupId, { updatedAt: now });
  });

  return savedTab;
}

export async function moveTabToGroup(
  savedTabId: string,
  targetGroupId: string,
): Promise<void> {
  await db.transaction('rw', db.groups, db.tabs, async () => {
    const existing = await db.tabs.get(savedTabId);
    if (!existing || existing.groupId === targetGroupId) {
      return;
    }

    const now = Date.now();
    const sourceGroupId = existing.groupId;

    await db.tabs.update(savedTabId, { groupId: targetGroupId });
    await db.groups.update(sourceGroupId, { updatedAt: now });
    await db.groups.update(targetGroupId, { updatedAt: now });
  });
}

export async function updateTabState(
  savedTabId: string,
  patch: Partial<
    Pick<SavedTab, 'state' | 'chromeTabId' | 'lastOpenedAt' | 'title' | 'favicon'>
  >,
): Promise<void> {
  await db.tabs.update(savedTabId, patch);
}

export async function hardDeleteTab(savedTabId: string): Promise<void> {
  await db.tabs.delete(savedTabId);
}

export async function getGroupsWithTabs(): Promise<
  Array<TabGroup & { tabs: SavedTab[] }>
> {
  return db.transaction('r', db.groups, db.tabs, async () => {
    const [groups, tabs] = await Promise.all([
      db.groups.toArray(),
      db.tabs.toArray(),
    ]);

    groups.sort((a, b) => a.createdAt - b.createdAt);
    tabs.sort((a, b) => a.createdAt - b.createdAt);

    const tabsByGroup = new Map<string, SavedTab[]>();
    for (const tab of tabs) {
      const list = tabsByGroup.get(tab.groupId);
      if (list) {
        list.push(tab);
      } else {
        tabsByGroup.set(tab.groupId, [tab]);
      }
    }

    return groups.map((group) => ({
      ...group,
      tabs: tabsByGroup.get(group.id) ?? [],
    }));
  });
}

export async function exportAllVaultData(): Promise<{
  groups: TabGroup[];
  tabs: SavedTab[];
}> {
  return db.transaction('r', db.groups, db.tabs, async () => {
    const [groups, tabs] = await Promise.all([
      db.groups.toArray(),
      db.tabs.toArray(),
    ]);

    groups.sort((a, b) => a.createdAt - b.createdAt);
    tabs.sort((a, b) => a.createdAt - b.createdAt);

    return { groups, tabs };
  });
}
