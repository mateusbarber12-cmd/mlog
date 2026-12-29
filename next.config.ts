import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";
// Só o próprio site e o Supabase. O Next usa scripts embutidos na página, por isso o unsafe-inline.
const policy = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'",
  `connect-src 'self' ${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}${dev ? " ws:" : ""}`, "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["jspdf", "jspdf-autotable"],
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  // /app é o endereço curto de instalar. O resto são funções que passaram para a terceirização. Os endereços antigos podem estar no Google.
  async redirects() {
    return [{ source: "/app", destination: "/instalar", permanent: false }, ...["auxiliar-de-logistica", "auxiliar-de-servicos-gerais", "carga-e-descarga"].map((s) => ({ source: `/servicos/${s}`, destination: "/terceirizacao", permanent: true }))];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: policy },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
