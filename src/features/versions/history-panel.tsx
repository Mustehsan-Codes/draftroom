'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { api, messageOf } from '@/lib/api';
import { formatFull } from '@/lib/format';
import type { VersionDetail, VersionSummary } from '@/shared/contracts';
import { documentExtensions } from '@/shared/editor-schema';

function describe({ kind, label, restoredFrom }: VersionSummary): string {
  switch (kind) {
    case 'manual': return label ?? 'Saved version';
    case 'restored': return `Restored from version ${restoredFrom}`;
    case 'imported': return 'Imported file';
    case 'auto': return 'Automatic save point';
  }
}

interface HistoryPanelProps {
  documentId: string;
  canRestore: boolean;
  /** Sends any edits still waiting, so a new version includes them. */
  beforeSave: () => Promise<void>;
}

export function HistoryPanel({ documentId, canRestore, beforeSave }: HistoryPanelProps) {
  const client = useQueryClient();
  const [opened, setOpened] = useState<VersionSummary | null>(null);
  const [saving, setSaving] = useState(false);
  const versions = useQuery({
    queryKey: ['document', documentId, 'versions'],
    queryFn: () => api<VersionSummary[]>(`/api/documents/${documentId}/versions`),
  });

  const save = async () => {
    setSaving(true);
    try {
      await beforeSave();
      const { number } = await api<{ number: number }>(`/api/documents/${documentId}/versions`, { json: {} });
      toast.success(`Saved version ${number}`);
      await client.invalidateQueries({ queryKey: ['document', documentId, 'versions'] });
    } catch (error) {
      toast.error(messageOf(error));
    }
    setSaving(false);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-rule p-3">
        <Button className="w-full" busy={saving} onClick={() => void save()}>Save a version now</Button>
        <p className="mt-2 text-sm text-pencil">Versions are also saved every 10 minutes while someone is writing.</p>
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {versions.isPending ? <div className="h-32 animate-pulse rounded-panel bg-ink/7" role="status" aria-label="Loading versions" />
          : versions.isError ? <p className="p-2 text-sm text-red">{messageOf(versions.error)}</p>
          : versions.data.length === 0 ? <p className="px-2 py-8 text-center text-sm text-pencil">No versions yet.</p>
          : (
            <ul className="space-y-1">
              {versions.data.map((version) => (
                <li key={version.number}>
                  <button type="button" onClick={() => setOpened(version)} className="w-full rounded-control px-3 py-2 text-left hover:bg-ink/6">
                    <span className="block font-medium">{version.number}. {describe(version)}</span>
                    <span className="block text-sm text-pencil">{version.author.name}, {formatFull(version.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </div>
      {opened && <VersionPreview documentId={documentId} version={opened} canRestore={canRestore} beforeRestore={beforeSave} onClose={() => setOpened(null)} />}
    </div>
  );
}

function VersionPreview({ documentId, version, canRestore, beforeRestore, onClose }: {
  documentId: string; version: VersionSummary; canRestore: boolean; beforeRestore: () => Promise<void>; onClose: () => void;
}) {
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const detail = useQuery({
    queryKey: ['document', documentId, 'versions', version.number],
    queryFn: () => api<VersionDetail>(`/api/documents/${documentId}/versions/${version.number}`),
    staleTime: Infinity,
  });
  return (
    <Dialog open onOpenChange={onClose} wide title={`Version ${version.number}`} description={`${describe(version)}. ${version.author.name}, ${formatFull(version.createdAt)}.`}>
      <div className="mt-4 max-h-[52dvh] overflow-y-auto rounded-control border border-rule px-6 py-5" tabIndex={0} aria-label="Text of this version">
        {detail.isPending ? <div className="h-40 animate-pulse rounded-control bg-ink/7" role="status" aria-label="Loading version" />
          : detail.isError ? <p className="text-red">{messageOf(detail.error)}</p>
          : <ReadOnlyText content={detail.data.content} />}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        {!canRestore && <p className="mr-auto text-sm text-pencil">Only the owner can restore a version.</p>}
        <Button onClick={onClose}>Close</Button>
        {canRestore && <Button variant="primary" onClick={() => setConfirming(true)}>Restore this version</Button>}
      </div>
      {confirming && (
        <ConfirmDialog
          open onOpenChange={setConfirming} title={`Restore version ${version.number}?`} confirmLabel="Restore"
          description="The text changes for everyone who has the document open. The current text is kept in the history."
          onConfirm={async () => {
            await beforeRestore();
            await api(`/api/documents/${documentId}/versions/${version.number}/restore`, { method: 'POST' });
            await client.invalidateQueries({ queryKey: ['document', documentId, 'versions'] });
            toast.success(`Restored version ${version.number}`);
            onClose();
          }}
        />
      )}
    </Dialog>
  );
}

function ReadOnlyText({ content }: { content: JSONContent }) {
  const editor = useEditor({ extensions: documentExtensions, content, editable: false, immediatelyRender: false, editorProps: { attributes: { class: 'document' } } });
  return <EditorContent editor={editor} />;
}
