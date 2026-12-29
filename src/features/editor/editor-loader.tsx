'use client';

import dynamic from 'next/dynamic';
import { EditorSkeleton } from './editor-skeleton';

/** The editor needs a real browser, so the server sends its outline and the text fills in at once. */
export const EditorLoader = dynamic(() => import('./editor-screen').then((module) => module.EditorScreen), { ssr: false, loading: EditorSkeleton });
