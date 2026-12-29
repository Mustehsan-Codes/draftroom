'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import { BookmarkPlus, History, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Notice } from '@/components/notice';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { api, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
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
      <div className="border-b border-rule px-4 pb-4">
        <Button className="w-full" busy={saving} onClick={() => void save()}>{!saving && <BookmarkPlus size={16} aria-hidden />} Save a version now</Button>
        <p className="mt-2.5 text-sm text-pencil">Versions are also saved every 10 minutes while someone is writing.</p>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-3">
        {versions.isPending ? <div role="status" aria-label="Loading versions" className="space-y-3 px-2"><Skeleton className="h-14" /><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
          : versions.isError ? <p className="p-2 text-sm text-red">{messageOf(versions.error)}</p>
          : versions.data.length === 0 ? <div className="px-4 py-8"><Notice icon={History} title="No versions yet" text="Save one now, or keep writing and the first will be saved for you." /></div>
          : (
            <ol>
              {versions.data.map((version, index) => (
                <li key={version.number} className="relative">
                  {/* The line that joins the versions, from this dot to the next. */}
                  {index < versions.data.length - 1 && <span aria-hidden className="absolute top-7 -bottom-4 left-[1.1875rem] w-px bg-rule" />}
                  <button type="button" onClick={() => setOpened(version)} className="flex w-full gap-3.5 rounded-control py-2.5 pr-3 pl-3.5 text-left transition-colors hover:bg-ink/5">
                    <span aria-hidden className={cn('mt-1.75 size-2.5 shrink-0 rounded-full ring-4 ring-page', index === 0 ? 'bg-green' : 'border-2 border-pencil/50 bg-page')} />
                    <span className="min-w-0">
                      <span className="block font-medium wrap-anywhere">{version.number}. {describe(version)}</span>
                      <span className="block text-sm text-pencil">{version.author.name}, {formatFull(version.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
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
      <div className="mt-5 max-h-[52dvh] overflow-y-auto rounded-panel border border-rule px-6 py-6 sm:px-9 sm:py-8" tabIndex={0} aria-label="Text of this version">
        {detail.isPending ? <div role="status" aria-label="Loading version" className="space-y-3"><Skeleton className="h-7 w-1/2" /><Skeleton className="h-4" /><Skeleton className="h-4 w-4/5" /></div>
          : detail.isError ? <p className="text-red">{messageOf(detail.error)}</p>
          : <ReadOnlyText content={detail.data.content} />}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        {!canRestore && <p className="mr-auto text-sm text-pencil">Only the owner can restore a version.</p>}
        <Button onClick={onClose}>Close</Button>
        {canRestore && <Button variant="primary" onClick={() => setConfirming(true)}><RotateCcw size={16} aria-hidden /> Restore this version</Button>}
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
