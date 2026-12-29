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
  if (!canRename) return <h1 className="max-w-full truncate px-2 text-[1.0625rem] font-semibold tracking-tight" title={title}>{title}</h1>;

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
    <h1 className="max-w-full min-w-0">
      <input
        aria-label="Document title" value={draft ?? title} maxLength={LIMITS.title}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') setDraft(null);
        }}
        className="field-sizing-content block h-8 max-w-full min-w-24 truncate rounded-lg border border-transparent bg-transparent px-2 text-[1.0625rem] font-semibold tracking-tight transition-colors hover:border-rule focus:border-rule focus:bg-page lg:h-9"
      />
    </h1>
  );
}
