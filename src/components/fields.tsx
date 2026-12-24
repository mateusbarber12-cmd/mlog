export function Input({ name, label, hint, ...props }: { name: string; label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="label" htmlFor={props.id ?? name}>{label}</label>
      <input id={name} name={name} className="field" aria-describedby={hint ? `${name}-dica` : undefined} {...props} />
      {hint && <p id={`${name}-dica`} className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}
export function Select({ name, label, empty, options, id = name, defaultValue, required }: { required?: boolean; defaultValue?: string | number | null; name: string; label: string; empty?: string; options: { value: string | number; label: string }[]; id?: string }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} name={name} required={required} className="field" defaultValue={defaultValue ?? undefined}>
        {empty && <option value="">{empty}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}
export function Card({ title, intro, children, id }: { id?: string; title: string; intro?: string; children: React.ReactNode }) {
  return <section id={id} className="mt-4 bg-white p-5 sm:p-6"><h2 className="text-2xl">{title}</h2>{intro && <p className="mt-1 max-w-3xl text-muted">{intro}</p>}<div className="mt-4">{children}</div></section>;
}
