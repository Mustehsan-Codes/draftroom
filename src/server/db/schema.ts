import { sql } from 'drizzle-orm';
import {
  bigint, boolean, check, customType, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, unique, uuid,
} from 'drizzle-orm/pg-core';
import type { JSONContent } from '@tiptap/core';
import type { Anchor } from '@/shared/anchors';

const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => 'bytea',
  toDriver: (value) => Buffer.from(value),
  fromDriver: (value) => new Uint8Array(value),
});

const moment = (name: string) => timestamp(name, { withTimezone: true });

/* Accounts and sessions. Better Auth owns these tables; `color` and `isDemo` are ours. */

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  color: text('color').notNull().default('#1F5C4A'),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: moment('created_at').notNull().defaultNow(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  expiresAt: moment('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: moment('created_at').notNull().defaultNow(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
}, (t) => [index('session_user_idx').on(t.userId)]);

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: moment('access_token_expires_at'),
  refreshTokenExpiresAt: moment('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: moment('created_at').notNull().defaultNow(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
}, (t) => [index('account_user_idx').on(t.userId)]);

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: moment('expires_at').notNull(),
  createdAt: moment('created_at').notNull().defaultNow(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
}, (t) => [index('verification_identifier_idx').on(t.identifier)]);

export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

/* Documents. The text is `snapshot` plus every `document_updates` row after `snapshot_seq`. */

export const shareRole = pgEnum('share_role', ['editor', 'commenter', 'viewer']);
export const suggestionStatus = pgEnum('suggestion_status', ['pending', 'accepted', 'rejected']);
export const versionKind = pgEnum('version_kind', ['auto', 'manual', 'restored', 'imported']);

export const documents = pgTable('documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'restrict' }),
  title: text('title').notNull(),
  snapshot: bytea('snapshot').notNull(),
  snapshotSeq: integer('snapshot_seq').notNull().default(0),
  seq: integer('seq').notNull().default(0),
  /** Raised by every change that is not text, so open editors know to refetch comments, shares, versions or the title. */
  activity: integer('activity').notNull().default(0),
  /** Derived from the text for search and previews; rebuilt whenever the log is folded. */
  plainText: text('plain_text').notNull().default(''),
  checkpointSeq: integer('checkpoint_seq').notNull().default(0),
  checkpointAt: moment('checkpoint_at').notNull().defaultNow(),
  lastEditedBy: text('last_edited_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: moment('created_at').notNull().defaultNow(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
  deletedAt: moment('deleted_at'),
}, (t) => [
  index('documents_owner_idx').on(t.ownerId, t.updatedAt.desc()).where(sql`${t.deletedAt} is null`),
  check('documents_title_length', sql`char_length(${t.title}) between 1 and 200`),
  check('documents_seq_order', sql`${t.snapshotSeq} <= ${t.seq} and ${t.checkpointSeq} <= ${t.seq}`),
]);

const documentId = () => uuid('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' });
const person = (name: string) => text(name).notNull().references(() => user.id, { onDelete: 'restrict' });

export const documentUpdates = pgTable('document_updates', {
  documentId: documentId(),
  seq: integer('seq').notNull(),
  authorId: person('author_id'),
  data: bytea('data').notNull(),
  createdAt: moment('created_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.documentId, t.seq] })]);

export const documentShares = pgTable('document_shares', {
  documentId: documentId(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  role: shareRole('role').notNull(),
  createdAt: moment('created_at').notNull().defaultNow(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.documentId, t.userId] }), index('document_shares_user_idx').on(t.userId)]);

/** Who has the document open. Rows are ignored after 30 seconds without a heartbeat. */
export const presence = pgTable('presence', {
  documentId: documentId(),
  clientId: bigint('client_id', { mode: 'number' }).notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  cursor: jsonb('cursor'),
  updatedAt: moment('updated_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.documentId, t.clientId] })]);

export const comments = pgTable('comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: documentId(),
  authorId: person('author_id'),
  anchor: jsonb('anchor').$type<Anchor>(),
  quotedText: text('quoted_text'),
  body: text('body').notNull(),
  resolvedAt: moment('resolved_at'),
  resolvedBy: text('resolved_by').references(() => user.id, { onDelete: 'restrict' }),
  createdAt: moment('created_at').notNull().defaultNow(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
}, (t) => [
  index('comments_document_idx').on(t.documentId, t.createdAt),
  check('comments_body_length', sql`char_length(${t.body}) between 1 and 4000`),
  check('comments_resolved_together', sql`(${t.resolvedAt} is null) = (${t.resolvedBy} is null)`),
]);

export const commentReplies = pgTable('comment_replies', {
  id: uuid('id').primaryKey().defaultRandom(),
  commentId: uuid('comment_id').notNull().references(() => comments.id, { onDelete: 'cascade' }),
  authorId: person('author_id'),
  body: text('body').notNull(),
  createdAt: moment('created_at').notNull().defaultNow(),
}, (t) => [
  index('comment_replies_comment_idx').on(t.commentId, t.createdAt),
  check('comment_replies_body_length', sql`char_length(${t.body}) between 1 and 4000`),
]);

export const suggestions = pgTable('suggestions', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: documentId(),
  authorId: person('author_id'),
  anchor: jsonb('anchor').$type<Anchor>().notNull(),
  originalText: text('original_text').notNull(),
  suggestedText: text('suggested_text').notNull(),
  status: suggestionStatus('status').notNull().default('pending'),
  decidedBy: text('decided_by').references(() => user.id, { onDelete: 'restrict' }),
  decidedAt: moment('decided_at'),
  createdAt: moment('created_at').notNull().defaultNow(),
}, (t) => [
  index('suggestions_document_idx').on(t.documentId, t.createdAt),
  check('suggestions_differ', sql`${t.originalText} <> ${t.suggestedText}`),
  check('suggestions_decided_together', sql`(${t.status} = 'pending') = (${t.decidedAt} is null) and (${t.decidedAt} is null) = (${t.decidedBy} is null)`),
]);

export const documentVersions = pgTable('document_versions', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: documentId(),
  number: integer('number').notNull(),
  kind: versionKind('kind').notNull(),
  label: text('label'),
  restoredFrom: integer('restored_from'),
  title: text('title').notNull(),
  content: jsonb('content').$type<JSONContent>().notNull(),
  authorId: person('author_id'),
  createdAt: moment('created_at').notNull().defaultNow(),
}, (t) => [unique('document_versions_number').on(t.documentId, t.number)]);

export const attachments = pgTable('attachments', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: documentId(),
  uploadedBy: person('uploaded_by'),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  size: integer('size').notNull(),
  data: bytea('data').notNull(),
  createdAt: moment('created_at').notNull().defaultNow(),
}, (t) => [
  index('attachments_document_idx').on(t.documentId),
  index('attachments_uploader_idx').on(t.uploadedBy, t.createdAt),
  check('attachments_size', sql`${t.size} between 0 and 4194304`),
]);
