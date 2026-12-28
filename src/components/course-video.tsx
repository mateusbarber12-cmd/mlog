import type { Course } from "@/lib/courses";

export function CourseVideo({ course, className = "" }: { course: Pick<Course, "id" | "title">; className?: string }) {
  return <video controls playsInline preload="none" poster={`/treinalog/${course.id}.jpg`} aria-label={`Vídeo: ${course.title}`} className={`aspect-9/16 w-full rounded-[1.75rem] bg-[#0c2a46] object-cover shadow-xl ${className}`}><source src={`/treinalog/${course.id}.mp4`} type="video/mp4" />Seu navegador não abre este vídeo. O texto está logo abaixo.</video>;
}
