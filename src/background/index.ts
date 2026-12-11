import type { BgMessage } from '../types/schema';
import { migrateVaultToChrome } from './migrator';
import { getSettings, updateSettings } from './settings';
import {
  discardGroupTabs,
  discardIdleTabs,
  focusTab,
  getLiveState,
} from './tabEngine';

const IDLE_SWEEP_ALARM_NAME = 'sweep-idle-tabs';
const LEGACY_ALARM_NAME = 'flowos-auto-discard';
const IDLE_SWEEP_PERIOD_MINUTES = 5;

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(console.error);

function syncIdleSweepAlarm(): void {
  void chrome.alarms.clear(LEGACY_ALARM_NAME).catch(console.error);
  void chrome.alarms.create(IDLE_SWEEP_ALARM_NAME, {
    periodInMinutes: IDLE_SWEEP_PERIOD_MINUTES,
  });
}

function isBgMessage(value: unknown): value is BgMessage {
  if (typeof value !== 'object' || value === null || !('type' in value)) {
    return false;
  }
  const type = (value as { type: unknown }).type;
  return (
    type === 'GET_LIVE_STATE' ||
    type === 'DISCARD_IDLE' ||
    type === 'DISCARD_GROUP' ||
    type === 'FOCUS_TAB' ||
    type === 'UPDATE_SETTINGS' ||
    type === 'MIGRATE_VAULT_TO_CHROME'
  );
}

async function handleBgMessage(message: BgMessage): Promise<unknown> {
  switch (message.type) {
    case 'GET_LIVE_STATE':
      return getLiveState();
    case 'DISCARD_IDLE':
      return discardIdleTabs(message.forceAll);
    case 'DISCARD_GROUP':
      return discardGroupTabs(message.groupId);
    case 'FOCUS_TAB':
      await focusTab(message.tabId, message.windowId);
      return true;
    case 'UPDATE_SETTINGS':
      return updateSettings(message.settings);
    case 'MIGRATE_VAULT_TO_CHROME':
      return migrateVaultToChrome();
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(console.error);
  syncIdleSweepAlarm();
});

chrome.runtime.onStartup.addListener(() => {
  syncIdleSweepAlarm();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === IDLE_SWEEP_ALARM_NAME) {
    void discardIdleTabs(false).catch(console.error);
  }
});

chrome.tabGroups.onUpdated.addListener((group) => {
  if (group.collapsed !== true) {
    return;
  }

  void getSettings()
    .then((settings) => {
      if (settings.discardOnGroupCollapse && group.collapsed === true) {
        return discardGroupTabs(group.id);
      }
      return undefined;
    })
    .catch(console.error);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!isBgMessage(message)) {
    return false;
  }

  void handleBgMessage(message)
    .then((result) => sendResponse({ ok: true, result }))
    .catch((error: unknown) => {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      sendResponse({ ok: false, error: errorMessage });
    });

  return true;
});
