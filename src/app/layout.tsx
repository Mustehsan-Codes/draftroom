import type { Metadata, Viewport } from 'next';
import { Instrument_Sans, Literata } from 'next/font/google';
import type { ReactNode } from 'react';
import { PRODUCT } from '@/shared/product';
import { Providers } from './providers';
import './globals.css';

const interfaceFont = Instrument_Sans({ subsets: ['latin'], variable: '--font-interface', display: 'swap' });
const documentFont = Literata({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-document', display: 'swap' });

export const metadata: Metadata = {
  title: { default: PRODUCT.name, template: `%s · ${PRODUCT.name}` },
  description: PRODUCT.tagline,
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#eceeec' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${interfaceFont.variable} ${documentFont.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
