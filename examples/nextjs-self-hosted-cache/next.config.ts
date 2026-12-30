import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Without this, Next.js picks the root of this monorepo and nests the standalone server
  outputFileTracingRoot: __dirname,
  cacheComponents: true,
  partialPrefetching: true,
  cacheHandlers: {
    remote: require.resolve("./cache-handler.js"),
  },
};

export default nextConfig;
