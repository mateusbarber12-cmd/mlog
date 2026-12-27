# Avisos por e-mail

Os gatilhos do banco enfileiram avisos em `private.email_items`. O agendamento `mlog-avisos` (pg_cron, a cada minuto) junta os avisos de cada pessoa e envia pelo Resend com `pg_net`. Oferta nova avisa na hora quem pode fazer o serviço, e várias publicadas juntas viram um aviso só. O `mlog-ofertas-do-dia` roda às 7h na Bahia e cobre quem ainda não foi avisado, como quem foi aprovado depois.

- **Chave:** segredo `resend_api_key` no Vault do Supabase, só de envio e só para o domínio. Sem ela, nada é enviado.
- **Limites:** 70 e-mails de aviso por dia, 20 por pessoa, um a cada 10 minutos. O plano gratuito do Resend permite 100 por dia, e o restante fica para confirmação de cadastro e senha. Ao contratar um plano maior, ajuste `private.send_email_alerts`.
- **Não enviado:** avisos já lidos na plataforma, com mais de três dias, ou de quem desligou os e-mails.
- **Restauração em outro projeto:** crie de novo o segredo `resend_api_key`.

Conferir os últimos envios:

```sql
select created_at, status, attempts, error from private.email_batches order by created_at desc limit 20;
```
