import type { JSONContent } from '@tiptap/core';
import { z } from 'zod';
import type { Anchor } from './anchors';
import { SHARE_ROLES, type Role, type ShareRole } from './policy';
import { LIMITS } from './product';

/* Requests. The server validates with these; the client takes its types from them. */

const title = z.string().trim().min(1, 'Enter a title.').max(LIMITS.title, `Keep the title under ${LIMITS.title} characters.`);
const commentBody = z.string().trim().min(1, 'Write something first.').max(LIMITS.comment, `Keep it under ${LIMITS.comment} characters.`);

export const DOCUMENT_VIEWS = ['all', 'mine', 'shared', 'trash'] as const;
export type DocumentView = (typeof DOCUMENT_VIEWS)[number];

/** `match` is for suggestions: documents with the words in their title come first. */
export const DOCUMENT_SORTS = ['edited', 'created', 'title', 'match'] as const;
export type DocumentSort = (typeof DOCUMENT_SORTS)[number];
export type SortOrder = 'asc' | 'desc';
/** What people expect at first: titles from A, dates from the newest. */
export const usualOrder = (sort: DocumentSort): SortOrder => (sort === 'title' ? 'asc' : 'desc');
export const PAGE_SIZES = [12, 24, 48] as const;

export const listDocumentsInput = z.object({
  view: z.enum(DOCUMENT_VIEWS).default('all'),
  /** Words in any order. Each has to be in the title or the text. */
  search: z.string().trim().max(200).default(''),
  sort: z.enum(DOCUMENT_SORTS).default('edited'),
  order: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(PAGE_SIZES[2]).default(PAGE_SIZES[0]),
});
export const createDocumentInput = z.object({ title: title.default('Untitled document') });
export const renameDocumentInput = z.object({ title });

/** A Yjs relative position. It names a character, so it stays put when text around it changes. */
const position = z.looseObject({}).refine((value) => JSON.stringify(value).length <= 1000, 'This position is not valid.');
export const anchorInput = z.object({ from: position, to: position });

export const syncInput = z.object({
  clientId: z.int().nonnegative(),
  update: z.base64().optional(),
  /** Where this tab's cursor is; `null` when the tab is closing. */
  presence: z.object({ cursor: z.object({ anchor: position, head: position }).nullable() }).nullable().optional(),
});

/** Without a query: people the caller is likely to share with. */
export const peopleSearchInput = z.object({ query: z.string().trim().max(200).default('') });
export const addShareInput = z.object({ userId: z.string().min(1).max(100), role: z.enum(SHARE_ROLES) });
export const changeShareInput = z.object({ role: z.enum(SHARE_ROLES) });

export const createCommentInput = z.object({
  body: commentBody,
  anchor: anchorInput.nullable().default(null),
  quotedText: z.string().max(1000).nullable().default(null),
});
export const replyInput = z.object({ body: commentBody });
export const updateCommentInput = z.union([z.strictObject({ body: commentBody }), z.strictObject({ resolved: z.boolean() })]);

export const createSuggestionInput = z
  .object({
    anchor: anchorInput,
    originalText: z.string().min(1).max(LIMITS.suggestion),
    // A suggestion stays inside one paragraph.
    suggestedText: z.string().max(LIMITS.suggestion).transform((text) => text.replace(/\s*[\r\n]+\s*/g, ' ')),
  })
  .refine((value) => value.originalText !== value.suggestedText, { message: 'Change the text first.', path: ['suggestedText'] });
export const decideSuggestionInput = z.object({ decision: z.enum(['accepted', 'rejected']) });

export const createVersionInput = z.object({ label: z.string().trim().max(100).optional() });
export const versionNumber = z.coerce.number().int().positive().max(1_000_000);

/* Responses. */

export interface Person {
  id: string;
  name: string;
  color: string;
}

export interface PersonWithEmail extends Person {
  /** Partly hidden ("mu•••n@example.com") unless it belongs to the reader or to a demo account. */
  email: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  preview: string;
  role: Role;
  owner: Person;
  sharedWith: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface DocumentPage {
  items: DocumentSummary[];
  /** The page these are on: the last one, if the page that was asked for no longer exists. */
  page: number;
  /** The number of documents on all pages together. */
  total: number;
}

export interface Attachment {
  id: string;
  filename: string;
  size: number;
  createdAt: string;
}

export interface DocumentDetail {
  id: string;
  title: string;
  role: Role;
  owner: Person;
  createdAt: string;
  updatedAt: string;
  lastEditedBy: string | null;
  attachments: Attachment[];
}

export interface DocumentWithContent extends DocumentDetail {
  seq: number;
  content: JSONContent;
}

export interface SyncResult {
  seq: number | null;
  savedAt: string | null;
}

export interface OpenTab {
  clientId: number;
  user: Person;
  cursor: { anchor: unknown; head: unknown } | null;
}

export interface Collaborators {
  owner: PersonWithEmail;
  people: (PersonWithEmail & { role: ShareRole })[];
}

export interface CommentThread {
  id: string;
  author: Person;
  body: string;
  anchor: Anchor | null;
  quotedText: string | null;
  createdAt: string;
  edited: boolean;
  resolved: { at: string; by: string } | null;
  replies: { id: string; author: Person; body: string; createdAt: string }[];
}

export interface Suggestion {
  id: string;
  author: Person;
  anchor: Anchor;
  originalText: string;
  suggestedText: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  decided: { at: string; by: string } | null;
}

export interface VersionSummary {
  number: number;
  kind: 'auto' | 'manual' | 'restored' | 'imported';
  label: string | null;
  restoredFrom: number | null;
  title: string;
  author: Person;
  createdAt: string;
}

export interface VersionDetail extends VersionSummary {
  content: JSONContent;
}
