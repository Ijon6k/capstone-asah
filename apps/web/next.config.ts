import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  // Rewrites untuk pengembangan lokal jika memanggil langsung tanpa Caddy proxy
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${process.env.INTERNAL_API_URL || "http://codeva_api:4000"}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
