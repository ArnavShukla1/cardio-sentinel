import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components is off: every page shows live patient data, so there is nothing to prerender.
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
