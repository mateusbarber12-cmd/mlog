# MotoristaLog na Play Store

O aplicativo Android fica em `android/`. Ele abre `https://mlogsolucoes.com.br/conta/inicio` em tela cheia (Trusted Web Activity). Toda melhoria publicada no site aparece no aplicativo, sem nova versão na loja.

- **Identificador:** `br.com.mlogsolucoes.motoristalog`. Não pode mudar depois da primeira publicação.
- **Versão:** `versionCode` em `android/app/build.gradle`. Aumente a cada envio.

## Gerar o pacote

Precisa do JDK 17 ou mais novo, Gradle 8.13 ou mais novo e do Android SDK 36. A chave de envio e a senha ficam com o dono do projeto, nunca no repositório.

```bash
cd android && MLOG_KEYSTORE=/caminho/mlog-upload.jks MLOG_KEYSTORE_PASSWORD=... gradle :app:bundleRelease
```

## Tela cheia

`public/.well-known/assetlinks.json` liga o site ao aplicativo. Ele já tem a impressão digital da chave de envio. Depois do primeiro envio, copie do Play Console a impressão SHA-256 da **chave de assinatura do app** e acrescente à lista. Sem isso, o aplicativo da loja mostra a barra do navegador.

## Ficha da loja

- **Nome:** MotoristaLog
- **Descrição curta:** Diárias, viagens e cargas para motoristas e ajudantes na Bahia.
- **Categoria:** Negócios. **Gratuito**, sem anúncios nem compras.
- **Política de privacidade:** https://mlogsolucoes.com.br/privacidade
- **Exclusão de conta:** https://mlogsolucoes.com.br/excluir-conta

**Descrição completa:**

> O MotoristaLog conecta motoristas e ajudantes autônomos a empresas que precisam de diárias, viagens e cargas na Bahia.
>
> • Veja local, datas e valor antes de se candidatar
> • Receba no celular as ofertas das cidades que você atende
> • Agregue seu veículo e receba cargas como transportador autônomo (TAC)
> • Registre o início e envie o comprovante pelo celular
> • Acompanhe o que foi liberado e o que falta receber
> • Veja suas diárias feitas, seus pontos e suas avaliações
>
> Para participar, crie sua conta, envie os documentos e aguarde a análise da MLOG. É preciso ter MEI ou CNPJ. Motoristas precisam de CNH válida na categoria do veículo.
>
> O cadastro é gratuito. A taxa da MLOG é cobrada da empresa e não é descontada do valor do profissional. O cadastro não garante trabalho: as ofertas dependem das empresas e da sua região.

## Segurança dos dados (formulário do Play Console)

Dados coletados, todos ligados à pessoa e usados para o funcionamento do aplicativo e a gestão da conta:

| Tipo | O quê | Obrigatório |
|---|---|---|
| Informações pessoais | nome, e-mail, telefone, cidade, CPF, CNPJ, CNH, RNTRC e placa do veículo | sim |
| Informações financeiras | chave Pix, histórico de serviços e repasses | sim |
| Fotos e arquivos | documentos e comprovantes enviados | sim |
| Fotos | foto de perfil | não |
| Identificador do aparelho | endereço de envio das notificações, se a pessoa ativar | não |

- Dados cifrados em trânsito: sim. A pessoa pode pedir a exclusão: sim.
- Compartilhamento: a empresa contratante vê nome, foto, avaliações e categoria da CNH de quem se candidata, e o telefone e a placa de quem aceitou o serviço dela.
- Não coleta localização, contatos nem dados de publicidade.

## Notificações

O pacote pede a permissão de notificações do Android e entrega os avisos do site com o nome e o ícone do aplicativo (`DelegationService`).

## Antes de enviar

1. Confirmação de cadastro por e-mail funcionando.
2. Conta de demonstração aprovada, para o Google revisar as telas internas.
3. Teste do APK em um aparelho real.
4. Conta pessoal nova: teste fechado com pelo menos 12 pessoas por 14 dias seguidos.
