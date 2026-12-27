/** Texto do contrato: linhas em maiúsculas com número são títulos. */
export const isHeading = (line: string) => /^\d+\. [^a-zà-ú]+$/.test(line.trim());
export function ContractText({ body }: { body: string }) {
  return <div className="break-words leading-relaxed">{body.split("\n").map((l, i) => l.trim() === "" ? null : isHeading(l) ? <h3 key={i} className="mb-2 mt-7 first:mt-0">{l}</h3> : <p key={i} className="mt-2">{l}</p>)}</div>;
}
