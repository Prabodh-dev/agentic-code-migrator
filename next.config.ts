import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The validation route loads the TypeScript compiler at runtime. Keeping it
  // external stops the bundler from trying to inline it.
  serverExternalPackages: ["typescript"],
};

export default nextConfig;
