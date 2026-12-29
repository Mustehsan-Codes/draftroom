'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { inputStyle } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { api, messageOf } from '@/lib/api';
import type { Collaborators, PersonWithEmail } from '@/shared/contracts';
import { can, ROLE_DESCRIPTIONS, ROLE_LABELS, SHARE_ROLES, type Role, type ShareRole } from '@/shared/policy';

interface ShareDialogProps {
  document: { id: string; title: string; role: Role };
  userId: string;
  onClose: () => void;
}

function RoleSelect({ value, onChange, label, disabled, className }: {
  value: ShareRole; onChange: (role: ShareRole) => void; label: string; disabled?: boolean; className?: string;
}) {
  return (
    <Select aria-label={label} value={value} disabled={disabled} className={className} onChange={(event) => onChange(event.target.value as ShareRole)}>
      {SHARE_ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
    </Select>
  );
}

function PersonLine({ person, note, children }: { person: PersonWithEmail; note?: string; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Avatar name={person.name} color={person.color} size={36} />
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
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/documents/${document.id}`);
      toast.success('Link copied. It opens only for people with access.');
    } catch {
      toast.error('Your browser didn’t allow copying. Copy the address from the address bar instead.');
    }
  };

  return (
    <Dialog
      open onOpenChange={onClose} wide title={`Share “${document.title}”`}
      description={mayManage ? 'Only the people you add here can open this document.' : 'Only the owner can change who has access.'}
    >
      {mayManage && (
        <section className="mt-5">
          <label htmlFor={searchId} className="mb-1.5 block text-sm font-medium">Add someone</label>
          <div className="flex gap-2">
            <input
              id={searchId} type="search" value={query} autoComplete="off" placeholder="Name, or exact email address"
              onChange={(event) => setQuery(event.target.value)} className={inputStyle}
            />
            <RoleSelect label="Role for new people" value={role} onChange={setRole} className="min-h-11" />
          </div>
          {term.length >= 2 && (
            <div className="mt-2 rounded-panel border border-rule bg-rail px-3.5" aria-live="polite">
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

      <section className="mt-6">
        <h3 className="text-sm font-medium">People with access</h3>
        {access.isPending ? <div role="status" aria-label="Loading people" className="mt-3 space-y-2"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
          : access.isError ? <p className="mt-2 text-sm text-red">{messageOf(access.error)}</p>
          : (
            <ul className="mt-1 divide-y divide-rule">
              <PersonLine person={access.data.owner} note={access.data.owner.id === userId ? '(you)' : ''}>
                <Badge tone="green">Owner</Badge>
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
                  ) : <Badge>{ROLE_LABELS[person.role]}</Badge>}
                </PersonLine>
              ))}
            </ul>
          )}
        {access.data?.people.length === 0 && <p className="py-2 text-sm text-pencil">Not shared with anyone yet.</p>}
      </section>
      <dl className="mt-5 grid gap-x-5 gap-y-2 rounded-panel bg-desk px-4 py-3.5 text-sm sm:grid-cols-3">
        {SHARE_ROLES.map((name) => (
          <div key={name}><dt className="font-medium">{ROLE_LABELS[name]}</dt><dd className="text-pencil">{ROLE_DESCRIPTIONS[name]}</dd></div>
        ))}
      </dl>
      <div className="mt-6 flex justify-between gap-2">
        <Button onClick={() => void copyLink()}><Link2 size={16} aria-hidden /> Copy link</Button>
        <Button variant="primary" onClick={onClose}>Done</Button>
      </div>
    </Dialog>
  );
}
