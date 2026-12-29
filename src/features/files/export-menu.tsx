'use client';

import { Download, EllipsisVertical, FileDown, FileText, History, Paperclip } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Menu, MenuItem, MenuLine, MenuNote } from '@/components/ui/menu';
import { failureFrom, messageOf } from '@/lib/api';
import type { Attachment } from '@/shared/contracts';

/** Fetches first, so a failure shows a message here instead of leaving the page. */
async function save(path: string, fallbackName: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) throw failureFrom(response.status, await response.json().catch(() => null));
  const encoded = /filename\*=UTF-8''([^;]+)/.exec(response.headers.get('Content-Disposition') ?? '')?.[1];
  const name = encoded ? decodeURIComponent(encoded) : fallbackName;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await response.blob());
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return name;
}

interface ExportMenuProps {
  documentId: string;
  attachments: Attachment[];
  /** Resolves once edits that are still waiting have been sent, so the file includes them. */
  beforeExport: () => Promise<void>;
  /** For phones: one "More" button that also opens the version history, when this person may see it. */
  compact?: { onHistory?: () => void };
}

export function ExportMenu({ documentId, attachments, beforeExport, compact }: ExportMenuProps) {
  const [busy, setBusy] = useState(false);
  const run = async (what: string, path: string, fallbackName: string) => {
    setBusy(true);
    const note = toast.loading(`Preparing ${what}…`);
    try {
      await beforeExport();
      toast.success(`Downloaded ${await save(`/api/documents/${documentId}/${path}`, fallbackName)}`, { id: note });
    } catch (error) {
      toast.error(messageOf(error), { id: note });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Menu
      trigger={compact
        ? <Button variant="quiet" busy={busy} aria-label="More" className="max-sm:w-10 max-sm:px-0">{!busy && <EllipsisVertical size={19} aria-hidden />}</Button>
        : <Button variant="quiet" busy={busy} aria-label="Export" className="px-3">{!busy && <Download size={17} aria-hidden />}<span className="hidden xl:inline">Export</span></Button>}
    >
      {compact?.onHistory && <><MenuItem icon={History} onSelect={compact.onHistory}>Version history</MenuItem><MenuLine /></>}
      <MenuNote>Download as</MenuNote>
      <MenuItem icon={FileDown} onSelect={() => void run('the PDF', 'export?format=pdf', 'Document.pdf')}>PDF</MenuItem>
      <MenuItem icon={FileText} onSelect={() => void run('the Markdown file', 'export?format=markdown', 'Document.md')}>Markdown</MenuItem>
      {attachments.length > 0 && (
        <>
          <MenuLine />
          <MenuNote>Attached files</MenuNote>
          {attachments.map((file) => (
            <MenuItem key={file.id} icon={Paperclip} onSelect={() => void run('the original file', `attachments/${file.id}`, file.filename)}>{file.filename}</MenuItem>
          ))}
        </>
      )}
    </Menu>
  );
}
