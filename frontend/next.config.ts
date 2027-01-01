import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactCompiler: false,
  experimental: { cpus: 2, useTypeScriptCli: false, webpackBuildWorker: false },
};

export default nextConfig;
