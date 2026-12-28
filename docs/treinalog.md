# TreinaLog

Cursos curtos em vídeo, com três perguntas e certificado.

- **Textos dos vídeos:** `src/lib/roteiros.json`. A mesma fonte gera a narração, as cenas e o resumo na tela.
- **Perguntas e fontes:** `src/lib/courses.ts`. O gabarito fica só no banco, em `private.course_key`. Ao mudar uma pergunta, crie uma migração com o gabarito novo.
- **Vídeos:** `public/treinalog`. Para refazer: `scripts/treinalog/voz.py` cria a narração e `scripts/treinalog/montar.mjs` monta o vídeo.
- **Voz:** `pt_BR-faber-medium`, do projeto Piper, treinada com dados CC0. A tela informa que a voz é de IA.
- **Certificado:** PDF em `src/lib/certificate-pdf.ts`, com conferência pública em `/certificado/<código>`. Mostra só nome, curso e data.
- **Limite:** são cursos livres. Não prometa reconhecimento do MEC nem equivalência a curso obrigatório. Regras de trânsito e nota fiscal mudam: revise uma vez por ano.
