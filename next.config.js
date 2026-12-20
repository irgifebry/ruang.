/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,

  // Solar ships one module per icon; this lets Next tree-shake the barrel
  // instead of pulling the whole set into the client bundle.
  experimental: {
    optimizePackageImports: ['@solar-icons/react'],
  },

  async headers() {
    /**
     * A baseline CSP.
     *
     * `script-src` still needs `'unsafe-inline'`: Next injects its own inline
     * bootstrap/flight scripts and the two pre-paint scripts in `layout.jsx`
     * are inline by design. A nonce-based policy would deopt every route to
     * dynamic, which is a worse trade for this app. What this policy does buy
     * is the rest: no `eval`, no object/embed, no base-tag rewrite, no
     * framing, a form-action lock, and explicit allowlists for the only two
     * external origins in use (Supabase Storage and Cloudflare Turnstile).
     *
     * Only in production: `next dev` compiles with `eval`, which this policy
     * would block and turn the dev overlay into a blank page.
     */
    const supabaseOrigin = (() => {
      try {
        return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin;
      } catch {
        return 'https://*.supabase.co';
      }
    })();

    const csp = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
      "style-src 'self' 'unsafe-inline'",
      // Supabase serves uploaded avatars; Google serves the provider photo
      // Better Auth stores on "user".image. Without the second host the
      // profile picture of every Google account is blocked and renders blank.
      `img-src 'self' data: blob: ${supabaseOrigin} https://*.googleusercontent.com`,
      "font-src 'self' data:",
      `connect-src 'self' ${supabaseOrigin} https://challenges.cloudflare.com`,
      "frame-src https://challenges.cloudflare.com",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "media-src 'self'",
    ].join('; ');

    const securityHeaders = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'DENY' },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=()',
      },
      {
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains; preload',
      },
    ];

    if (process.env.NODE_ENV === 'production') {
      securityHeaders.push({ key: 'Content-Security-Policy', value: csp });
    }

    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      // Keep the authenticated app and auth/utility routes out of search
      // results. Public marketing pages (welcome, about, help) are left
      // indexable so crawlers can find them.
      {
        source: '/(login|register|reset-password|transactions|history|settings/:path*|auth/:path*|oauth/:path*)',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
    ];
  },

  // Disable Turbopack to use webpack with our alias config
  // turbopack: {},
};

module.exports = nextConfig;
