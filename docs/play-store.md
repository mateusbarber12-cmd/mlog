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
- **Descrição curta:** Diárias e viagens para motoristas e ajudantes com MEI ou CNPJ na Bahia.
- **Categoria:** Negócios. **Gratuito**, sem anúncios nem compras.
- **Política de privacidade:** https://mlogsolucoes.com.br/privacidade
- **Exclusão de conta:** https://mlogsolucoes.com.br/excluir-conta

**Descrição completa:**

> O MotoristaLog conecta motoristas e ajudantes autônomos a empresas que precisam de diárias e viagens na Bahia.
>
> • Veja local, datas e valor antes de se candidatar
> • Receba ofertas das cidades que você atende
> • Registre o início e envie o comprovante pelo celular
> • Acompanhe o que foi liberado e o que falta receber
>
> Para participar, crie sua conta, envie os documentos e aguarde a análise da MLOG. É preciso ter MEI ou CNPJ. Motoristas precisam de CNH válida na categoria do veículo.
>
> O cadastro é gratuito. A taxa da MLOG é cobrada da empresa e não é descontada do valor do profissional. O cadastro não garante trabalho: as ofertas dependem das empresas e da sua região.

## Segurança dos dados (formulário do Play Console)

Dados coletados, todos ligados à pessoa e usados para o funcionamento do aplicativo e a gestão da conta:

| Tipo | O quê | Obrigatório |
|---|---|---|
| Informações pessoais | nome, e-mail, telefone, cidade, CPF, CNPJ, CNH | sim |
| Informações financeiras | chave Pix, histórico de serviços e repasses | sim |
| Fotos e arquivos | documentos e comprovantes enviados | sim |

- Dados cifrados em trânsito: sim. A pessoa pode pedir a exclusão: sim.
- Compartilhamento: a empresa contratante vê nome, telefone e CNH de quem aceitou o serviço dela.
- Não coleta localização, contatos nem dados de publicidade.

## Antes de enviar

1. Confirmação de cadastro por e-mail funcionando.
2. Conta de demonstração aprovada, para o Google revisar as telas internas.
3. Teste do APK em um aparelho real.
4. Conta pessoal nova: teste fechado com pelo menos 12 pessoas por 14 dias seguidos.
