import type { MetadataRoute } from "next";
import { siteServices } from "@/lib/site-services";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/para-empresas", "/para-profissionais", "/terceirizacao", "/sobre", "/contato", "/privacidade", "/excluir-conta", "/criar-conta", ...siteServices.map((s) => `/servicos/${s.slug}`)].map((p) => ({ url: `${site}${p}` }));
}
