'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { messageOf } from '@/lib/api';
import { LIMITS } from '@/shared/product';
import { renameDocument } from './queries';

interface RenameDialogProps {
  document: { id: string; title: string };
  onClose: () => void;
  onRenamed: () => void;
}

export function RenameDialog({ document, onClose, onRenamed }: RenameDialogProps) {
  const [title, setTitle] = useState(document.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('Enter a title.');
      return;
    }
    setBusy(true);
    try {
      await renameDocument(document.id, title);
      onRenamed();
      onClose();
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose} title="Rename document">
      <form onSubmit={(event) => void submit(event)} className="mt-5">
        <Field
          label="Title" value={title} maxLength={LIMITS.title} error={error || undefined} autoFocus
          onFocus={(event) => event.target.select()} onChange={(event) => setTitle(event.target.value)}
        />
        <div className="mt-6 flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy}>Rename</Button>
        </div>
      </form>
    </Dialog>
  );
}
