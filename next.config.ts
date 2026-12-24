import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '4mb',
    },
  },
  async redirects() {
    return [
      { source: '/home', destination: '/', permanent: true },
      // Retired V1 PrePass segment pages: old bookmarks land on the Reporting v2 page (query string such as dates is kept).
      { source: '/dashboard/smb', destination: '/dashboard/reporting-v2/smb', permanent: false },
      { source: '/dashboard/abm', destination: '/dashboard/reporting-v2/abm', permanent: false },
      { source: '/dashboard/fd360', destination: '/dashboard/reporting-v2/compliance', permanent: false },
      // FD360 is called Compliance on screen: links saved with the old address keep working.
      { source: '/dashboard/reporting-v2/fd360', destination: '/dashboard/reporting-v2/compliance', permanent: false },
      {
        source: '/about-us-8540',
        destination: '/about-us',
        permanent: true,
      },
      { source: '/contact', destination: '/eic-schedule-demo', permanent: true },
      { source: '/contact-7506', destination: '/eic-schedule-demo', permanent: true },
      { source: '/schedule-demo', destination: '/eic-schedule-demo', permanent: true },
      { source: '/schedule-demo-5528', destination: '/eic-schedule-demo', permanent: true },
      { source: '/faq-4038', destination: '/faq', permanent: true },
      { source: '/post/:slug', destination: '/resources/:slug', permanent: true },
      {
        source: '/metrics-to-track-download',
        destination: '/resources/b2b-advertising-metrics-that-matter',
        permanent: true,
      },
      {
        source: '/roi-calculator-9280',
        destination: '/resources/eic-agency-calculating-profitable-roi',
        permanent: true,
      },
      { source: '/thankyou', destination: '/thankyou-schedule', permanent: true },
      {
        source: '/resources/author/6733ded6545474bf7bec4cdc',
        destination: '/resources',
        permanent: true,
      },
      { source: '/resources/category/click-and-mortar', destination: '/resources', permanent: true },
      { source: '/resources/category/b2b', destination: '/resources', permanent: true },
    ];
  },
  serverExternalPackages: ['@sparticuz/chromium', 'puppeteer-core'],
  turbopack: {
    root: process.cwd(),
  },
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: {
    '/api/dashboard/spartaco/pdf': ['node_modules/@sparticuz/chromium/bin/**'],
    '/api/dashboard/prepass/pdf': ['node_modules/@sparticuz/chromium/bin/**'],
    '/api/creative-studio': [
      // Native child require is opaque to tracing: ship package metadata/CJS and dependencies.
      ...['@sparticuz/chromium', 'tar-fs', 'tar-stream', 'pump', 'end-of-stream',
        'once', 'wrappy', 'streamx', 'fast-fifo', 'b4a', 'text-decoder',
        'bare-events', 'bare-fs', 'bare-os', 'bare-path', 'bare-stream',
        'bare-url', 'events-universal', 'teex'].map(name => `node_modules/${name}/**`),
      'assets/creative-studio/OFL.txt',
      'assets/creative-studio/Montserrat.ttf',
      'assets/creative-studio/eic-primary.svg',
    ],
  },
};

export default nextConfig;
