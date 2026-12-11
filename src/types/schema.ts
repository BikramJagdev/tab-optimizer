export type GroupColor =
  | 'blue'
  | 'red'
  | 'yellow'
  | 'green'
  | 'pink'
  | 'purple'
  | 'cyan'
  | 'orange'
  | 'grey';

export interface TabGroup {
  id: string;
  name: string;
  color: GroupColor;
  isCollapsed: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SavedTab {
  id: string;
  groupId: string;
  title: string;
  url: string;
  favicon?: string;
  chromeTabId?: number;
  state: 'inactive' | 'open' | 'discarded';
  createdAt: number;
  lastOpenedAt?: number;
}

export interface LiveTab {
  id: number;
  windowId: number;
  groupId: number;
  title: string;
  url: string;
  favIconUrl?: string;
  active: boolean;
  pinned: boolean;
  audible: boolean;
  discarded: boolean;
  lastAccessed?: number;
}

export interface LiveGroup {
  id: number;
  windowId: number;
  title: string;
  color: chrome.tabGroups.TabGroup['color'];
  collapsed: boolean;
  tabs: LiveTab[];
}

export interface OptimizerSettings {
  autoDiscardEnabled: boolean;
  idleMinutes: number;
  discardOnGroupCollapse: boolean;
}

export interface LiveState {
  groups: LiveGroup[];
  ungroupedTabs: LiveTab[];
  settings: OptimizerSettings;
}

export interface MigrationResult {
  groupsRestored: number;
  tabsRestored: number;
}

export type BgMessage =
  | { type: 'GET_LIVE_STATE' }
  | { type: 'DISCARD_IDLE'; forceAll?: boolean }
  | { type: 'DISCARD_GROUP'; groupId: number }
  | { type: 'FOCUS_TAB'; tabId: number; windowId: number }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<OptimizerSettings> }
  | { type: 'MIGRATE_VAULT_TO_CHROME' };
