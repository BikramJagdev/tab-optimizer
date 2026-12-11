import React, { useEffect, useState } from 'react';
import {
  ArchiveRestore,
  CheckCircle2,
  Download,
  Loader2,
  X,
} from 'lucide-react';
import { exportAllVaultData } from '../../db';
import type { MigrationResult, SavedTab, TabGroup } from '../../types/schema';

interface VaultSnapshot {
  groups: TabGroup[];
  tabs: SavedTab[];
}

interface MigrationBannerProps {
  onRestoreVault: () => Promise<MigrationResult>;
  onMigrated: () => Promise<void>;
  onNotify?: (message: string, isError?: boolean) => void;
}

export const MigrationBanner: React.FC<MigrationBannerProps> = ({
  onRestoreVault,
  onMigrated,
  onNotify,
}) => {
  const [vault, setVault] = useState<VaultSnapshot | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreResult, setRestoreResult] = useState<MigrationResult | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void exportAllVaultData()
      .then((data) => {
        if (!cancelled) {
          setVault(data);
        }
      })
      .catch(() => {
        // Ignore legacy DB read errors so live panel stays usable
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (dismissed || !vault || vault.tabs.length === 0) {
    return null;
  }

  const handleExportJson = () => {
    try {
      const payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          groups: vault.groups,
          tabs: vault.tabs,
        },
        null,
        2,
      );
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'flowos-tabs-backup.json';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      onNotify?.('Exported legacy vault backup (flowos-tabs-backup.json).');
    } catch {
      setErrorMessage('Failed to export JSON backup.');
      onNotify?.('Failed to export JSON backup.', true);
    }
  };

  const handleRestore = async () => {
    if (isRestoring) {
      return;
    }

    setErrorMessage(null);
    setIsRestoring(true);
    try {
      const result = await onRestoreVault();
      setRestoreResult(result);
      await onMigrated();
      onNotify?.(
        `Restored ${result.groupsRestored} groups and ${result.tabsRestored} tabs in collapsed 0-RAM mode.`,
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to restore legacy tabs to Chrome groups.';
      setErrorMessage(message);
      onNotify?.(message, true);
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <section
      aria-label="Legacy vault migration"
      className="rounded-xl border border-amber-200/90 bg-amber-50/80 p-3 shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-amber-950">
            Found {vault.tabs.length} parked tab
            {vault.tabs.length === 1 ? '' : 's'} in {vault.groups.length} legacy
            group{vault.groups.length === 1 ? '' : 's'}
          </p>
          <p className="mt-0.5 text-[11px] leading-snug text-amber-800/90">
            Export a JSON backup or restore them into native collapsed Chrome
            Tab Groups at 0 RAM.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          title="Hide banner for now"
          aria-label="Dismiss migration banner"
          className="shrink-0 rounded-md p-1 text-amber-700/70 hover:bg-amber-200/60 hover:text-amber-950"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {restoreResult && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11.5px] font-medium text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span>
            Restored {restoreResult.groupsRestored} group
            {restoreResult.groupsRestored === 1 ? '' : 's'} and{' '}
            {restoreResult.tabsRestored} tab
            {restoreResult.tabsRestored === 1 ? '' : 's'} in collapsed 0-RAM mode
          </span>
        </div>
      )}

      {errorMessage && (
        <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700">
          {errorMessage}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleExportJson}
          disabled={isRestoring}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/90 bg-white px-2.5 py-1 text-[11.5px] font-medium text-amber-900 hover:bg-amber-100/60 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5 text-amber-700" />
          <span>Export JSON Backup</span>
        </button>

        <button
          type="button"
          onClick={() => void handleRestore()}
          disabled={isRestoring}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
        >
          {isRestoring ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Restoring (0-RAM batches)...</span>
            </>
          ) : (
            <>
              <ArchiveRestore className="h-3.5 w-3.5" />
              <span>Restore to Chrome Groups (0 RAM)</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
};
