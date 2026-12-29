import { FileX2 } from 'lucide-react';
import Link from 'next/link';
import { NoticePage } from '@/components/notice';
import { linkButton } from '@/components/ui/button';

export default function NotFound() {
  return (
    <NoticePage icon={FileX2} title="This page isn’t available" text="The document may have been deleted, or it isn’t shared with the account you’re using.">
      <Link href="/documents" className={linkButton}>Go to your documents</Link>
    </NoticePage>
  );
}
