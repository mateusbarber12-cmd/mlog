import type { MetadataRoute } from "next";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/conta", "/documentos", "/foto", "/exportar", "/verificar", "/nova-senha"] }, sitemap: `${site}/sitemap.xml` };
}
