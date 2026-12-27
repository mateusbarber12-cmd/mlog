# Notificações na tela do celular

Usa Web Push, sem custo por mensagem. Cada aviso gravado em `notifications` entra em `private.push_items` para quem ativou um aparelho. O banco acorda `/api/notificacoes`, e o site busca a fila, cifra e entrega ao serviço da Apple, do Google, da Mozilla ou da Microsoft.

- **Android:** Chrome ou aplicativo. **iPhone:** iOS 16.4 ou mais novo, com o aplicativo na Tela de Início e aberto pelo ícone.
- **Ativar e testar:** Início ou Avisos, **Ativar notificações** e **Enviar teste**.
- **Sair da conta** desliga o aparelho. Quem entrar por último é quem recebe, em até 5 aparelhos.
- **Falha:** tenta de novo a cada minuto, até quatro vezes, e descarta após seis horas. Aparelho que não existe mais é apagado.
- **Avisos da equipe** (cotação, cadastro novo) continuam só por e-mail.

## Chaves

| Onde | Nome | Conteúdo |
|---|---|---|
| Vercel | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Par gerado com `npx web-push generate-vapid-keys` |
| Vercel | `PUSH_KEY` | Valor aleatório de 32 bytes |
| Vault do Supabase | `push_key` | O mesmo valor de `PUSH_KEY` |
| Vault do Supabase | `push_url` | `https://mlogsolucoes.com.br/api/notificacoes` |

Trocar o par VAPID desliga todos os aparelhos: cada pessoa precisa ativar de novo.
