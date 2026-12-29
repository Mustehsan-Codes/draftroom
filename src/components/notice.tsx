import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** A message that stands in for content: an empty list, a missing page, a failure. */
export function Notice({ icon: Icon, title, text, heading: Heading = 'h2', children }: {
  icon: LucideIcon; title: string; text: ReactNode; heading?: 'h1' | 'h2'; children?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center text-center">
      <span className="grid size-14 place-items-center rounded-panel bg-green-wash text-green"><Icon size={26} strokeWidth={1.75} aria-hidden /></span>
      <Heading className="mt-5 text-xl font-semibold tracking-tight">{title}</Heading>
      <p className="mt-1.5 text-pencil">{text}</p>
      {children && <div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

/** The same, as a page of its own. */
export function NoticePage(props: Parameters<typeof Notice>[0]) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-lg rounded-dialog bg-page px-6 py-12 shadow-page sm:px-10"><Notice heading="h1" {...props} /></div>
    </main>
  );
}
