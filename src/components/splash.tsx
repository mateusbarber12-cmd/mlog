import { SLOGAN } from "@/lib/brand";
import { Logo } from "./logo";

/** Liga a abertura só no aplicativo instalado e uma vez por uso. Roda antes da primeira pintura, para não piscar. */
const start = `try{var d=document.documentElement;if((matchMedia("(display-mode: standalone)").matches||navigator.standalone)&&!sessionStorage.getItem("abertura")){sessionStorage.setItem("abertura","1");d.dataset.splash="on"}}catch(e){}`;

/** Tela de abertura: a marca da Mlog, a frase e um caminhão andando na estrada, que parte quando o aplicativo abre. Some sozinha, só com CSS. */
export function Splash() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: start }} />
      <div aria-hidden className="splash">
        <div className="splash-logo"><Logo dark className="h-24" /></div>
        <p className="splash-text">{SLOGAN[0]} <span className="text-brand">{SLOGAN[1]}</span></p>
        <div className="splash-road">
          <svg viewBox="0 0 96 46" className="splash-truck" fill="none"><rect x="1" y="2" width="58" height="34" rx="4" fill="#fff" /><path d="M62 12h15l14 13v11H62z" fill="#f47a20" /><path d="M69 16h7l9 9H69z" fill="#0c2a46" />
            {[18, 76].map((x) => <g key={x} className="splash-wheel"><circle cx={x} cy="37" r="7.5" fill="#0c2a46" stroke="#fff" strokeWidth="3" /><path d={`M${x} 33v8M${x - 4} 37h8`} stroke="#fff" strokeWidth="1.5" /></g>)}</svg>
        </div>
      </div>
    </>
  );
}
