'use client';

import { CloudAlert } from 'lucide-react';
import { NoticePage } from '@/components/notice';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <NoticePage icon={CloudAlert} title="Something went wrong" text="This page couldn’t be loaded. Your documents are safe.">
      <Button variant="primary" onClick={reset}>Try again</Button>
    </NoticePage>
  );
}
