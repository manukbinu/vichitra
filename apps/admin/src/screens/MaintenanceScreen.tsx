import { DatabaseBackup, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { DOC_KINDS, nowIstIso } from '@vichitra/shared';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Notice } from '@/components/ui/misc';
import { loadDoc } from '@/data/docs';
import { useServices } from '@/data/services';
import { downloadBlob, errorMessage } from '@/lib/utils';

/** "Download backup" (all three content files in one JSON) and "Refresh website now". */
export function MaintenanceScreen() {
  const { store, publisher, config } = useServices();
  const [busy, setBusy] = useState<'backup' | 'refresh' | null>(null);

  const backup = async () => {
    setBusy('backup');
    try {
      // Read fresh from storage (not the cache) so the backup is exactly what is live.
      const docs = await Promise.all(
        DOC_KINDS.map(async (kind) => [kind, (await loadDoc(store, kind))?.data ?? null] as const),
      );
      const stamp = nowIstIso();
      const file = {
        kind: 'vichitra-ink-backup',
        exportedAt: stamp,
        siteUrl: config.siteUrl,
        ...Object.fromEntries(docs),
      };
      downloadBlob(
        new Blob([`${JSON.stringify(file, null, 2)}\n`], { type: 'application/json' }),
        `vichitra-ink-backup-${stamp.slice(0, 16).replace(/[T:]/g, '-')}.json`,
      );
      toast.success('Backup downloaded. Keep it somewhere safe (for example Google Drive).');
    } catch (e) {
      toast.error(`Backup failed: ${errorMessage(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const refresh = async () => {
    setBusy('refresh');
    const ok = await publisher.refreshNow();
    setBusy(null);
    if (ok) toast.success('Done — the website will show the latest content within a few seconds.');
    else toast.error('Could not refresh right now. Changes still appear within about a minute.');
  };

  return (
    <>
      <PageHeader title="Backup & refresh" description="Tools you’ll rarely need." />
      <div className="space-y-4">
        <Card>
          <CardHeader
            title="Download backup"
            description="Saves all website text, gallery details and posts as one file. Photos are not included (they stay safely in storage)."
          />
          <Button variant="primary" loading={busy === 'backup'} onClick={() => void backup()}>
            {busy === 'backup' ? null : <DatabaseBackup aria-hidden />} Download backup
          </Button>
        </Card>
        <Card>
          <CardHeader
            title="Refresh website now"
            description="Every save already does this. Use it only if a change isn’t showing on the website after a minute."
          />
          <Button loading={busy === 'refresh'} onClick={() => void refresh()}>
            {busy === 'refresh' ? null : <RefreshCw aria-hidden />} Refresh website now
          </Button>
        </Card>
        <Notice tone="info">
          Older versions of every file are kept for 90 days. If something goes badly wrong, your
          developer can restore them.
        </Notice>
      </div>
    </>
  );
}
