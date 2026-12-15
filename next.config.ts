import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@neon/config", "@neon/env", "pg"],
};

export default nextConfig;
