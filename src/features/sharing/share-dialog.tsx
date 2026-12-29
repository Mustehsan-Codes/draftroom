'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Found, Suggest } from '@/components/ui/suggest';
import { api, messageOf } from '@/lib/api';
import { useSettled } from '@/lib/use-settled';
import type { Collaborators, PersonWithEmail } from '@/shared/contracts';
import { can, ROLE_DESCRIPTIONS, ROLE_LABELS, SHARE_ROLES, type Role, type ShareRole } from '@/shared/policy';

interface ShareDialogProps {
  document: { id: string; title: string; role: Role };
  userId: string;
  onClose: () => void;
}

const ROLES = SHARE_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role], text: ROLE_DESCRIPTIONS[role] }));

function PersonLine({ person, note, children }: { person: PersonWithEmail; note?: string; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-2 py-2.5 sm:gap-3">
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
  const search = useSettled(query.trim(), 150);
  const [role, setRole] = useState<ShareRole>('viewer');
  const [busy, setBusy] = useState('');
  const mayManage = can(document.role, 'manageAccess');
  const key = ['document', document.id, 'shares'];
  const access = useQuery({ queryKey: key, queryFn: () => api<Collaborators>(`/api/documents/${document.id}/shares`) });
  const found = useQuery({
    queryKey: ['people', search],
    queryFn: () => api<PersonWithEmail[]>(`/api/users?query=${encodeURIComponent(search)}`),
    enabled: mayManage,
    placeholderData: keepPreviousData,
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
            <Suggest
              id={searchId} listLabel="People" placeholder="Name or email" query={query} onQuery={setQuery} eager
              items={found.data} error={found.isError ? messageOf(found.error) : undefined}
              empty={search.includes('@') ? 'No account has this address. They need to register first.' : 'No one has that name. Try another spelling, or their whole email address.'}
              keyOf={(person) => person.id} isOff={(person) => already.has(person.id)}
              onPick={(person) => {
                setQuery('');
                void change(person.id, () => api(shares, { json: { userId: person.id, role } }), `${person.name} added as ${ROLE_LABELS[role].toLowerCase()}`);
              }}
            >
              {(person) => (
                <>
                  <Avatar name={person.name} color={person.color} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium"><Found text={person.name} query={search} /></span>
                    <span className="block truncate text-[0.8125rem] text-pencil">{person.email}</span>
                  </span>
                  <span className="shrink-0 text-[0.8125rem] text-pencil">{already.has(person.id) ? 'Has access' : `Add as ${ROLE_LABELS[role].toLowerCase()}`}</span>
                </>
              )}
            </Suggest>
            <Select label="Role for new people" value={role} onChange={setRole} options={ROLES} className="min-h-11 w-34" />
          </div>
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
                      <Select
                        label={`Role for ${person.name}`} value={person.role} disabled={busy === person.id} options={ROLES} className="w-34"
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
      <div className="mt-6 flex justify-between gap-2">
        <Button onClick={() => void copyLink()}><Link2 size={16} aria-hidden /> Copy link</Button>
        <Button variant="primary" onClick={onClose}>Done</Button>
      </div>
    </Dialog>
  );
}
