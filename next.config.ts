import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Yjs is listed because pages and API routes must share one copy of it.
  serverExternalPackages: ['@react-pdf/renderer', 'happy-dom', 'mammoth', 'pg', 'yjs'],
  // The PDF export reads its fonts from disk, which the build can't see by itself.
  outputFileTracingIncludes: { '/api/documents/[[]id[]]/export': ['./assets/fonts/*.ttf'] },
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
  ],
  // A document fetched ahead of a click is used for half a minute at most.
  experimental: { staleTimes: { static: 30 } },
  // Folders above this one may hold lockfiles of their own, so the root is named.
  turbopack: { root: import.meta.dirname },
  outputFileTracingRoot: import.meta.dirname,
};

export default nextConfig;
