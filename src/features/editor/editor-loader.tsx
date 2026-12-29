'use client';

import dynamic from 'next/dynamic';

/** The editor needs a real browser, so the server sends this outline and the text fills in at once. */
export const EditorLoader = dynamic(() => import('./editor-screen').then((module) => module.EditorScreen), {
  ssr: false,
  loading: () => (
    <div role="status" aria-label="Opening the document" className="min-h-dvh">
      <div className="h-14 border-b border-rule bg-rail" />
      <div className="mx-auto mt-8 h-[70dvh] max-w-[760px] animate-pulse rounded-sm bg-page shadow-page" />
    </div>
  ),
});
