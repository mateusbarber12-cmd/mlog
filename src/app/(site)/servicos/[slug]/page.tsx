import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Checks, Closing, Faq, Photo } from "@/components/site-blocks";
import { siteServices } from "@/lib/site-services";

type Props = { params: Promise<{ slug: string }> };
const find = async (params: Props["params"]) => { const { slug } = await params; return siteServices.find((s) => s.slug === slug); };

export const dynamicParams = false;
export const generateStaticParams = () => siteServices.map(({ slug }) => ({ slug }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await find(params);
  return s ? { title: s.title, description: s.description } : {};
}

export default async function Page({ params }: Props) {
  const s = await find(params);
  if (!s) notFound();
  return (
    <>
      <section className="wrap grid items-center gap-10 py-12 md:py-16 lg:grid-cols-2">
        <div>
          <h1>{s.heading}</h1>
          <p className="lead">{s.lead}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/criar-conta?perfil=empresa" className="btn-main">Quero contratar</Link>
            <Link href="/contato?perfil=empresa" className="btn-line">Falar com a MLOG</Link>
          </div>
        </div>
        <Photo src={s.photo} alt={s.photoAlt} />
      </section>
      <section className="wrap grid gap-6 pt-8 md:grid-cols-2">
        <div className="rounded-3xl border border-[#e6e6e6] p-7 md:p-10"><h2 className="md:text-3xl!">Para que serve</h2><Checks items={s.tasks} /></div>
        <div className="rounded-3xl border border-[#e6e6e6] p-7 md:p-10"><h2 className="md:text-3xl!">O que você informa</h2><Checks items={s.inform} /></div>
      </section>
      <Faq title="Dúvidas comuns" items={s.faq} />
      <nav aria-label="Outros serviços" className="wrap pb-16">
        <h2 className="text-2xl!">Outros serviços</h2>
        <ul className="mt-5 flex flex-wrap gap-3">{siteServices.filter((x) => x.slug !== s.slug).map((x) => <li key={x.slug}><Link href={`/servicos/${x.slug}`} className="btn-line">{x.name}</Link></li>)}</ul>
      </nav>
      <Closing title="Publique seu primeiro serviço" href="/criar-conta?perfil=empresa" button="Quero contratar" />
    </>
  );
}
