'use client';

import { Tooltip as RadixTooltip } from 'radix-ui';
import { useRef, useState, type ReactNode } from 'react';

const Bubble = ({ children }: { children: ReactNode }) => (
  <RadixTooltip.Portal>
    <RadixTooltip.Content sideOffset={6} collisionPadding={8} className="z-60 max-w-80 animate-appear rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium wrap-anywhere text-white">
      {children}
    </RadixTooltip.Content>
  </RadixTooltip.Portal>
);

export function Tooltip({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <Bubble>{label}</Bubble>
    </RadixTooltip.Root>
  );
}

/** One line that ends in "…" when there is no room for all of it. Only then does a tooltip show the full text. */
export function OneLine({ text, children = text }: { text: string; children?: ReactNode }) {
  const line = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  // Both numbers are rounded, so a difference of one means nothing.
  const isCut = () => line.current !== null && line.current.scrollWidth > line.current.clientWidth + 1;
  return (
    <RadixTooltip.Root open={open} onOpenChange={(next) => setOpen(next && isCut())}>
      <RadixTooltip.Trigger asChild><span ref={line} className="block truncate">{children}</span></RadixTooltip.Trigger>
      <Bubble>{text}</Bubble>
    </RadixTooltip.Root>
  );
}
