import type { MetadataRoute } from "next";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/para-empresas", "/para-profissionais", "/sobre", "/contato", "/privacidade", "/criar-conta"].map((p) => ({ url: `${site}${p}` }));
}
