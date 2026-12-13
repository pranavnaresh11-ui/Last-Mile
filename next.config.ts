import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server code reads these with fs + path.join(process.cwd(), ...), which file tracing cannot follow.
  // Pages (alert page, Studio, Honesty Center, Break-it) read content/, data/metrics, data/harness and
  // data/fcc on the server too, so every route gets them (about 4.5 MB in total).
  outputFileTracingIncludes: {
    "/**": ["./data/**", "./content/**"],
  },
  outputFileTracingExcludes: {
    "/**": ["./data/harness/cache/**", "./data/demo/cache/**", "./data/*/raw/**"],
  },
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
