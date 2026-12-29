'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { inputStyle } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { api, messageOf } from '@/lib/api';
import type { Collaborators, PersonWithEmail } from '@/shared/contracts';
import { can, ROLE_DESCRIPTIONS, ROLE_LABELS, SHARE_ROLES, type Role, type ShareRole } from '@/shared/policy';

interface ShareDialogProps {
  document: { id: string; title: string; role: Role };
  userId: string;
  onClose: () => void;
}

function RoleSelect({ value, onChange, label, disabled }: { value: ShareRole; onChange: (role: ShareRole) => void; label: string; disabled?: boolean }) {
  return (
    <select
      aria-label={label} value={value} disabled={disabled}
      onChange={(event) => onChange(event.target.value as ShareRole)}
      className="h-9 shrink-0 rounded-control border border-rule bg-page px-2 text-sm"
    >
      {SHARE_ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
    </select>
  );
}

function PersonLine({ person, note, children }: { person: PersonWithEmail; note?: string; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <Avatar name={person.name} color={person.color} size={34} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{person.name}{note && <span className="font-normal text-pencil"> {note}</span>}</span>
        <span className="block truncate text-sm text-pencil">{person.email}</span>
      </span>
      {children}
    </li>
  );
}

export function ShareDialog({ document, userId, onClose }: ShareDialogProps) {
  const client = useQueryClient();
  const searchId = useId();
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<ShareRole>('viewer');
  const [busy, setBusy] = useState('');
  const mayManage = can(document.role, 'manageAccess');
  const key = ['document', document.id, 'shares'];
  const access = useQuery({ queryKey: key, queryFn: () => api<Collaborators>(`/api/documents/${document.id}/shares`) });
  const term = query.trim();
  const found = useQuery({
    queryKey: ['people', term],
    queryFn: () => api<PersonWithEmail[]>(`/api/users?query=${encodeURIComponent(term)}`),
    enabled: mayManage && term.length >= 2,
  });
  const already = new Set([access.data?.owner.id, ...(access.data?.people.map((person) => person.id) ?? [])]);

  const change = async (personId: string, work: () => Promise<unknown>, done: string) => {
    setBusy(personId);
    try {
      await work();
      toast.success(done);
      await client.invalidateQueries({ queryKey: key });
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setBusy('');
    }
  };
  const shares = `/api/documents/${document.id}/shares`;

  return (
    <Dialog
      open onOpenChange={onClose} wide title={`Share “${document.title}”`}
      description={mayManage ? 'Only people you add here can open this document.' : 'Only the owner can change who has access.'}
    >
      {mayManage && (
        <section className="mt-4">
          <label htmlFor={searchId} className="mb-1 block text-sm font-medium">Add someone</label>
          <div className="flex gap-2">
            <input
              id={searchId} type="search" value={query} autoComplete="off" placeholder="Name, or exact email address"
              onChange={(event) => setQuery(event.target.value)} className={inputStyle}
            />
            <RoleSelect label="Role for new people" value={role} onChange={setRole} />
          </div>
          <p className="mt-1 text-sm text-pencil">{ROLE_LABELS[role]}: {ROLE_DESCRIPTIONS[role].toLowerCase()}.</p>
          {term.length >= 2 && (
            <div className="mt-2 rounded-control border border-rule px-3" aria-live="polite">
              {found.isPending ? <p className="py-3 text-sm text-pencil">Searching…</p>
                : found.isError ? <p className="py-3 text-sm text-red">{messageOf(found.error)}</p>
                : found.data.length === 0 ? <p className="py-3 text-sm text-pencil">No one found. For people outside the demo accounts, type their full email address.</p>
                : (
                  <ul className="divide-y divide-rule">
                    {found.data.map((person) => (
                      <PersonLine key={person.id} person={person}>
                        {already.has(person.id) ? <span className="text-sm text-pencil">Has access</span> : (
                          <Button
                            variant="primary" busy={busy === person.id} aria-label={`Add ${person.name} as ${ROLE_LABELS[role].toLowerCase()}`}
                            onClick={() => void change(person.id, async () => {
                              await api(shares, { json: { userId: person.id, role } });
                              setQuery('');
                            }, `${person.name} added as ${ROLE_LABELS[role].toLowerCase()}`)}
                          >
                            Add
                          </Button>
                        )}
                      </PersonLine>
                    ))}
                  </ul>
                )}
            </div>
          )}
        </section>
      )}

      <section className="mt-5">
        <h3 className="text-sm font-medium">People with access</h3>
        {access.isPending ? <div className="mt-2 h-28 animate-pulse rounded-control bg-ink/7" role="status" aria-label="Loading people" />
          : access.isError ? <p className="mt-2 text-sm text-red">{messageOf(access.error)}</p>
          : (
            <ul className="mt-1 divide-y divide-rule">
              <PersonLine person={access.data.owner} note={access.data.owner.id === userId ? '(you)' : ''}>
                <span className="px-2 text-sm text-pencil">Owner</span>
              </PersonLine>
              {access.data.people.map((person) => (
                <PersonLine key={person.id} person={person} note={person.id === userId ? '(you)' : ''}>
                  {mayManage ? (
                    <>
                      <RoleSelect
                        label={`Role for ${person.name}`} value={person.role} disabled={busy === person.id}
                        onChange={(next) => void change(person.id, () => api(`${shares}/${person.id}`, { method: 'PATCH', json: { role: next } }), `${person.name} is now ${ROLE_LABELS[next].toLowerCase()}`)}
                      />
                      <IconButton
                        icon={X} label={`Remove ${person.name}`} disabled={busy === person.id}
                        onClick={() => void change(person.id, () => api(`${shares}/${person.id}`, { method: 'DELETE' }), `${person.name} no longer has access`)}
                      />
                    </>
                  ) : <span className="px-2 text-sm text-pencil">{ROLE_LABELS[person.role]}</span>}
                </PersonLine>
              ))}
            </ul>
          )}
        {access.data?.people.length === 0 && <p className="py-2 text-sm text-pencil">Not shared with anyone yet.</p>}
      </section>
      <div className="mt-5 flex justify-end"><Button variant="primary" onClick={onClose}>Done</Button></div>
    </Dialog>
  );
}
