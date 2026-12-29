import type { NextConfig } from "next";

// Headers every response gets, pages, assets and the /api proxy alike. The Content Security Policy
// varies per request, so src/proxy.ts sets it.
export const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  // frame-ancestors in the CSP does the same for current browsers.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  // HTTPS only, for a year, once a browser has seen the site over HTTPS (ignored over plain HTTP).
  // Production builds only, so local HTTP on another port is never pinned.
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
    : []),
];

// No page takes a body, so a call with one goes to the home page, before src/proxy.ts. For a call that goes on to
// there, Next.js keeps the body, and prints the address when the body is over its limit. An address can hold a
// number plate (#268, #388). The calls to /api go there only when they name a server action.
const WITH_A_BODY = [
  { type: "header" as const, key: "content-length", value: ".*[1-9].*" },
  { type: "header" as const, key: "transfer-encoding" },
].flatMap((body) => [
  { source: "/((?!api(?:/|$)).*)", has: [body], destination: "/", statusCode: 303 as const },
  {
    source: "/:path*",
    has: [body, { type: "header" as const, key: "next-action" }],
    destination: "/",
    statusCode: 303 as const,
  },
]);

const nextConfig: NextConfig = {
  // The container ships the minimal standalone server (`node server.js`).
  output: "standalone",
  // No X-Powered-By: it tells a scanner which framework to try.
  poweredByHeader: false,
  // Next.js 16's caching model: pages are static unless they read request data or opt out.
  cacheComponents: true,
  partialPrefetching: true,
  // agentRules (on by default) keeps the AGENTS.md block that points coding agents at the docs in
  // node_modules/next/dist/docs/. Agent feedback, which has agents draft issue reports for
  // Next.js, stays off: create-next-app turns it on, so say so explicitly.
  //
  // For a call that src/proxy.ts sees, Next.js keeps the body in memory, 10 MB of it by default, so 30 calls to a
  // page could stop the server (#388). The redirects below come first and stop such a call. This is for one that
  // they miss.
  experimental: { agentFeedback: false, proxyClientMaxBodySize: 1024 },
  // Only the pictures that the build holds. Next.js prints the address of a picture that it cannot fetch, so
  // any other address is refused before that (#268). Every next/image here gets an imported file.
  images: { localPatterns: [{ pathname: "/_next/static/media/**" }] },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  async redirects() {
    return [
      ...WITH_A_BODY,
      // These now open in the chat. Old addresses go there too.
      { source: "/compare", destination: "/", permanent: false },
      { source: "/quote", destination: "/#quote", permanent: false },
      { source: "/rights", destination: "/#rights", permanent: false },
      // The car page and the report card page are gone. Their old addresses hold a number plate, which
      // the destination leaves out: Next.js adds no path part to a redirect that does not name it.
      { source: "/cases/:path*", destination: "/", permanent: false },
    ];
  },
  // Tailwind v4 through Turbopack's loader, as create-next-app 16.4 sets it up.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
