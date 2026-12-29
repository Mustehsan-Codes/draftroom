'use client';

import type { JSONContent } from '@tiptap/core';
import { FileUp } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type DragEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { FormError } from '@/components/ui/field';
import { failureFrom, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatSize } from '@/lib/format';
import { LIMITS } from '@/shared/product';

const ACCEPT = '.docx,.md,.markdown,.txt';

/** XMLHttpRequest because fetch can't report how much has been sent. */
function upload<T>(path: string, file: File, onProgress: (share: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', path);
    request.responseType = 'json';
    request.upload.onprogress = (event) => onProgress(event.lengthComputable ? event.loaded / event.total : 0);
    request.onload = () => (request.status === 201 ? resolve(request.response as T) : reject(failureFrom(request.status, request.response)));
    request.onerror = () => reject(new Error('The upload was interrupted. Check your connection and try again.'));
    const form = new FormData();
    form.set('file', file);
    request.send(form);
  });
}

interface ImportDialogProps {
  onClose: () => void;
  /** Adds the file to this document instead of making a new one. */
  into?: { documentId: string; onContent: (content: JSONContent) => void };
}

export function ImportDialog({ onClose, into }: ImportDialogProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [sent, setSent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  const start = async (chosen: File | undefined) => {
    if (!chosen || busy) return;
    setFile(chosen);
    setError('');
    if (chosen.size > LIMITS.importBytes) {
      setError(`This file is ${formatSize(chosen.size)}. Files can be up to 4 MB.`);
      return;
    }
    setBusy(true);
    setSent(0);
    try {
      if (into) {
        into.onContent((await upload<{ content: JSONContent }>(`/api/documents/${into.documentId}/attachments`, chosen, setSent)).content);
        onClose();
      } else {
        router.push(`/documents/${(await upload<{ id: string }>('/api/import', chosen, setSent)).id}`);
      }
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  };

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void start(event.dataTransfer.files[0]);
  };

  return (
    <Dialog
      open onOpenChange={onClose} title={into ? 'Insert a file' : 'Import a file'}
      description={`Word (.docx), Markdown (.md) or plain text (.txt), up to 4 MB. ${into
        ? 'Its text is added below the paragraph your cursor is in, and the file stays attached to this document.'
        : 'It becomes a new document that only you can see.'}`}
    >
      <div
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={cn('mt-5 rounded-panel border-2 border-dashed px-5 py-9 text-center transition-colors', dragging ? 'border-green bg-green-wash' : 'border-rule bg-rail')}
      >
        {busy && file ? (
          <div role="status">
            <p className="truncate font-medium">{file.name}</p>
            <progress className="mt-4 w-full" value={sent} max={1} aria-label="Upload progress" />
            <p className="mt-2 text-sm text-pencil">{sent < 1 ? `Uploading, ${Math.round(sent * 100)}%` : 'Converting…'}</p>
          </div>
        ) : (
          <>
            <span className="mx-auto grid size-14 place-items-center rounded-panel bg-green-wash text-green"><FileUp size={26} strokeWidth={1.75} aria-hidden /></span>
            <p className="mt-4 font-medium">Drop a file here</p>
            <p className="text-sm text-pencil">or pick one from this device</p>
            <Button className="mt-4" variant="primary" onClick={() => input.current?.click()}>Choose a file</Button>
          </>
        )}
        <input
          ref={input} type="file" accept={ACCEPT} aria-label="File to import" className="sr-only" tabIndex={-1}
          onChange={(event) => { void start(event.target.files?.[0]); event.target.value = ''; }}
        />
      </div>
      {error && (
        <div className="mt-4"><FormError>{file ? `${file.name}: ${error}` : error}</FormError></div>
      )}
      <p className="mt-4 text-sm text-pencil">Headings, lists, links and basic formatting are kept. Pictures are left out, and each table row becomes a line of text.</p>
    </Dialog>
  );
}
