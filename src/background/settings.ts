import type { OptimizerSettings } from '../types/schema';

const SETTINGS_STORAGE_KEY = 'flowosOptimizerSettings';

export const DEFAULT_SETTINGS: OptimizerSettings = {
  autoDiscardEnabled: true,
  idleMinutes: 15,
  discardOnGroupCollapse: true,
};

function normalizeSettings(
  raw?: Partial<OptimizerSettings> | null,
): OptimizerSettings {
  const merged = {
    ...DEFAULT_SETTINGS,
    ...(raw ?? {}),
  };

  const idleMinutes =
    typeof merged.idleMinutes === 'number' && Number.isFinite(merged.idleMinutes)
      ? Math.max(1, merged.idleMinutes)
      : DEFAULT_SETTINGS.idleMinutes;

  return {
    autoDiscardEnabled:
      typeof merged.autoDiscardEnabled === 'boolean'
        ? merged.autoDiscardEnabled
        : DEFAULT_SETTINGS.autoDiscardEnabled,
    idleMinutes,
    discardOnGroupCollapse:
      typeof merged.discardOnGroupCollapse === 'boolean'
        ? merged.discardOnGroupCollapse
        : DEFAULT_SETTINGS.discardOnGroupCollapse,
  };
}

export async function getSettings(): Promise<OptimizerSettings> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
      const raw = stored[SETTINGS_STORAGE_KEY] as
        | Partial<OptimizerSettings>
        | undefined;
      return normalizeSettings(raw);
    }
  } catch {
    // Ignore storage errors outside an extension context
  }

  return { ...DEFAULT_SETTINGS };
}

export async function updateSettings(
  patch: Partial<OptimizerSettings>,
): Promise<OptimizerSettings> {
  const current = await getSettings();
  const definedPatch: Partial<OptimizerSettings> = {};

  if (patch.autoDiscardEnabled !== undefined) {
    definedPatch.autoDiscardEnabled = patch.autoDiscardEnabled;
  }
  if (patch.idleMinutes !== undefined) {
    definedPatch.idleMinutes = patch.idleMinutes;
  }
  if (patch.discardOnGroupCollapse !== undefined) {
    definedPatch.discardOnGroupCollapse = patch.discardOnGroupCollapse;
  }

  const next = normalizeSettings({
    ...current,
    ...definedPatch,
  });

  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
    }
  } catch {
    // Ignore storage errors outside an extension context
  }

  return next;
}
