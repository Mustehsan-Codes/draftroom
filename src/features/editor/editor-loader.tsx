'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { EditorSkeleton } from './editor-skeleton';

/** One function for both uses below, so that code fetched ahead of time is the code the page then runs. */
const loadEditor = () => import('./editor-screen').then((module) => module.EditorScreen);

/** The editor needs a real browser, so the server sends its outline and the text fills in at once. */
export const EditorLoader = dynamic(loadEditor, { ssr: false, loading: EditorSkeleton });

/**
 * Fetches the editor's code once the documents are on screen. It is the largest download of the app, and on a slow
 * connection the first document would otherwise open several seconds after the click. It waits for the list, because
 * on such a connection the two would slow each other down.
 */
export function usePreloadedEditor(listIsThere: boolean): void {
  useEffect(() => {
    if (!listIsThere) return;
    const timer = setTimeout(() => {
      // A failure doesn't matter here: opening a document tries again.
      loadEditor().catch(() => undefined);
    }, 200);
    return () => clearTimeout(timer);
  }, [listIsThere]);
}
