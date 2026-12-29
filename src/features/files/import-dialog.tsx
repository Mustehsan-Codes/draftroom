'use client';

import { FileUp } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type DragEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { failureFrom, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatSize } from '@/lib/format';
import { LIMITS } from '@/shared/product';

const ACCEPT = '.docx,.md,.markdown,.txt';

/** XMLHttpRequest because fetch can't report how much has been sent. */
function upload(file: File, onProgress: (share: number) => void): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', '/api/import');
    request.responseType = 'json';
    request.upload.onprogress = (event) => onProgress(event.lengthComputable ? event.loaded / event.total : 0);
    request.onload = () => (request.status === 201 ? resolve(request.response as { id: string }) : reject(failureFrom(request.status, request.response)));
    request.onerror = () => reject(new Error('The upload was interrupted. Check your connection and try again.'));
    const form = new FormData();
    form.set('file', file);
    request.send(form);
  });
}

export function ImportDialog({ onClose }: { onClose: () => void }) {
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
      const { id } = await upload(chosen, setSent);
      router.push(`/documents/${id}`);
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
    <Dialog open onOpenChange={onClose} title="Import a file" description="Word (.docx), Markdown (.md) or plain text (.txt), up to 4 MB. It becomes a new document that only you can see.">
      <div
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={cn('mt-4 rounded-panel border-2 border-dashed px-4 py-8 text-center', dragging ? 'border-green bg-green-wash' : 'border-rule bg-rail')}
      >
        {busy && file ? (
          <div role="status">
            <p className="truncate font-medium">{file.name}</p>
            <progress className="mt-3 h-2 w-full accent-green" value={sent} max={1} aria-label="Upload progress" />
            <p className="mt-1 text-sm text-pencil">{sent < 1 ? `Uploading, ${Math.round(sent * 100)}%` : 'Converting…'}</p>
          </div>
        ) : (
          <>
            <FileUp size={28} className="mx-auto text-green" aria-hidden />
            <p className="mt-2">Drop a file here, or</p>
            <Button className="mt-3" variant="primary" onClick={() => input.current?.click()}>Choose a file</Button>
          </>
        )}
        <input
          ref={input} type="file" accept={ACCEPT} aria-label="File to import" className="sr-only" tabIndex={-1}
          onChange={(event) => { void start(event.target.files?.[0]); event.target.value = ''; }}
        />
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-control bg-red-wash px-3 py-2 text-sm text-red">
          {file && <span className="font-medium">{file.name}: </span>}{error}
        </p>
      )}
      <p className="mt-3 text-sm text-pencil">Headings, lists, links and basic formatting are kept. Pictures and table borders are not.</p>
    </Dialog>
  );
}
