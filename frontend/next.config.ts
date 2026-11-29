import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // The backend is a sibling package. Turbopack must treat their common
  // parent as its workspace root to resolve the server-side imports.
  turbopack: {
    root: path.join(import.meta.dirname, ".."),
  },
  /**
   * Old and alternative addresses, kept working because they have been
   * typed, shared and bookmarked. Each one sends the visitor to the page
   * that now does that job, query string included.
   *
   * Temporary (307), not permanent: browsers remember a permanent redirect
   * forever, so if one of these addresses ever needs to become a real page
   * again, people who visited once would never see it.
   *
   * The US spelling "organizer" maps onto the matching page. Its sign-in,
   * sign-up and setup screens live under /organiser, so those go there;
   * everything else under it was a dashboard page and goes to /dashboard.
   * Order matters: the first rule that matches wins.
   */
  async redirects() {
    return [
      { source: "/organizer", destination: "/organiser", permanent: false },
      {
        source: "/organizer/:page(login|register|setup)",
        destination: "/organiser/:page",
        permanent: false,
      },
      { source: "/organizer/dashboard", destination: "/dashboard", permanent: false },
      {
        source: "/organizer/:path*",
        destination: "/dashboard/:path*",
        permanent: false,
      },
      { source: "/my-tickets", destination: "/my-events", permanent: false },
      { source: "/my-tickets/:path*", destination: "/my-events", permanent: false },
      // /tickets has only /tickets/recover under it; the bare address 404'd.
      { source: "/tickets", destination: "/my-events", permanent: false },
      { source: "/home", destination: "/", permanent: false },
    ];
  },
  images: {
    // Only our own blob storage is optimisable. Allowing arbitrary hosts here
    // would turn the image optimizer into an open proxy that anyone could
    // point at any URL on the internet at our expense; cover images from
    // other hosts (legacy pasted URLs) render through a plain <img> instead —
    // see isOptimizable() in lib/storage.ts.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.public.blob.vercel-storage.com",
      },
    ],
  },
};

export default nextConfig;
