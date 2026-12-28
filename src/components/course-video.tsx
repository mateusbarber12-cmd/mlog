/** Vídeo de uma aula. O arquivo fica em public/treinalog. */
export function CourseVideo({ file, title, className = "" }: { file: string; title: string; className?: string }) {
  return <video controls playsInline preload="none" poster={`/treinalog/${file}.jpg`} aria-label={`Vídeo: ${title}`} className={`aspect-9/16 w-full rounded-[1.75rem] bg-[#0c2a46] object-cover shadow-xl ${className}`}><source src={`/treinalog/${file}.mp4`} type="video/mp4" />Seu navegador não abre este vídeo. O texto está logo abaixo.</video>;
}
