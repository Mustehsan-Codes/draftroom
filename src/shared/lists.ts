/* What a list of documents can show. Apart from contracts.ts, so the interface doesn't load the validation library with it. */

export const DOCUMENT_VIEWS = ['all', 'mine', 'shared', 'trash'] as const;
export type DocumentView = (typeof DOCUMENT_VIEWS)[number];

/** `match` is for suggestions: documents with the words in their title come first. */
export const DOCUMENT_SORTS = ['edited', 'created', 'title', 'match'] as const;
export type DocumentSort = (typeof DOCUMENT_SORTS)[number];
export type SortOrder = 'asc' | 'desc';
/** What people expect at first: titles from A, dates from the newest. */
export const usualOrder = (sort: DocumentSort): SortOrder => (sort === 'title' ? 'asc' : 'desc');

export const PAGE_SIZES = [12, 24, 48] as const;
