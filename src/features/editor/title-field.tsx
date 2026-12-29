'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { renameDocument } from '@/features/dashboard/queries';
import { messageOf } from '@/lib/api';
import { LIMITS } from '@/shared/product';

interface TitleFieldProps {
  documentId: string;
  title: string;
  canRename: boolean;
  onRenamed: () => void;
}

export function TitleField({ documentId, title, canRename, onRenamed }: TitleFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  if (!canRename) return <h1 className="truncate px-2 font-semibold" title={title}>{title}</h1>;

  const commit = async () => {
    const next = draft?.trim();
    if (!next || next === title) {
      setDraft(null);
      return;
    }
    try {
      await renameDocument(documentId, next);
      onRenamed();
    } catch (error) {
      toast.error(messageOf(error));
    }
    setDraft(null);
  };

  return (
    <h1 className="min-w-0">
      <input
        aria-label="Document title" value={draft ?? title} maxLength={LIMITS.title}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') setDraft(null);
        }}
        className="field-sizing-content h-9 max-w-full min-w-24 truncate rounded-control border border-transparent bg-transparent px-2 font-semibold hover:border-rule focus:border-rule focus:bg-page"
      />
    </h1>
  );
}
