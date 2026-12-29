'use client';

import { Download, FileDown, FileText, Paperclip } from 'lucide-react';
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

export function ExportMenu({ documentId, attachments, beforeExport }: { documentId: string; attachments: Attachment[]; beforeExport: () => void }) {
  const [busy, setBusy] = useState(false);
  const run = async (path: string, fallbackName: string) => {
    setBusy(true);
    beforeExport();
    try {
      toast.success(`Downloaded ${await save(`/api/documents/${documentId}/${path}`, fallbackName)}`);
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Menu
      trigger={<Button variant="quiet" busy={busy} aria-label="Export">{!busy && <Download size={17} aria-hidden />}<span className="hidden xl:inline">Export</span></Button>}
    >
      <MenuItem icon={FileDown} onSelect={() => void run('export?format=pdf', 'Document.pdf')}>PDF</MenuItem>
      <MenuItem icon={FileText} onSelect={() => void run('export?format=markdown', 'Document.md')}>Markdown</MenuItem>
      {attachments.length > 0 && (
        <>
          <MenuLine />
          <MenuNote>Imported from</MenuNote>
          {attachments.map((file) => (
            <MenuItem key={file.id} icon={Paperclip} onSelect={() => void run(`attachments/${file.id}`, file.filename)}>{file.filename}</MenuItem>
          ))}
        </>
      )}
    </Menu>
  );
}
