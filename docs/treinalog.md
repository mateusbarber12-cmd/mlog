# TreinaLog

Cursos em aulas curtas. Cada aula tem vídeo e uma pergunta; no fim, prova e certificado com QR Code.

- **Cursos:** Boas-vindas e Integração (em `/conta/integracao`), Entrega de carga fracionada e Como emitir a nota fiscal.
- **Textos dos vídeos e perguntas das aulas:** `src/lib/roteiros.json`. A mesma fonte gera a narração, as cenas e o resumo na tela.
- **Prova final e fontes:** `src/lib/courses.ts`. Os gabaritos ficam só no banco: `private.lesson_key` (aulas) e `private.course_key` (prova). Ao mudar uma pergunta, crie uma migração com o gabarito novo.
- **Vídeos:** `public/treinalog/<curso>-<aula>.mp4`. Para refazer: `scripts/treinalog/voz.py` (narração), `montar.mjs` (vídeo) e `duracoes.mjs` (tempo mostrado na tela).
- **Voz:** Supertonic 3, voz F3, pelo sherpa-onnx. A tela e o vídeo informam que a voz é de IA.
- **Certificado:** PDF em `src/lib/certificate-pdf.ts`, com conferência pública em `/certificado/<código>`. Mostra só nome, curso e data.
- **Direção defensiva:** saiu do catálogo. Quem já concluiu continua com o certificado válido.
- **Limite:** são cursos livres. Não prometa reconhecimento do MEC nem equivalência a curso obrigatório. As regras da nota fiscal mudam: revise uma vez por ano com um contador.
