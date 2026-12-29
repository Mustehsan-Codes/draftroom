'use client';

import { EditorContent, type Editor } from '@tiptap/react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import { A4 } from '@/shared/page';

/*
 * Lays the text out on A4 pages without touching the document, so nothing about pages is saved or shared.
 *
 * Empty floats stand before the text: one as tall as a page's text and without any width, then one as wide as the
 * page that holds the bottom margin, the gap and the next page's top margin. Lines can't overlap a float, so the
 * browser itself carries every line that doesn't fit over to the next page, inside paragraphs and lists too.
 * What is left for us is to count how many pages the text needs.
 */

const GAP = 20;
const TEXT_HEIGHT = A4.height - 2 * A4.margin;
/** From the top of one page to the top of the next. */
const STEP = A4.height + GAP;
/** On anything narrower, A4 would be too small to read. The text then fills the screen as one long page. */
const NARROWEST = 600;

export interface Place {
  page: number;
  pages: number;
}

interface PagesProps {
  editor: Editor;
  /** Tells which page is in view. `null` when the screen is too narrow for pages. */
  onPlace: (place: Place | null) => void;
}

export function Pages({ editor, onPlace }: PagesProps) {
  const desk = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number>(A4.width);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const paged = width >= NARROWEST;
  const zoom = paged ? Math.min(1, (width - 16) / A4.width) : 1;

  useLayoutEffect(() => {
    const element = desk.current!;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const text = sheet.current?.querySelector('.document');
    if (!paged || !text) return;
    const measure = () => {
      const last = text.lastElementChild;
      if (!last) return;
      const box = text.getBoundingClientRect();
      const used = (last.getBoundingClientRect().bottom - box.top) * ((A4.width - 2 * A4.margin) / box.width);
      const beyond = used - pages * STEP;
      setPages(beyond > 0 ? pages + Math.ceil(beyond / TEXT_HEIGHT) : Math.max(1, Math.ceil(used / STEP)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    editor.on('update', measure);
    document.fonts.addEventListener('loadingdone', measure);
    return () => {
      observer.disconnect();
      editor.off('update', measure);
      document.fonts.removeEventListener('loadingdone', measure);
    };
  }, [editor, paged, pages]);

  const shown = Math.min(page, pages);
  useEffect(() => onPlace(paged ? { page: shown, pages } : null), [onPlace, paged, shown, pages]);

  const onScroll = () => {
    const { scrollTop, clientHeight } = desk.current!;
    setPage(Math.max(1, Math.ceil((scrollTop + clientHeight / 2) / (STEP * zoom))));
  };

  const size: CSSProperties = paged
    ? { zoom, width: A4.width, height: pages * STEP - GAP, padding: `${A4.margin}px ${A4.margin}px 0`, '--text-height': `${pages * STEP - GAP - 2 * A4.margin}px` } as CSSProperties
    : {};

  return (
    <main ref={desk} onScroll={onScroll} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto scroll-smooth sm:mask-t-from-[calc(100%-1rem)]">
      <div className={cn(paged ? 'overflow-clip py-4' : 'min-h-full bg-page px-5 py-8')}>
        <div ref={sheet} className={cn(paged && 'sheet')} style={size}>
          <div aria-hidden>
            {paged && Array.from({ length: pages }, (_, index) => (
              <Fragment key={index}>
                <div className="sheet-text" style={{ height: TEXT_HEIGHT }} />
                <div className="sheet-end" style={{ '--margin': `${A4.margin}px`, '--gap': `${GAP}px` } as CSSProperties}>
                  <div className="sheet-foot">Page {index + 1} of {pages}</div>
                  <div className="sheet-head" />
                </div>
              </Fragment>
            ))}
          </div>
          <EditorContent editor={editor} />
        </div>
      </div>
    </main>
  );
}
