import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/lib/i18n/request.ts');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Menu photos for AI recipe drafts are up to 5 MB (src/modules/recipes/actions.ts).
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  // People type /pricing: the prices are a part of the home page.
  async redirects() {
    return [{ source: '/pricing', destination: '/#pricing', permanent: false }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // HTTPS only for two years once the browser has seen the site (Cloudflare serves HTTPS).
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          // The microphone is used for voice entry (purchases, waste); the camera scans a customer's
          // member-card QR at the till (ADR 0042); the branch page asks for the location to set the weather spot
          // (ADR 0051); the card checkout (Paddle, ADR 0068) may offer Apple Pay and Google Pay inside its own
          // window; nothing else needs device access.
          {
            key: 'Permissions-Policy',
            value:
              'camera=(self), microphone=(self), geolocation=(self), payment=(self "https://buy.paddle.com" "https://sandbox-buy.paddle.com"), usb=()',
          },
          // A narrow CSP that cannot break Next's inline scripts: no framing, no plugins, no base hijack,
          // forms post only to this site. A full script-src policy needs nonces (Run by hand, SECURITY.md).
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
          },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
