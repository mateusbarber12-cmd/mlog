import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createECDH, createHmac, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { parseBankFile } from "../src/lib/bank-file";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("Os testes só rodam no Supabase local.");
const db = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const password = "senha-teste-123";

const secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
/** Código do aplicativo autenticador (RFC 6238). */
function totp(base32 = secret) {
  const bits = [...base32].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2))), counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(counter).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, "0");
}
async function user(role?: string, twoSteps = true) {
  const email = `${role ?? "sem-perfil"}-${crypto.randomUUID()}@teste.local`;
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Pessoa de teste" } });
  if (error) throw error;
  await db.from("profiles").update({ contact_confirmed_at: new Date().toISOString() }).eq("id", data.user.id);
  if (role) expect((await db.from("staff_roles").insert({ user_id: data.user.id, role })).error).toBeNull();
  if (role && twoSteps) sql(`insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret) values (gen_random_uuid(), '${data.user.id}', 'Teste', 'totp', 'verified', now(), now(), '${secret}')`);
  return email;
}
async function login(page: Page, email: string, pass = password) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(pass);
  await page.getByRole("button", { name: "Entrar" }).click();
  if (/^(admin|finance|operations)-/.test(email) && pass === password) {
    await page.getByLabel("Código de 6 números").fill(totp());
    await page.getByRole("button", { name: "Confirmar" }).click();
  }
}

async function mailLink(request: APIRequestContext, email: string) {
  let id = "";
  await expect.poll(async () => {
    const r = await (await request.get(`http://127.0.0.1:54324/api/v1/search?query=to:${email}`)).json();
    return (id = r.messages[0]?.ID ?? "");
  }).not.toBe("");
  const mail = await (await request.get(`http://127.0.0.1:54324/api/v1/message/${id}`)).json();
  return mail.HTML.match(/href="([^"]+)"/)[1].replaceAll("&amp;", "&") as string;
}
const random = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10));
function newCpf() {
  const d = random(9);
  for (const n of [9, 10]) d.push(((d.reduce((t, x, i) => t + x * (n + 1 - i), 0) * 10) % 11) % 10);
  return d.join("");
}
function newCnpj() {
  const d = random(12);
  for (const n of [12, 13]) { const r = d.reduce((t, x, i) => t + x * (2 + ((n - 1 - i) % 8)), 0) % 11; d.push(r < 2 ? 0 : 11 - r); }
  return d.join("");
}
async function register(page: Page, request: APIRequestContext, perfil: string) {
  const email = `${perfil}-${crypto.randomUUID()}@teste.local`;
  await page.goto(`/criar-conta?perfil=${perfil}`);
  await page.getByLabel("Seu nome").fill("Pessoa de teste");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel(/Senha/).fill(password);
  await page.getByLabel(/aviso de privacidade/).check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByText("Enviamos um link")).toBeVisible();
  await page.goto(await mailLink(request, email));
  await expect(page.getByRole("heading", { name: "Complete seu cadastro" })).toBeVisible();
  return email;
}
/** Preenche os campos da etapa e avança. */
async function step(page: Page, title: string, fields: Record<string, string> = {}, next = true) {
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  for (const [k, v] of Object.entries(fields)) await page.getByLabel(k, { exact: true }).fill(v);
  if (next) await page.getByRole("button", { name: "Avançar" }).click();
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
async function switchTo(page: Page, email: string) { await page.context().clearCookies(); await login(page, email); await expect(page).toHaveURL(/\/(admin|conta|conta\/inicio)$/); }

/** Abre um item do painel da Mlog. No celular, os menos usados ficam em "Mais". */
async function panelLink(page: Page, name: string | RegExp) {
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  if (page.viewportSize()!.width < 1024) await page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: /Mais/ }).click();
  await page.getByRole("link", { name }).click();
}

/** Marca as cidades das entregas na lista de múltipla escolha. */
async function pickCities(box: Page | Locator, ...cities: string[]) {
  await box.getByRole("button", { name: /Escolher uma ou mais cidades|\/BA$|cidades escolhidas/ }).click();
  for (const c of cities) { await box.getByLabel("Buscar cidade").fill(c.split("/")[0]); await box.getByRole("checkbox", { name: c, exact: true }).check(); }
  await box.getByRole("button", { name: "Pronto" }).click();
}

test("páginas públicas abrem sem erro, sem rolagem lateral e sem link quebrado", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const seen = new Set(["/"]);
  for (const path of seen) {
    expect((await request.get(path)).status(), path).toBe(200);
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    for (const h of await page.locator("a[href^='/']").evaluateAll((a) => a.map((x) => x.getAttribute("href")!))) seen.add(h);
  }
  expect(seen.size).toBeGreaterThan(8);
  expect(errors).toEqual([]);
});

test("cotação de terceirização chega ao painel", async ({ page }) => {
  const company = `Cotação Teste ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto("/terceirizacao");
  await noOverflow(page);
  await expect(page.getByRole("link", { name: "Cotar Conferente no WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/5577999950981\?text=.*Conferente/);
  await page.getByLabel("Operador de empilhadeira").check();
  await page.getByLabel("Quantas pessoas?").fill("8");
  await page.getByRole("button", { name: "Pedir cotação" }).click();
  await expect(page.getByText("Informe o nome da empresa.")).toBeVisible();
  await expect(page.getByLabel("Operador de empilhadeira")).toBeChecked();
  await expect(page.getByLabel("Quantas pessoas?")).toHaveValue("8");
  await page.getByLabel("Escala", { exact: true }).selectOption("Escala 12x36");
  await page.getByLabel("Quando começar?").selectOption("Em até 30 dias");
  for (const [k, v] of Object.entries({ Empresa: company, "Cidade do serviço": "Camaçari", "Seu nome": "Pessoa de teste", "Telefone com DDD": "71999990000", "E-mail": `${crypto.randomUUID()}@teste.local` })) await page.getByLabel(k, { exact: true }).fill(v);
  await page.getByRole("button", { name: "Pedir cotação" }).click();
  await expect(page.getByText("Recebemos seu pedido de cotação")).toBeVisible();
  await login(page, await user("operations"));
  await panelLink(page, /Contatos/);
  await page.getByRole("link", { name: "Cotações", exact: true }).click();
  const card = page.getByRole("listitem").filter({ hasText: company });
  await expect(card).toContainText("Escala 12x36");
  await expect(card).toContainText("Operador de empilhadeira");
  await page.getByRole("link", { name: "Motoristas e ajudantes" }).click();
  await expect(card).toHaveCount(0);
});

test("candidato entra no banco de talentos", async ({ page }) => {
  const name = `Candidato ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto("/servicos/carga-e-descarga");
  await expect(page).toHaveURL(/\/terceirizacao$/);
  await page.getByRole("link", { name: "Quero trabalhar" }).click();
  await page.getByLabel("Nome", { exact: true }).fill(name);
  await page.getByLabel("Telefone com DDD").fill("71999990000");
  await page.getByLabel("E-mail").fill(`${crypto.randomUUID()}@teste.local`);
  await page.getByRole("button", { name: "Enviar contato" }).click();
  await expect(page.getByText("Informe qual função você faz.")).toBeVisible();
  await page.getByLabel("Cidade onde mora").fill("Camaçari");
  await page.getByLabel(/Qual função você faz/).fill("Conferente, 3 anos");
  await page.getByRole("button", { name: "Enviar contato" }).click();
  await expect(page.getByText("Você está no banco de talentos")).toBeVisible();
  await login(page, await user("operations"));
  await panelLink(page, /Contatos/);
  await page.getByRole("link", { name: "Banco de talentos" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText("Conferente, 3 anos");
});

test("contato do site chega ao painel e muda de situação", async ({ page }) => {
  const company = `Transporte Teste ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto("/contato?perfil=empresa");
  await page.getByRole("button", { name: "Enviar contato" }).click();
  await expect(page.getByText("Informe seu nome.")).toBeVisible();
  await page.getByLabel("Nome", { exact: true }).fill("Pessoa de teste");
  await page.getByRole("textbox", { name: "Empresa", exact: true }).fill(company);
  await page.getByLabel("Telefone com DDD").fill("(71) 99999-0000");
  await page.getByLabel("E-mail").fill(`${crypto.randomUUID()}@teste.local`);
  await page.getByRole("button", { name: "Enviar contato" }).click();
  await expect(page.getByText("Recebemos seu contato")).toBeVisible();
  await login(page, await user("operations"));
  await panelLink(page, /Contatos/);
  const card = page.getByRole("listitem").filter({ hasText: company });
  await expect(card).toContainText("(71) 99999-0000");
  await card.getByRole("button", { name: "Iniciar atendimento" }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole("link", { name: "Em atendimento" }).click();
  await expect(card).toBeVisible();
});

test("cada perfil vê só o que pode", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/login/);
  await login(page, await user(), "errada");
  await expect(page.getByText("CPF, e-mail ou senha incorretos.")).toBeVisible();
  await login(page, await user());
  await expect(page).toHaveURL(/conta/);
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/login/);
  await login(page, await user("operations"));
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("Receita de taxas MLOG")).toHaveCount(0);
  await page.context().clearCookies();
  await login(page, await user("finance"));
  await expect(page.getByText("Receita de taxas MLOG")).toBeVisible();
  await page.goto("/admin/contatos");
  await expect(page).toHaveURL(/\/admin$/);
});

test("recuperação de senha pelo e-mail", async ({ page, request }) => {
  const email = await user("admin");
  await page.goto("/recuperar-senha");
  await page.getByLabel("CPF ou e-mail").fill(email);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByText("o link chegará")).toBeVisible();
  const link = await mailLink(request, email);
  await page.goto(link);
  await page.getByLabel("Código de 6 números").fill(totp()); // equipe: o link do e-mail não basta
  await page.getByRole("button", { name: "Confirmar" }).click();
  await page.getByLabel("Nova senha").fill("nova-senha-456");
  await page.getByLabel("Repita a senha").fill("nova-senha-456");
  await page.getByRole("button", { name: "Salvar senha" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.goto(link);
  await expect(page.getByText("Este link expirou")).toBeVisible();
});

test("administrador configura regras e simula o valor", async ({ page }) => {
  await login(page, await user("admin"));
  await panelLink(page, "Regras");
  const sim = page.locator("section").filter({ has: page.getByRole("heading", { name: "Simular um serviço" }) });
  await sim.getByLabel(/Valor por diária/).fill("500,00");
  await sim.getByRole("button", { name: "Simular" }).click();
  await expect(sim.getByText("R$ 550,00")).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: "Padrão para todas" }).getByRole("button", { name: "Encerrar" }).click();
  await expect(page.getByText("Esta é a única taxa padrão.")).toBeVisible();

  // Tipo de veículo próprio deste teste, para não interferir em outros.
  const type = `Teste ${crypto.randomUUID().slice(0, 8)}`;
  await page.getByRole("link", { name: "Modalidades, veículos e regiões" }).click();
  await page.getByLabel("Novo tipo de veículo").fill(type);
  await page.getByRole("button", { name: "Adicionar tipo" }).click();
  // A lista mostra 60 itens por vez, então procura pelo nome.
  await expect(page.getByText("Tipo de veículo criado.")).toBeVisible();
  await page.locator("section").filter({ has: page.getByRole("heading", { name: "Tipos de veículo" }) }).getByRole("searchbox").fill(type);
  await expect(page.getByRole("listitem").filter({ hasText: type })).toContainText("Ativo");

  await page.getByRole("link", { name: "Taxas" }).click();
  const fee = page.locator("section").filter({ has: page.getByRole("heading", { name: "Nova taxa" }) });
  await fee.getByLabel("Percentual (%)").fill("12,5");
  await fee.getByLabel("Tipo de veículo").selectOption(type);
  await fee.getByRole("button", { name: "Criar taxa" }).click();
  const rule = page.getByRole("listitem").filter({ hasText: type });
  await expect(rule).toContainText("12,5%");

  await page.getByRole("link", { name: "Valores mínimos" }).click();
  await page.getByLabel(/Mínimo por diária/).fill("600");
  await page.getByLabel("Tipo de veículo").selectOption(type);
  await page.getByRole("button", { name: "Criar valor mínimo" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: type })).toContainText("R$ 600,00");

  await page.getByRole("link", { name: "Taxas" }).click();
  await sim.getByLabel(/Valor por diária/).fill("500,00");
  await sim.getByLabel("Tipo de veículo").selectOption(type);
  await sim.getByRole("button", { name: "Simular" }).click();
  await expect(sim.getByText("R$ 562,50")).toBeVisible();
  await expect(sim.getByText("Abaixo do valor mínimo")).toBeVisible();
  await rule.getByRole("button", { name: "Encerrar" }).click();
  await expect(rule.getByRole("button", { name: "Encerrar" })).toHaveCount(0);

  await page.getByRole("link", { name: "Condições" }).click();
  await page.getByLabel("Multa após o prazo (%)").first().fill("150");
  await page.getByRole("button", { name: "Salvar condições" }).click();
  await expect(page.getByText("Informe um percentual de 0 a 100.")).toBeVisible();
  await page.getByLabel("Multa após o prazo (%)").first().fill("0");
  await page.getByRole("button", { name: "Salvar condições" }).click();
  await expect(page.getByText("Condições salvas.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Multa após o prazo (%)").first()).toHaveValue("0");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("operação e financeiro não alteram regras", async ({ page }) => {
  await login(page, await user("finance"));
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.goto("/admin/configuracoes");
  await expect(page).toHaveURL(/\/admin$/);
});

test("empresa se cadastra, corrige após recusa e é aprovada", async ({ page, request }) => {
  const email = await register(page, request, "empresa");
  const name = `Empresa Teste ${crypto.randomUUID().slice(0, 8)}`;
  const fill = async (o: Record<string, string>) => { for (const [k, v] of Object.entries(o)) await page.getByLabel(k, { exact: true }).fill(v); };
  await fill({ "Razão social": name, CNPJ: "11.222.333/0001-80", "Responsável": "Teste", "Telefone com DDD": "(71) 3333-0000", "E-mail da empresa": "empresa@teste.local", CEP: "40000-000", Rua: "Rua Teste", "Número": "1", Bairro: "Centro", Cidade: "Salvador" });
  await page.getByRole("button", { name: "Enviar para análise" }).click();
  await expect(page.getByText("CNPJ inválido.")).toBeVisible();
  await expect(page.getByLabel("Razão social")).toHaveValue(name);
  await fill({ CNPJ: newCnpj() });
  await page.getByRole("button", { name: "Enviar para análise" }).click();
  await expect(page.getByText("A MLOG está analisando")).toBeVisible();
  await page.getByText("Adicionar veículo").click();
  const plate = `TST${random(4).join("")}`;
  await fill({ Placa: plate, "Capacidade (kg)": "8.000" });
  await page.getByLabel("Tipo", { exact: true }).selectOption({ label: "Van" });
  await page.getByRole("button", { name: "Cadastrar veículo" }).click();
  await expect(page.getByRole("heading", { name: plate })).toBeVisible();
  await noOverflow(page);

  const ops = await user("operations");
  const open = async (who: string) => {
    await switchTo(page, who);
    await panelLink(page, /Empresas/);
    await page.getByLabel("Buscar por nome ou CNPJ").fill(name);
    await page.getByRole("button", { name: "Buscar" }).click();
    await page.getByRole("link", { name: new RegExp(name) }).click();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  };
  await open(ops);
  await page.getByText("Recusar cadastro", { exact: true }).click();
  await page.getByLabel(/Motivo/).fill("Endereço incompleto");
  await page.getByRole("button", { name: "Confirmar: recusar cadastro" }).click();
  await expect(page.getByText("Recusado", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Conta real" })).toHaveCount(0);

  await switchTo(page, email);
  await expect(page.getByText("Motivo: Endereço incompleto")).toBeVisible();
  await page.getByRole("button", { name: "Salvar e reenviar" }).click();
  await expect(page.getByText("A MLOG está analisando")).toBeVisible();

  await open(ops);
  await page.getByRole("button", { name: "Aprovar cadastro" }).click();
  await expect(page.getByText("Aprovado", { exact: true })).toBeVisible();
  await switchTo(page, email);
  await page.goto("/conta");
  await expect(page.getByText("Seu cadastro está aprovado.")).toBeVisible();
  await expect(page.getByLabel("Razão social")).toHaveCount(0);
});

test("transportador autônomo agrega o próprio veículo em uma etapa", async ({ page, request }) => {
  await page.goto("/para-profissionais");
  await page.getByRole("link", { name: "Agregar meu veículo" }).first().click();
  await expect(page.getByRole("radio", { name: /Transportador autônomo/ })).toBeChecked();
  await register(page, request, "transportador");
  await expect(page.getByRole("heading", { name: "Agregue seu veículo" })).toBeVisible();
  const plate = `TA${"CDEFGHJKLM"[random(1)[0]]}${random(1)[0]}B${random(2).join("")}`;
  await step(page, "Condutor", { "Nome completo": "Transportador Teste", CPF: newCpf() });
  await step(page, "Contato e cidade", { "Telefone com DDD": "71999990000", "E-mail de contato": "t@teste.local", "Cidade onde mora": "Salvador" });
  await step(page, "CNH e RNTRC", { "Número da CNH": "12345678901", "Validade da CNH": "2099-12-31" }, false);
  await page.getByLabel("Categoria").selectOption("B");
  await page.getByRole("button", { name: "Avançar" }).click();
  await step(page, "Seu veículo", { Placa: plate, "Capacidade (kg)": "1.500" }, false);
  await page.getByLabel("Tipo", { exact: true }).selectOption({ label: "Bongo ou HR" });
  await noOverflow(page);
  await page.getByRole("button", { name: "Agregar meu veículo" }).click();
  await expect(page.getByRole("link", { name: /Veículo Envie o CRLV/ })).toBeVisible();
  await page.goto("/conta/cadastro");
  await expect(page.getByText("CRLV do veículo: falta enviar")).toBeVisible();
  await expect(page.getByText("RNTRC não informado")).toBeVisible();
  await expect(page.getByRole("heading", { name: plate })).toBeVisible();
  await noOverflow(page);
});

test("motorista se cadastra, envia documentos e é aprovado", async ({ page, request }) => {
  test.setTimeout(60_000);
  const email = await register(page, request, "profissional");
  const name = `Motorista Teste ${crypto.randomUUID().slice(0, 8)}`, cpf = newCpf();
  await expect(page.getByLabel("Número da CNH")).toBeHidden();
  await page.locator("#kind-driver").check();
  await step(page, "O que você faz?");
  // Etapa incompleta não avança, e voltar mantém o que foi digitado.
  await step(page, "Seus dados", { "Nome completo": name, CPF: "11111111111" });
  await step(page, "Seus dados", { CPF: cpf, "CNPJ ou MEI": newCnpj() });
  await expect(page.getByLabel("E-mail de contato")).toHaveValue(email);
  await page.getByRole("button", { name: "Voltar uma etapa" }).click();
  await expect(page.getByLabel("Nome completo")).toHaveValue(name);
  await step(page, "Seus dados");
  await step(page, "Contato e cidade", { "Telefone com DDD": "71999990000", "Cidade onde mora": "Salvador" });
  await step(page, "Sua CNH", { "Número da CNH": "12345678900", "Validade da CNH": "2099-12-31" }, false);
  await page.getByLabel("Categoria").selectOption("E");
  await noOverflow(page);
  await page.getByRole("button", { name: "Salvar e continuar" }).click();
  await expect(page.getByText("1 de 6")).toBeVisible();
  await noOverflow(page);
  await page.getByRole("link", { name: "Continuar: Documentos" }).click();
  await expect(page.getByText("CNH: falta enviar")).toBeVisible();
  const file = { name: "teste.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 teste") };
  for (const [type, expires] of [["CNH", true], ["Comprovante de residência", false], ["Comprovante do CNPJ ou MEI", false], ["Currículo", false], ["Carteira de Trabalho Digital", false]] as const) {
    const item = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: type, exact: true }) });
    await item.getByLabel(/PDF, JPG/).setInputFiles(file);
    if (expires) await item.getByLabel("Validade").fill("2099-12-31");
    await item.getByRole("button", { name: "Enviar", exact: true }).click();
    await expect(item.getByText("Em análise")).toBeVisible();
  }
  await page.getByLabel("Ou busque por cidade").fill("vitoria da con");
  await page.getByLabel("Vitória da Conquista/BA", { exact: true }).check();
  await page.getByLabel("Ou busque por cidade").fill("salvador");
  await page.getByLabel("Salvador/BA", { exact: true }).check();
  await expect(page.getByText("2 cidades escolhidas")).toBeVisible();
  await page.getByRole("button", { name: "Salvar cidades" }).click();
  await expect(page.getByText("Cidades salvas.")).toBeVisible();
  await page.getByLabel("Nome do titular").fill(name);
  await page.getByLabel("CPF ou CNPJ do titular").fill(cpf);
  await page.getByLabel("Chave Pix", { exact: true }).fill(cpf);
  await page.getByRole("button", { name: "Salvar conta" }).click();
  await expect(page.getByText(`Pix •••• ${cpf.slice(-4)}`)).toBeVisible();
  await noOverflow(page);
  const docUrl = (await page.getByRole("link", { name: "Abrir arquivo" }).first().getAttribute("href"))!;
  expect(await (await page.request.get(docUrl)).text()).toContain("%PDF");

  // Outra conta não abre o documento.
  await switchTo(page, await user());
  expect((await page.request.get(docUrl)).status()).toBe(404);

  const open = async (who: string) => {
    await switchTo(page, who);
    await page.getByRole("link", { name: /Profissionais/ }).click();
    await page.getByLabel("Buscar por nome ou CPF").fill(cpf);
    await page.getByRole("button", { name: "Buscar" }).click();
    await page.getByRole("link", { name: new RegExp(name) }).click();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  };
  await open(await user("operations"));
  await expect(page.getByRole("button", { name: "Aprovar cadastro" })).toHaveCount(0);
  for (let left = 5; left > 0; left--) {
    await expect(page.getByRole("button", { name: "Aprovar documento" })).toHaveCount(left);
    await page.getByRole("button", { name: "Aprovar documento" }).first().click();
  }
  await page.getByRole("button", { name: "Aprovar cadastro" }).click();
  await expect(page.getByRole("button", { name: "Aprovar cadastro" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ver dados da conta" })).toHaveCount(0);
  await noOverflow(page);
  await open(await user("finance"));
  await expect(page.getByRole("heading", { name: "Documentos" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ver dados da conta" }).click();
  await expect(page.getByText(`Pix: ${cpf}`)).toBeVisible();
  await switchTo(page, email);
  await expect(page.getByRole("heading", { name: "Olá, Motorista" })).toBeVisible();
  await noOverflow(page);
  await page.getByRole("link", { name: /Meu perfil/ }).click();
  await page.getByRole("link", { name: "Dados, documentos e veículos" }).click();
  await expect(page.getByText("Seu cadastro está aprovado.")).toBeVisible();
  // Aprovado, as seções começam fechadas; o atalho do início abre a certa.
  await expect(page.getByRole("button", { name: "Salvar cidades" })).toBeHidden();
  await page.goto("/conta/inicio");
  await page.getByRole("list", { name: "Seu resumo" }).getByRole("link", { name: "Cidades" }).click();
  await expect(page.getByRole("button", { name: "Salvar cidades" })).toBeVisible();
  await noOverflow(page);
});

/** Abre a oferta pela lista, como no aplicativo, e devolve a tela dela. */
const openOffer = async (page: Page, text: string) => {
  await page.getByRole("listitem").filter({ hasText: text }).first().getByRole("link").first().click();
  await expect(page).toHaveURL(/conta\/ofertas\/[0-9a-f-]{36}$/);
  return page.getByRole("article");
};

/** Executa etapas que ainda não têm tela (reserva, confirmação e liberação) no banco local. */
const sql = (q: string) => execFileSync("docker", ["exec", "-i", "supabase_db_mlog", "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], { input: q }).toString();

// Os fluxos reais são testados com o registro manual ligado. O bloqueio sem parceiro é testado no banco.
test.beforeAll(() => { sql("update payment_settings set partner_name = 'Parceiro Teste', manual_enabled = true"); });

test("depósito, serviço, bloqueio e estorno aparecem no extrato de cada um", async ({ page }) => {
  test.setTimeout(60_000);
  const tag = crypto.randomUUID().slice(0, 8), company = `Crédito Teste ${tag}`, driver = `Saldo Teste ${tag}`;
  const [companyEmail, driverEmail, finance] = [await user(), await user(), await user("finance")];
  const [cid, pid, sid] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  sql(`insert into companies (id, legal_name, cnpj, status) values ('${cid}', '${company}', '${newCnpj()}', 'approved');
    insert into company_members (company_id, user_id) select '${cid}', id from auth.users where email = '${companyEmail}';
    insert into professionals (id, user_id, kinds, full_name, cpf, status) select '${pid}', id, '{driver}', '${driver}', '${newCpf()}', 'approved' from auth.users where email = '${driverEmail}';`);

  await switchTo(page, finance);
  await page.getByRole("link", { name: "Financeiro" }).click();
  await page.getByRole("link", { name: "Saldos das empresas" }).click();
  await page.getByLabel("Buscar por nome").fill(company);
  await page.getByRole("button", { name: "Buscar" }).click();
  await page.getByRole("link", { name: new RegExp(company) }).click();
  const box = page.locator("section").filter({ has: page.getByRole("heading", { name: "Registrar depósito" }) });
  const deposit = async (value: string, ref: string) => {
    await box.getByLabel("Valor (R$)").fill(value);
    await box.getByLabel("Identificação do comprovante").fill(ref);
    await box.getByRole("button", { name: "Registrar depósito" }).click();
  };
  await deposit("0", "zero");
  await expect(box.getByText("Informe um valor maior que zero.")).toBeVisible();
  await deposit("1.000,00", "Pix certo");
  await expect(box.getByText("Depósito registrado.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Depósito Pix certo" }).filter({ visible: true })).toBeVisible();
  await deposit("70,00", "Pix errado");
  const wrong = page.getByRole("link", { name: "Depósito Pix errado" }).filter({ visible: true });
  await expect(wrong).toHaveCount(1); // dois depósitos seguidos usam chaves diferentes
  await wrong.click();
  await page.getByText("Estornar este lançamento").click();
  await page.getByLabel(/Motivo/).fill("Valor digitado errado");
  await page.getByRole("button", { name: "Confirmar estorno" }).click();
  await expect(page.getByText("Estorna o")).toBeVisible();
  await noOverflow(page);
  sql(`insert into services (id, company_id, modality_id, origin, origin_region_id, starts_at, unit_price_cents, professional_id, professional_invoice)
    select '${sid}', '${cid}', m.id, 'Teste', r.id, now(), 50000, '${pid}', '1' from service_modalities m, regions r where m.kind = 'driver_trip' and r.city = 'Salvador';
    select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = '${finance}'), 'role', 'authenticated', 'aal', 'aal2')::text, false);
    select private.reserve_service('${sid}'); select private.confirm_service('${sid}'); select private.release_service('${sid}');`);
  await page.goto(`/admin/financeiro/profissional/${pid}`);
  await page.getByLabel("Valor (R$)").fill("200");
  await page.getByLabel(/Motivo/).fill("Análise de avaria");
  await page.getByRole("button", { name: "Bloquear valor" }).click();
  await expect(page.getByRole("heading", { name: "Desbloquear saldo" })).toBeVisible();
  await page.goto("/admin/financeiro");
  await expect(page.getByRole("heading", { name: "Financeiro" })).toBeVisible();
  await noOverflow(page);

  await switchTo(page, companyEmail);
  await page.getByRole("link", { name: "Carteira", exact: true }).click();
  await expect(page.getByText("R$ 450,00").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Valor digitado errado").filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/R\$\s50,00/).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Saldo disponível")).toBeVisible();
  await noOverflow(page);

  await switchTo(page, driverEmail);
  await page.getByRole("link", { name: "Ganhos" }).click();
  await expect(page.getByText("Análise de avaria").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("R$ 300,00").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/taxa MLOG/i)).toHaveCount(0);
  await noOverflow(page);
  await page.goto("/admin/financeiro");
  await expect(page).toHaveURL(/\/conta\/inicio$/);
});

test("profissional exclui a própria conta e os documentos", async ({ page }) => {
  const email = await user(), pid = crypto.randomUUID(), path = `professional/${pid}/teste.pdf`;
  sql(`insert into professionals (id, user_id, kinds, full_name, cpf, status) select '${pid}', id, '{helper}', 'Exclusão Teste', '${newCpf()}', 'pending' from auth.users where email = '${email}'`);
  expect((await db.storage.from("documents").upload(path, Buffer.from("%PDF-1.4 teste"), { contentType: "application/pdf" })).error).toBeNull();
  await switchTo(page, email);
  await page.goto("/conta");
  await page.getByRole("link", { name: "Excluir minha conta" }).click();
  await noOverflow(page);
  await page.getByLabel("Sua senha").fill("senha-errada-1");
  await page.getByLabel(/Entendi que a exclusão/).check();
  await page.getByRole("button", { name: "Excluir conta definitivamente" }).click();
  await expect(page.getByText("Senha incorreta.")).toBeVisible();
  await page.getByLabel("Sua senha").fill(password);
  await page.getByRole("button", { name: "Excluir conta definitivamente" }).click();
  await expect(page.getByRole("heading", { name: "Sua conta foi excluída" })).toBeVisible();
  expect(sql(`select (select count(*) from professionals where id = '${pid}') + (select count(*) from auth.users where email = '${email}') + (select count(*) from storage.objects where name = '${path}')`).trim()).toBe("0");
  await page.goto("/conta");
  await expect(page).toHaveURL(/login/);
});

test("cada pessoa liga e desliga os avisos por e-mail", async ({ page }) => {
  const email = await user();
  sql(`insert into professionals (user_id, kinds, full_name, cpf, status) select id, '{helper}', 'Avisos Teste', '${newCpf()}', 'pending' from auth.users where email = '${email}'`);
  sql(`update professionals set status = 'approved' where user_id = (select id from auth.users where email = '${email}')`);
  await switchTo(page, email);
  await page.goto("/conta/avisos");
  await expect(page.getByText("Cadastro aprovado")).toBeVisible();
  await noOverflow(page);
  await page.getByRole("button", { name: "Desligar e-mails" }).click();
  await expect(page.getByRole("heading", { name: "Avisos por e-mail: desligados" })).toBeVisible();
  expect(sql(`select email_alerts from profiles where id = (select id from auth.users where email = '${email}')`).trim()).toBe("f");
  await page.getByRole("button", { name: "Ligar e-mails" }).click();
  await expect(page.getByRole("heading", { name: "Avisos por e-mail: ligados" })).toBeVisible();
});

test("operação não abre o financeiro", async ({ page }) => {
  await switchTo(page, await user("operations"));
  await expect(page.getByRole("link", { name: "Financeiro" })).toHaveCount(0);
  await page.goto("/admin/financeiro");
  await expect(page).toHaveURL(/\/admin$/);
});

/** Tipo de carga, pedágio e seguro, exigidos em toda carga com veículo. */
async function freightTerms(page: Page, kind: "Lotação" | "Fracionada" = "Fracionada") {
  await page.getByLabel("Como a carga ocupa o veículo").selectOption({ label: kind });
  await page.getByLabel("Tipo de carga", { exact: true }).selectOption({ label: "Carga geral" });
  await page.getByLabel("Há pedágio no trajeto?").selectOption({ label: "Não há" });
  await page.getByLabel("Quem contratou o seguro da carga").selectOption({ label: "Minha empresa" });
  await page.getByLabel("Seguradora").fill("Seguradora Teste");
  await page.getByLabel("Número da apólice").fill("AP-123");
}

/** Se houver contrato publicado no banco local, o profissional de teste já entra com o aceite. */
const signContract = (pid: string) => sql(`insert into contract_acceptances (version_id, professional_id, party_name, party_document, signer_name, signer_role, signer_email, body_hash)
  select id, '${pid}', 'Teste', '0', 'Teste', 'Profissional', 'teste@teste.local', 'teste' from (select distinct on (audience) id from contract_versions where audience in ('professional', 'carrier') and published_at is not null order by audience, number desc) v`);

test("empresa publica várias cargas e chama um veículo com motorista", async ({ page }) => {
  test.setTimeout(120_000);
  const tag = crypto.randomUUID().slice(0, 8), [companyEmail, driverEmail, finance] = [await user(), await user(), await user("finance")], [cid, pid, vid] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()], name = `Zeca${tag}`;
  sql(`insert into companies (id, legal_name, cnpj, status) values ('${cid}', 'Cargas ${tag}', '${newCnpj()}', 'approved');
    insert into company_members (company_id, user_id) select '${cid}', id from auth.users where email = '${companyEmail}';
    insert into professionals (id, user_id, kinds, full_name, cpf, status, cnh_category, cnh_expires_on, phone, rntrc) select '${pid}', id, '{carrier}', '${name} Teste', '${newCpf()}', 'approved', 'B', '2099-12-31', '71988887777', '123' from auth.users where email = '${driverEmail}';
    insert into professional_regions select '${pid}', id from regions where city = 'Salvador';
    insert into vehicles (id, vehicle_type_id, plate, capacity_kg, body, owner_professional_id) select '${vid}', id, '${random(3).map((n) => "ABCDEFGHIJ"[n]).join("")}${random(1)[0]}A${random(2).join("")}', 1500, 'Baú', '${pid}' from vehicle_types where name = 'Bongo ou HR';
    insert into vehicle_documents (vehicle_id, kind, storage_path, status) values ('${vid}', 'CRLV', 'teste/${vid}', 'approved');
    select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = '${finance}'), 'role', 'authenticated', 'aal', 'aal2')::text, false);
    select record_deposit('${cid}', 200000, current_date - 1, 'teste', gen_random_uuid());`);
  sql(`insert into antt_rates (cargo, axles, ccd, cc_cents, valid_from, source) values ('general', 2, 1, 10000, '2020-01-01', 'Número de teste') on conflict do nothing`);
  signContract(pid);
  const local = (h: number) => new Date(Date.now() + (h - 3) * 36e5).toISOString().slice(0, 16);
  await switchTo(page, companyEmail);
  await page.goto("/conta/servicos/novo");
  await page.getByRole("link", { name: /Veículo com motorista/ }).click();
  await page.getByLabel("Endereço de coleta").fill(`Galpão ${tag}`);
  await page.getByLabel("Cidade da coleta").selectOption({ label: "Salvador/BA" });
  await page.getByLabel("Início").fill(local(4));
  await page.getByLabel("Término previsto").fill(local(9));
  await page.getByLabel("Tipo de veículo").selectOption({ label: "Bongo ou HR" });
  const load = (n: number) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: `Carga ${n}`, exact: true }) });
  await freightTerms(page, "Lotação");
  await pickCities(load(1), "Salvador/BA");
  await load(1).getByLabel("Paradas").fill("8");
  await load(1).getByLabel("Bairros das entregas").fill(`Cabula ${tag}`);
  await load(1).getByLabel("Valor da carga (R$)").fill("300,00");
  await load(1).getByLabel("KM estimado").fill("45");
  await load(1).getByLabel("Carga dedicada").check();
  await load(1).getByLabel("Entrega com agendamento").check();
  await load(1).getByLabel("Horário de cada parada").fill("1ª parada: 8h, Cabula");
  await page.getByRole("button", { name: "Adicionar carga" }).click();
  await load(2).getByLabel("KM estimado").fill("20");
  await expect(load(2).getByLabel("Valor da carga (R$)")).toHaveValue("300,00");
  await load(2).getByLabel("Paradas").fill("5");
  await load(2).getByLabel("Bairros das entregas").fill(`Brotas ${tag}`);
  await pickCities(load(2), "Camaçari/BA");
  await expect(load(2).getByLabel("Bairros em Salvador (opcional)")).toHaveValue(`Brotas ${tag}`);
  await load(2).getByLabel("Valor da carga (R$)").fill("200,00");
  await page.getByRole("button", { name: "Ver valor total" }).click();
  await expect(page.getByText("R$ 550,00")).toBeVisible();
  // Piso de teste: 1 real por km mais 100 reais
  await expect(page.getByText("Piso da ANTT, carga 1")).toBeVisible();
  await expect(page.getByText("R$ 145,00")).toBeVisible();
  await load(2).getByLabel("Valor da carga (R$)").fill("100,00");
  await page.getByRole("button", { name: "Publicar 2 cargas" }).click();
  await expect(page.getByText("O valor está abaixo do piso mínimo da ANTT para esta carga.")).toBeVisible();
  await load(2).getByLabel("Valor da carga (R$)").fill("200,00");
  // Por entrega, o valor é multiplicado pelas paradas: 8 x 10 + 5 x 20, mais 10%
  await page.getByLabel("Forma de pagamento").selectOption({ label: "Por entrega" });
  await load(1).getByLabel("Valor por entrega (R$)").fill("10,00");
  await load(2).getByLabel("Valor por entrega (R$)").fill("20,00");
  await page.getByRole("button", { name: "Ver valor total" }).click();
  await expect(page.getByText("R$ 198,00")).toBeVisible();
  await noOverflow(page);
  await page.getByLabel("Forma de pagamento").selectOption({ label: "Por carga" });
  await load(1).getByLabel("Valor da carga (R$)").fill("300,00");
  await load(2).getByLabel("Valor da carga (R$)").fill("200,00");
  await noOverflow(page);
  await page.getByRole("button", { name: "Publicar 2 cargas" }).click();
  await expect(page.getByText("2 cargas publicadas")).toBeVisible();
  await expect(page.getByText(`8 paradas: Cabula ${tag}`)).toBeVisible();
  await expect(page.getByText(`5 paradas: Salvador: Brotas ${tag}; Camaçari`)).toBeVisible();

  // A lista mostra 60 veículos: tira os que sobraram de execuções antigas no banco local
  sql(`update vehicles set active = false where active and owner_professional_id in (select id from professionals where (full_name ~ '^(Zeca|Nina)[0-9a-f]{8} Teste$' or full_name like 'Transportador %') and created_at < now() - interval '10 minutes')`);
  await page.goto("/conta/veiculos");
  await noOverflow(page);
  await page.getByRole("listitem").filter({ hasText: name }).getByRole("link", { name: "Escolher este veículo" }).click();
  await expect(page.getByText(`${name} recebe o convite ao publicar.`)).toBeVisible();
  await page.getByLabel("Endereço de coleta").fill(`Loja ${tag}`);
  await page.getByLabel("Cidade da coleta").selectOption({ label: "Salvador/BA" });
  await page.getByLabel("Início").fill(local(30));
  await page.getByLabel("Término previsto").fill(local(34));
  await freightTerms(page);
  await pickCities(load(1), "Salvador/BA");
  await load(1).getByLabel("Paradas").fill("2");
  await load(1).getByLabel("Bairros das entregas").fill("Barra");
  await load(1).getByLabel("KM estimado").fill("30");
  await load(1).getByLabel("Valor da carga (R$)").fill("150");
  await page.getByRole("button", { name: "Publicar carga" }).click();
  await expect(page.getByText("recebeu o convite e precisa aceitar ou recusar")).toBeVisible();
  const url = page.url();

  await switchTo(page, driverEmail);
  await page.goto("/conta/ofertas?tipo=veiculo");
  const offer = await openOffer(page, `Cabula ${tag}`);
  await expect(offer).toContainText("8 paradas em Salvador");
  await expect(offer.getByText("Dedicada", { exact: true })).toBeVisible();
  await expect(offer).toContainText("45 km, cerca de R$");
  await expect(offer).toContainText("1ª parada: 8h, Cabula");
  await expect(offer).toContainText("Combustível, ajudante e descarga são por conta do motorista e já estão no valor.");
  await noOverflow(page);
  await offer.getByRole("button", { name: "Tenho interesse", exact: true }).click();
  await expect(offer.getByText("Você se candidatou")).toBeVisible();
  // Quem desiste continua vendo a carga enquanto ela estiver aberta
  await offer.getByRole("button", { name: "Retirar candidatura" }).click();
  await expect(offer.getByText("Você retirou a candidatura. A oferta continua aberta se mudar de ideia.")).toBeVisible();
  await noOverflow(page);
  await offer.getByRole("button", { name: "Tenho interesse", exact: true }).click();
  await expect(offer.getByText("Você se candidatou")).toBeVisible();
  await page.goto(url);
  await expect(page.getByText("Ao aceitar, você concorda com este combinado.")).toBeVisible();
  await noOverflow(page);
  await page.getByRole("button", { name: "Aceitar serviço" }).click();
  await expect(page.getByRole("heading", { name: "Iniciar serviço" })).toBeVisible();
  await expect(page.getByText(/CIOT/)).toHaveCount(0);
});

test("serviço vai da publicação à liberação do valor", async ({ page }) => {
  test.setTimeout(120_000);
  const tag = crypto.randomUUID().slice(0, 8), driver = `Fluxo Teste ${tag}`, other = `Outra Teste ${tag}`;
  const [companyEmail, driverEmail, otherEmail, finance, ops] = [await user(), await user(), await user(), await user("finance"), await user("operations")];
  const [cid, oid, pid] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  const place = `Rua Teste ${tag}`;
  sql(`insert into companies (id, legal_name, cnpj, status, contact_name, phone) values ('${cid}', 'Fluxo Empresa ${tag}', '${newCnpj()}', 'approved', 'Contato', '7133330000'), ('${oid}', '${other}', '${newCnpj()}', 'approved', 'X', '7133330001');
    insert into company_members (company_id, user_id) select '${cid}', id from auth.users where email = '${companyEmail}';
    insert into company_members (company_id, user_id) select '${oid}', id from auth.users where email = '${otherEmail}';
    insert into professionals (id, user_id, kinds, full_name, cpf, status, cnh_category, cnh_expires_on, phone) select '${pid}', id, '{driver}', '${driver}', '${newCpf()}', 'approved', 'E', '2099-12-31', '71988887777' from auth.users where email = '${driverEmail}';
    insert into professional_regions select '${pid}', id from regions where city = 'Salvador';
    select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = '${finance}'), 'role', 'authenticated', 'aal', 'aal2')::text, false);
    select record_deposit('${cid}', 200000, current_date - 1, 'teste', gen_random_uuid());`);
  const local = (h: number) => new Date(Date.now() + (h - 3) * 36e5).toISOString().slice(0, 16);

  await switchTo(page, companyEmail);
  await page.getByRole("link", { name: "Serviços", exact: true }).click();
  await page.getByRole("link", { name: "Publicar serviço" }).click();
  await expect(page.getByText("R$ 2.000,00").filter({ visible: true }).first()).toBeVisible();
  await page.getByLabel("Modalidade").selectOption({ label: "Motorista por diária" });
  await page.getByLabel("Local de trabalho").fill(place);
  await page.getByLabel("Cidade").selectOption({ label: "Salvador/BA" });
  await page.getByLabel("Início").fill(local(2));
  await page.getByLabel("Término previsto").fill(local(50));
  await page.getByLabel("Tipo de veículo").selectOption({ label: "Truck" });
  await page.getByLabel("Quantidade de diárias").fill("2");
  await page.getByLabel(/Valor de cada diária/).fill("250,00");
  await page.getByRole("button", { name: "Ver valor total" }).click();
  await expect(page.getByText("R$ 550,00")).toBeVisible();
  await expect(page.getByLabel("Local de trabalho")).toHaveValue(place);
  await page.getByRole("button", { name: "Publicar serviço" }).click();
  await expect(page.getByRole("heading", { name: /Serviço nº/ })).toBeVisible();
  const url = page.url(), id = url.split("/").pop()!;
  await noOverflow(page);

  await switchTo(page, otherEmail);
  await page.goto(url);
  await expect(page.getByRole("heading", { name: /Serviço nº/ })).toHaveCount(0);

  await switchTo(page, driverEmail);
  await page.getByRole("link", { name: "Ofertas", exact: true }).click();
  const row = page.getByRole("listitem").filter({ hasText: place });
  await expect(row).toContainText("R$ 500,00");
  await noOverflow(page);
  await signContract(pid);
  const offer = await openOffer(page, place);
  await noOverflow(page);
  await offer.getByRole("button", { name: "Tenho interesse", exact: true }).click();
  await expect(offer.getByText("Você se candidatou")).toBeVisible();
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await expect(row).toContainText("Candidatura enviada");
  await page.getByRole("link", { name: "Viagens" }).click();
  await expect(page).toHaveURL(/tipo=viagem/);
  await expect(row).toHaveCount(0);

  await switchTo(page, companyEmail);
  await expect(page.getByRole("link", { name: "Avisos, 1 não lido" })).toBeVisible();
  await page.goto(url);
  await expect(page.getByText("(71) 98888-7777")).toHaveCount(0);
  await page.getByRole("listitem").filter({ hasText: driver }).getByRole("button", { name: "Escolher" }).click();
  await expect(page.getByRole("heading", { name: "Aguardando resposta" })).toBeVisible();

  await switchTo(page, driverEmail);
  await expect(page.getByRole("link", { name: /Você foi escolhido/ })).toBeVisible();
  await page.getByRole("link", { name: /Avisos/ }).click();
  await page.getByRole("link", { name: /Você foi escolhido/ }).click();
  await page.getByRole("button", { name: "Aceitar serviço" }).click();
  await page.getByRole("button", { name: "Rota até o local" }).click();
  await expect(page.getByRole("link", { name: /abrir no Waze/ })).toHaveAttribute("href", /waze\.com\/ul\?q=.*Salvador.*navigate=yes/);
  await expect(page.getByRole("link", { name: /abrir no Google Maps/ })).toHaveAttribute("href", /google\.com\/maps.*Salvador/);
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.getByRole("button", { name: "Registrar início" }).click();
  await expect(page.getByRole("heading", { name: "Concluir serviço" })).toBeVisible();
  await expect(page.getByText("Taxa MLOG")).toHaveCount(0);
  const stub = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4 ${name}`) });
  await page.getByLabel("Fotografar os canhotos").setInputFiles([stub("a.pdf"), stub("b.pdf")]);
  await page.getByLabel("Adicionar mais fotos").setInputFiles(stub("c.pdf"));
  await expect(page.getByRole("list", { name: "Fotos escolhidas" }).getByRole("listitem")).toHaveCount(3);
  await page.getByRole("button", { name: "Tirar foto 3" }).click();
  await page.getByLabel("Quantos canhotos assinados você tem?").fill("0");
  await page.getByLabel(/O que aconteceu com os que faltam/).fill("Cliente ficou com a via assinada");
  await page.getByRole("button", { name: "Concluir serviço" }).click();
  await expect(page.getByRole("link", { name: /Abrir foto/ })).toHaveCount(2);
  await expect(page.getByText("Cliente ficou com a via assinada")).toBeVisible();
  await expect(page.getByText("68.236.548/0001-79")).toBeVisible();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copiar CNPJ do cliente" }).click();
  await expect(page.getByText("Copiado")).toBeVisible();
  const due = sql(`select replace((professional_cents / 100.0)::numeric(12,2)::text, '.', ',') from service_financials where service_id = '${id}'`).trim();
  await page.getByLabel("Número da nota", { exact: true }).fill("NF 123");
  await page.getByLabel(/Valor da nota/).fill("1,00");
  await page.getByLabel(/Arquivo da nota/).setInputFiles({ name: "nf.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 nota") });
  await page.getByRole("button", { name: "Enviar nota" }).click();
  await expect(page.getByText("O valor da nota precisa ser igual ao valor do serviço.")).toBeVisible();
  await page.getByLabel("Número da nota", { exact: true }).fill("NF 123");
  await page.getByLabel(/Valor da nota/).fill(due);
  await page.getByLabel(/Arquivo da nota/).setInputFiles({ name: "nf.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 nota") });
  await page.getByRole("button", { name: "Enviar nota" }).click();
  await expect(page.getByText("Nota NF 123")).toBeVisible();
  const bill = (await page.getByRole("link", { name: "Abrir nota" }).getAttribute("href"))!;
  await noOverflow(page);

  await switchTo(page, companyEmail);
  await page.goto(url);
  await expect(page.getByText("(71) 98888-7777")).toBeVisible();
  expect((await page.request.get(bill)).status()).toBe(404); // a nota é da Mlog, não da empresa
  await expect(page.getByRole("heading", { name: "Nota fiscal" })).toHaveCount(0);
  const proof = (await page.getByRole("link", { name: "Abrir foto 1" }).getAttribute("href"))!;
  expect(await (await page.request.get(proof)).text()).toContain(".pdf");
  await page.getByRole("button", { name: "Confirmar serviço" }).click();
  await expect(page.getByText("Informe a nota, de 1 a 5.")).toBeVisible();
  await page.getByRole("radio", { name: "5 de 5, Muito bom" }).check({ force: true });
  await page.getByRole("button", { name: "Confirmar serviço" }).click();
  await expect(page.getByText("Valor confirmado, aguardando liberação.")).toBeVisible();

  await switchTo(page, driverEmail);
  await page.goto("/conta/inicio");
  await expect(page.getByRole("list", { name: "Seu resumo" })).toContainText(/[1-9] diárias?/);
  await page.getByRole("link", { name: /20 pontos/ }).click();
  await expect(page.locator("dl > div").filter({ hasText: "Diárias feitas" })).toContainText(/[1-9]/);
  await expect(page.getByRole("heading", { name: "Seus pontos" })).toBeVisible();
  await expect(page.getByRole("img", { name: "5 de 5 estrelas" })).toBeVisible();
  await noOverflow(page);

  // Confirmado sem nota, como acontece pelo prazo: a empresa avalia depois
  sql(`delete from service_reviews where service_id = '${id}'`);
  await switchTo(page, companyEmail);
  await page.goto("/conta/inicio");
  await page.getByRole("link", { name: new RegExp(`Avaliar ${driver}`) }).click();
  await page.getByRole("radio", { name: "4 de 5, Bom" }).check({ force: true });
  await noOverflow(page);
  await page.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(page.getByText("Avaliação da empresa: 4 de 5")).toBeVisible();

  // Sinistro pela empresa, com foto, e multa pelo motorista
  await page.goto("/conta/ocorrencias");
  await page.getByRole("link", { name: "Registrar ocorrência" }).click();
  await page.getByLabel("Serviço", { exact: true }).selectOption(id);
  await page.getByRole("radio", { name: /^Sinistro/ }).check();
  await page.getByRole("radio", { name: /Avaria ou perda de carga/ }).check();
  await page.getByLabel("Quando aconteceu").fill(local(-0.1));
  await page.getByLabel("Onde aconteceu").fill("BR-324, Salvador");
  await page.getByLabel("Alguém se feriu?").selectOption({ label: "Sim" });
  await expect(page.getByText(/SAMU 192/)).toBeVisible();
  await page.getByLabel("Prejuízo estimado em R$ (opcional)").fill("350,00");
  await page.getByLabel("O que aconteceu").fill(`Caixas molhadas ${tag}`);
  await page.getByLabel(/Fotos e boletim/).setInputFiles({ name: "f.png", mimeType: "image/png", buffer: Buffer.from("foto") });
  await noOverflow(page);
  await page.getByRole("button", { name: "Registrar sinistro" }).click();
  await expect(page).toHaveURL(new RegExp(`${id}#ocorrencias`));
  await expect(page.getByText("Sinistro: avaria ou perda de carga")).toBeVisible();
  await expect(page.getByRole("link", { name: "Arquivo 1" })).toBeVisible();
  await switchTo(page, driverEmail);
  await page.goto(url);
  await expect(page.getByText(`Caixas molhadas ${tag}`)).toBeVisible();
  const photo = (await page.getByRole("link", { name: "Arquivo 1" }).getAttribute("href"))!;
  expect(await (await page.request.get(photo)).text()).toBe("foto");
  await page.getByText("Registrar problema, sinistro ou infração").click();
  await page.getByRole("radio", { name: /^Infração/ }).check();
  await page.getByRole("radio", { name: /Excesso de velocidade/ }).check();
  await page.getByLabel("Quando aconteceu").fill(local(-0.1));
  await page.getByLabel("Onde aconteceu").fill("Av. Paralela, Salvador");
  await page.getByLabel("Número do auto (opcional)").fill(tag);
  await page.locator("#inc-desc").fill("Radar a 71 km/h");
  await noOverflow(page);
  await page.getByRole("button", { name: "Registrar infração" }).click();
  await expect(page.getByText("Infração: excesso de velocidade")).toBeVisible();
  await expect(page.getByText("Registrado. Veja na lista acima.")).toBeVisible();

  // Problema na rota, pelo celular do motorista
  await page.goto("/conta/ocorrencias");
  await page.getByRole("link", { name: "Registrar ocorrência" }).click();
  await page.getByLabel("Serviço", { exact: true }).selectOption(id);
  await page.getByRole("radio", { name: /Cliente ausente/ }).check();
  await expect(page.getByLabel("Quando aconteceu")).not.toHaveValue("");
  await page.getByLabel("Onde aconteceu").fill("Rua Chile, Salvador");
  await page.locator("#inc-desc").fill("Loja fechada");
  await page.getByLabel(/Fotos do local/).setInputFiles({ name: "p.png", mimeType: "image/png", buffer: Buffer.from("porta") });
  await noOverflow(page);
  await page.getByRole("button", { name: "Registrar problema" }).click();
  await expect(page).toHaveURL(new RegExp(`${id}#ocorrencias`));
  await expect(page.getByText("Na rota: cliente ausente ou fechado")).toBeVisible();

  await switchTo(page, ops);
  await page.getByRole("link", { name: "Serviços", exact: true }).click();
  await page.getByRole("link", { name: "Encerrados" }).click();
  await expect(page.getByRole("link", { name: "Encerrados" })).toHaveAttribute("aria-current", "page");
  if (page.viewportSize()!.width < 1024) await page.getByRole("button", { name: /Filtros/ }).click();
  await page.getByLabel("Empresa, profissional ou número").fill(driver);
  await page.getByRole("button", { name: "Filtrar" }).click();
  await page.getByRole("link", { name: new RegExp(driver) }).click();
  await expect(page.getByRole("button", { name: "Liberar valor" })).toHaveCount(0);
  await expect(page.getByText("Taxa MLOG")).toHaveCount(0);

  await switchTo(page, finance);
  await page.goto(`/admin/servicos/${id}`);
  await expect(page.getByRole("button", { name: "Liberar valor" })).toHaveCount(0);
  await page.goto("/admin/financeiro/notas");
  await expect(page.getByRole("heading", { name: "Notas dos prestadores" })).toBeVisible();
  await noOverflow(page);
  const note = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Abrir nota" }) }).filter({ hasText: driver });
  expect(await (await page.request.get((await note.getByRole("link", { name: "Abrir nota" }).getAttribute("href"))!)).text()).toContain("nota");
  await note.getByText("Recusar nota").click();
  await note.getByLabel(/Motivo/).fill("CNPJ do cliente errado");
  await note.getByRole("button", { name: "Confirmar recusa" }).click();
  await expect(note).toHaveCount(0);
  await switchTo(page, driverEmail);
  await page.goto(`/conta/servicos/${id}`);
  await expect(page.getByText("Motivo: CNPJ do cliente errado")).toBeVisible();
  await page.getByLabel("Número da nota", { exact: true }).fill("NF 124");
  await page.getByLabel(/Valor da nota/).fill(due);
  await page.getByLabel(/Arquivo da nota/).setInputFiles({ name: "nf.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 nota nova") });
  await page.getByRole("button", { name: "Enviar nota" }).click();
  await expect(page.getByText("Nota NF 124")).toBeVisible();
  await noOverflow(page);
  await switchTo(page, finance);
  await page.goto(`/admin/servicos/${id}`);
  await page.getByRole("button", { name: "Aprovar nota" }).click();
  await page.getByRole("button", { name: "Liberar valor" }).click();
  await expect(page.getByText("Valor liberado, aguardando pagamento.")).toBeVisible();
  await noOverflow(page);
  await switchTo(page, driverEmail);
  await page.getByRole("link", { name: "Ganhos" }).click();
  await expect(page.getByText("R$ 500,00").filter({ visible: true }).first()).toBeVisible();
  const mine = `/exportar/extrato?visao=professional&id=${pid}`;
  expect((await page.request.get(mine)).headers()["content-type"]).toContain("spreadsheetml");
  expect((await page.request.get(`/exportar/extrato?visao=company&id=${cid}`)).status()).toBe(404);
  expect((await page.request.get("/exportar/extrato?visao=mlog")).status()).toBe(404);
  expect((await page.request.get("/exportar/relatorio")).status()).toBe(404);

  // Repasse, conciliação e relatório
  await switchTo(page, finance);
  await page.goto("/admin/financeiro/repasses");
  const payee = page.getByRole("region", { name: driver });
  await expect(payee.getByText("ainda não informou a conta")).toBeVisible();
  await expect(payee.getByRole("button", { name: "Registrar pagamento" })).toHaveCount(0);
  sql(`select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = '${driverEmail}'), 'role', 'authenticated', 'aal', 'aal2')::text, false);
    select save_payment_account('${driver}', 'self', (select cpf from professionals where id = '${pid}'), 'cpf', (select cpf from professionals where id = '${pid}'));`);
  await page.reload();
  await payee.getByRole("checkbox").uncheck();
  await expect(payee.getByText("Total do Pix").locator("..")).toContainText("R$ 0,00");
  await payee.getByLabel("Identificação do comprovante").fill(`Pix ${tag}`);
  await payee.getByRole("button", { name: "Registrar pagamento" }).click();
  await expect(payee.getByText("Marque pelo menos um serviço.")).toBeVisible();
  await payee.getByRole("checkbox").check();
  await noOverflow(page);
  await payee.getByRole("button", { name: "Registrar pagamento" }).click();
  await expect(payee).toHaveCount(0);
  await page.goto(`/admin/servicos/${id}`);
  await expect(page.getByText("Pagamento concluído.")).toBeVisible();

  const stamp = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10).replaceAll("-", "");
  const ofx = `OFXHEADER:100\n<OFX><BANKACCTFROM><ACCTID>${tag}</BANKACCTFROM><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>${stamp}<TRNAMT>-500.00<FITID>r1<MEMO>PIX ${tag}</STMTTRN><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>${stamp}<TRNAMT>-3.50<FITID>r2<MEMO>TARIFA ${tag}</STMTTRN></OFX>`;
  await page.goto("/admin/financeiro/conciliacao");
  const upload = async () => { await page.getByLabel("Arquivo").setInputFiles({ name: `${tag}.ofx`, mimeType: "application/x-ofx", buffer: Buffer.from(ofx) }); await page.getByRole("button", { name: "Importar" }).click(); };
  await upload();
  await expect(page.getByText("Extrato importado.")).toBeVisible();
  const line = page.getByRole("listitem").filter({ hasText: `PIX ${tag}` });
  if (await line.getByRole("button", { name: "Ligar" }).count()) { // outros testes podem ter repasses do mesmo valor
    await line.getByLabel("Registro com o mesmo valor").selectOption({ label: (await line.locator("option").allTextContents()).find((t) => t.includes(driver))! });
    await line.getByRole("button", { name: "Ligar" }).click();
  }
  await expect(line.getByRole("button", { name: "Desfazer" })).toBeVisible();
  const fee = page.getByRole("listitem").filter({ hasText: `TARIFA ${tag}` });
  await fee.getByLabel(/Explicação/).fill("Tarifa do banco");
  await fee.getByRole("button", { name: "Salvar explicação" }).click();
  await expect(fee.getByRole("button", { name: "Desfazer" })).toBeVisible();
  await upload();
  await expect(page.getByText("já foram importadas")).toBeVisible();
  await noOverflow(page);
  await page.getByRole("link", { name: "Relatórios" }).click();
  await expect(page.getByRole("heading", { name: "Por empresa" })).toBeVisible();
  await noOverflow(page);
  expect((await (await page.request.get("/exportar/relatorio?formato=pdf")).body()).subarray(0, 5).toString()).toBe("%PDF-");

  await switchTo(page, companyEmail);
  await page.getByRole("link", { name: "Relatórios" }).click();
  await expect(page.getByText("1 serviço confirmado e 0 cancelados.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Por empresa" })).toHaveCount(0);
  await noOverflow(page);
  expect((await page.request.get(`/exportar/extrato?visao=company&id=${oid}`)).status()).toBe(404);
  expect((await page.request.get(`/exportar/extrato?visao=company&id=${cid}&formato=pdf`)).headers()["content-type"]).toBe("application/pdf");
  await switchTo(page, ops);
  expect((await page.request.get("/exportar/relatorio")).status()).toBe(404);
  await page.context().clearCookies();
  expect((await page.request.get("/exportar/relatorio")).url()).toContain("/login");
});

test("lê extratos de banco em OFX e CSV", () => {
  const read = (t: string, enc: BufferEncoding = "utf8") => parseBankFile(Buffer.from(t, enc));
  const brief = (r: ReturnType<typeof read>) => "lines" in r ? r.lines.map((l) => [l.date, l.cents, l.text]) : r.error;
  expect(brief(read("<OFX><STMTTRN><DTPOSTED>20260105120000[-3:BRT]</DTPOSTED><TRNAMT>-1234.56</TRNAMT><FITID>9</FITID><MEMO>Transfer\u00eancia &amp; taxa</MEMO></STMTTRN></OFX>", "latin1"))).toEqual([["2026-01-05", -123456, "Transferência & taxa"]]);
  expect(brief(read('Conta;1\nData;Histórico;Valor;Saldo\n05/01/2026;"Pix; recebido";1.500,00;1.500,00\n06/01/2026;SALDO DO DIA;;1.500,00\n07/01/2026;Tarifa;-12,90;1.487,10'))).toEqual([["2026-01-05", 150000, "Pix; recebido"], ["2026-01-07", -1290, "Tarifa"]]);
  expect(brief(read("Data,Valor,Identificador,Descrição\n05/01/2026,-20.5,x,Pix"))).toEqual([["2026-01-05", -2050, "Pix"]]);
  expect(brief(read("Data;Descrição;Crédito;Débito\n05/01/2026;A;10,00;\n05/01/2026;B;;7,00"))).toEqual([["2026-01-05", 1000, "A"], ["2026-01-05", -700, "B"]]);
  expect(brief(read("Data;Descrição;Valor\n31/02/2026;A;10,00"))).toContain("linha 2");
  expect(brief(read("Data;Descrição;Valor\n05/01/2026;A;abc"))).toContain("linha 2");
  expect(brief(read("qualquer texto"))).toContain("Não encontrei");
  const twice = read("Data;Descrição;Valor\n05/01/2026;A;10,00\n05/01/2026;A;10,00");
  expect("lines" in twice && new Set(twice.lines.map((l) => l.id)).size).toBe(2);
});

test("ajudante se cadastra sem CNH e vê só as ofertas da função dele", async ({ page, request }) => {
  const email = await register(page, request, "profissional"), name = `Ajudante Teste ${crypto.randomUUID().slice(0, 8)}`, cid = crypto.randomUUID();
  await expect(page.getByRole("checkbox", { name: /Auxiliar/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Avançar" }).click();
  await expect(page.getByText("Marque pelo menos uma opção.")).toBeVisible();
  await page.locator("#kind-helper").check();
  await step(page, "O que você faz?");
  await step(page, "Seus dados", { "Nome completo": name, CPF: newCpf(), "CNPJ ou MEI": newCnpj() });
  await step(page, "Contato e cidade", { "Telefone com DDD": "71999990000", "Cidade onde mora": "Salvador" }, false);
  await page.getByRole("button", { name: "Salvar e continuar" }).click();
  await page.getByRole("link", { name: "Continuar: Documentos" }).click();
  await expect(page.getByText("Documento com foto: falta enviar")).toBeVisible();
  await expect(page.getByText("CNH: falta enviar")).toHaveCount(0);
  await noOverflow(page);
  const offer = (city: string, modality: string) => `insert into services (company_id, modality_id, origin, origin_region_id, starts_at, due_at, unit_price_cents, units, notes) select '${cid}', m.id, 'Rua ${modality} ${cid.slice(0, 8)}', r.id, now() + interval '2 days', now() + interval '3 days', 10000, 1, 'Teste' from service_modalities m, regions r where m.worker_kind = '${modality}' and m.unit = 'per_day' and r.city = '${city}';`;
  sql(`insert into companies (id, legal_name, cnpj, status) values ('${cid}', 'Empresa Auxiliar Teste', '${newCnpj()}', 'approved');
    update professionals set status = 'approved' where full_name = '${name}'; insert into professional_regions select p.id, r.id from professionals p, regions r where p.full_name = '${name}' and r.city = 'Itacaré'; ${offer("Itacaré", "helper")} ${offer("Itacaré", "driver")}`);
  await page.goto("/conta/ofertas");
  await expect(page.getByText(`Rua helper ${cid.slice(0, 8)}`)).toBeVisible();
  await expect(page.getByText(`Rua driver ${cid.slice(0, 8)}`)).toHaveCount(0);
  expect(email).toContain("profissional");
});

test("empresa sem saldo publica, só contrata com saldo, contesta e pede reembolso", async ({ page }) => {
  test.setTimeout(120_000);
  const email = await user(), cid = crypto.randomUUID(), pid = crypto.randomUUID(), taxId = newCnpj(), company = `Carteira ${cid.slice(0, 8)}`, helper = `Ajudante ${cid.slice(0, 8)}`;
  sql(`insert into companies (id, legal_name, cnpj, status, is_test) values ('${cid}', '${company}', '${taxId}', 'approved', true); insert into company_members (company_id, user_id) select '${cid}', id from auth.users where email = '${email}';
    insert into professionals (id, kinds, full_name, cpf, status, is_test) values ('${pid}', '{helper}', '${helper}', '${newCpf()}', 'approved', true); insert into professional_regions select '${pid}', id from regions where city = 'Salvador';`);
  // A lista mostra até 50 nomes: tira os ajudantes que sobraram de rodadas anteriores deste teste.
  sql(`update professionals set status = 'suspended' where is_test and status = 'approved' and (full_name ~ '^Ajudante [0-9a-f]{8}$' or full_name = 'Pessoa de teste (teste)') and created_at < now() - interval '10 minutes'`);
  const local = (h: number) => new Date(Date.now() + (h - 3) * 36e5).toISOString().slice(0, 16);
  await switchTo(page, email);
  await page.goto("/conta/servicos/novo");
  await page.getByLabel("Modalidade").selectOption({ label: "Ajudante por diária" });
  await expect(page.getByLabel("Tipo de veículo")).toHaveCount(0);
  await page.getByLabel("Local de trabalho").fill("Rua Teste, 10");
  await page.getByLabel("Cidade").selectOption({ label: "Salvador/BA" });
  await page.getByLabel("Início").fill(local(30));
  await page.getByLabel("Término previsto").fill(local(38));
  await page.getByLabel(/Valor de cada diária/).fill("100");
  await page.getByLabel("O que será feito").fill("Separar e conferir pedidos");
  await page.getByRole("button", { name: "Publicar serviço" }).click();
  await expect(page.getByText("Aguardando contratação")).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: helper }).getByRole("button", { name: "Convidar" }).click();
  await expect(page.getByText("Saldo insuficiente para contratar.")).toBeVisible();
  const service = page.url(), id = service.split("/").pop()!;

  await page.goto("/conta/extrato/saldo?adicionar=1");
  const add = page.getByRole("dialog", { name: "Adicionar saldo" });
  await add.getByLabel("Valor do depósito (R$)").fill("300,00");
  await add.getByRole("button", { name: "Criar depósito de teste" }).click();
  await page.getByRole("button", { name: "Simular depósito recebido" }).click();
  await expect(page.getByText("Depósito confirmado")).toBeVisible();
  await expect(page.getByText("Saldo disponível", { exact: true }).locator("..")).toContainText("300,00");
  await noOverflow(page);
  await page.goto(service);
  await page.getByRole("listitem").filter({ hasText: helper }).getByRole("button", { name: "Convidar" }).click();
  await expect(page.getByText("Valor reservado", { exact: true })).toBeVisible();
  await page.goto("/conta/extrato");
  await expect(page.getByText("Reservado em serviços", { exact: true }).locator("..")).toContainText("110,00");
  await page.getByRole("navigation", { name: "Histórico" }).getByRole("link", { name: "Reservas" }).click();
  await expect(page.getByText(/^Reserva do serviço/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/^Depósito SIMULADO/).filter({ visible: true })).toHaveCount(0);
  await noOverflow(page);

  // Entrega registrada, empresa contesta e a operação decide
  sql(`update services set status = 'delivered', confirm_by = now() + interval '72 hours' where id = '${id}'; insert into service_proofs (service_id, storage_path, receiver_name) values ('${id}', 'service/${id}/x.pdf', 'Fulano');`);
  await page.goto(service);
  await expect(page.getByText(/será confirmado em/)).toBeVisible();
  await page.getByText("Algo deu errado? Contestar").click();
  await page.getByLabel(/O que aconteceu \(o profissional/).fill("Faltou metade dos pedidos");
  await page.getByRole("button", { name: "Abrir contestação" }).click();
  await expect(page.getByText("Operação em contestação")).toBeVisible();
  await noOverflow(page);
  await switchTo(page, await user("operations"));
  await page.goto(`/admin/servicos/${id}`);
  await page.getByLabel("Decisão").selectOption({ label: "Cancelar e devolver o valor à empresa" });
  await page.getByLabel("Explicação para as partes").fill("Serviço não foi concluído");
  await page.getByRole("button", { name: "Resolver contestação" }).click();
  await expect(page.getByText("Reserva liberada")).toBeVisible();

  // Reembolso com conta de destino conferida
  await switchTo(page, email);
  await page.goto("/conta/extrato/reembolsos");
  await page.getByLabel("Tipo da chave Pix").selectOption("cnpj");
  await page.getByLabel("Chave Pix", { exact: true }).fill(taxId);
  await page.getByRole("button", { name: "Salvar conta" }).click();
  await page.getByLabel("Valor (R$)").fill("300,01");
  await page.getByRole("button", { name: "Pedir reembolso" }).click();
  await expect(page.getByText(/maior que o saldo disponível/)).toBeVisible();
  await page.getByLabel("Valor (R$)").fill("100,00");
  await page.getByRole("button", { name: "Pedir reembolso" }).click();
  await expect(page.getByText("Solicitado", { exact: true }).first()).toBeVisible();
  await noOverflow(page);
  await switchTo(page, await user("finance"));
  await page.goto("/admin/financeiro/reembolsos");
  const row = page.getByRole("listitem").filter({ hasText: company });
  await row.getByRole("button", { name: "Aprovar conta de destino" }).click();
  await row.getByRole("button", { name: "Aprovar reembolso" }).click();
  await row.getByRole("button", { name: "Enviar para pagamento" }).click();
  await noOverflow(page);
  await row.getByRole("button", { name: "Simular pagamento concluído" }).click();
  await expect(row).toHaveCount(0);
  await page.goto(`/admin/financeiro/carteira?teste=1&empresa=${encodeURIComponent(company)}`);
  await expect(page.getByRole("link", { name: /Reembolso nº \d+ pago/ })).toBeVisible();
  await noOverflow(page);
  await page.goto(`/admin/financeiro/carteira?empresa=${encodeURIComponent(company)}`);
  await expect(page.getByText("Nenhuma movimentação com estes filtros.")).toBeVisible();
  await page.goto("/admin/financeiro/parceiro?teste=1");
  await expect(page.getByText("nenhuma operação daqui movimenta dinheiro real")).toBeVisible();
  await noOverflow(page);
  expect((await page.request.post("/api/parceiro/webhook", { data: {} })).status()).toBe(503);
});

test("empresa completa o contato, pede crédito e recebe a liberação", async ({ page }) => {
  const email = await user(), finance = await user("finance"), cid = crypto.randomUUID(), name = `Painel Teste ${cid.slice(0, 8)}`;
  sql(`insert into companies (id, legal_name, cnpj, status) values ('${cid}', '${name}', '${newCnpj()}', 'approved'); insert into company_members (company_id, user_id) select '${cid}', id from auth.users where email = '${email}';
    update profiles set contact_confirmed_at = null where id = (select id from auth.users where email = '${email}')`);
  await switchTo(page, email);
  const box = page.getByRole("dialog", { name: "Complete seus dados de contato" });
  await box.getByLabel("WhatsApp com DDD").fill("(71) 99999-0000");
  await box.getByLabel("Área").selectOption("Logística");
  await box.getByLabel("Cargo").selectOption("Gerência");
  await box.getByLabel(/me chamar no WhatsApp/).check();
  await box.getByRole("button", { name: "Salvar meus dados" }).click();
  await expect(box).toHaveCount(0);
  await expect(page.getByText("Tudo em dia.")).toBeVisible();
  await noOverflow(page);
  await page.getByRole("link", { name: "Adicionar saldo" }).click();
  const add = page.getByRole("dialog", { name: "Adicionar saldo" });
  await add.getByLabel("Valor do depósito (R$)").fill("3.000,00");
  await expect(add.getByText(/R\$\s3\.000,00/).last()).toBeVisible();
  await add.getByRole("button", { name: "Pedir dados de pagamento" }).click();
  await expect(page.getByText("Aguardando dados de pagamento")).toBeVisible();
  await noOverflow(page);
  await page.goto("/conta/ocorrencias");
  await expect(page.getByText("Nenhuma ocorrência em aberto.")).toBeVisible();
  await page.goto("/conta/contrato");
  await expect(page.getByRole("heading", { name: "Contrato e privacidade" })).toBeVisible();
  await noOverflow(page);
  await page.goto("/conta/perfil");
  await expect(page.getByLabel("Cargo")).toHaveValue("Gerência");
  await noOverflow(page);

  await switchTo(page, finance);
  await page.goto("/admin/financeiro/pedidos");
  const row = page.getByRole("listitem").filter({ hasText: name });
  await row.getByLabel(/Pix, conta/).fill("Pix CNPJ de teste\nRecebedor: Mlog");
  await row.getByRole("button", { name: "Enviar para a empresa" }).click();
  await expect(row.getByText("Aguardando depósito")).toBeVisible();
  await noOverflow(page);
  await switchTo(page, email);
  await page.goto("/conta/extrato/saldo");
  await expect(page.getByText("Recebedor: Mlog")).toBeVisible();
  await switchTo(page, finance);
  await page.goto("/admin/financeiro/pedidos");
  await row.getByLabel("Identificação do comprovante").fill("E2E123");
  await row.getByRole("button", { name: "Confirmar e liberar saldo" }).click();
  await expect(row).toHaveCount(0);
  await page.goto("/admin/financeiro/notas?situacao=depositos");
  await expect(page.getByRole("heading", { name: "Notas para as empresas" })).toBeVisible();
  const deposit = page.getByRole("listitem").filter({ hasText: name }).filter({ hasText: "3.000,00" });
  await deposit.getByText("Emitir e anexar nota").click();
  await deposit.getByLabel("Número da nota").fill(`M ${cid}`);
  await deposit.getByLabel(/Arquivo da nota/).setInputFiles({ name: "m.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 nota mlog") });
  await noOverflow(page);
  await deposit.getByRole("button", { name: "Anexar nota" }).click();
  await expect(deposit.getByRole("link", { name: "Abrir nota" })).toBeVisible();
  await switchTo(page, email);
  await page.goto("/conta/extrato/saldo");
  await expect(page.getByText("Depósito confirmado")).toBeVisible();
  expect(await (await page.request.get((await page.getByRole("link", { name: "Baixar nota" }).getAttribute("href"))!)).text()).toContain("nota mlog");
  await expect(page.getByText("Saldo disponível").locator("..")).toContainText("3.000,00");
  await page.getByRole("button", { name: "Esconder valores" }).click();
  await expect(page.locator("dd.tabular-nums").first()).toHaveCSS("filter", /blur/);
});

test("equipe configura duas etapas e administrador controla os acessos", async ({ page }) => {
  const email = await user("operations", false), admin = await user("admin"), fresh = await user();
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Confirmação em duas etapas" })).toBeVisible();
  for (const path of ["/admin", "/admin/empresas", "/exportar/extrato?visao=mlog"]) { await page.goto(path); await expect(page).toHaveURL(/\/verificar/); }
  await page.getByRole("button", { name: "Configurar agora" }).click();
  await expect(page.getByAltText(/Código QR/)).toBeVisible();
  expect(await page.getByAltText(/Código QR/).evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  const key = (await page.getByTestId("secret").textContent())!;
  await noOverflow(page);
  await page.getByLabel("Código de 6 números").fill("abc");
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Informe os 6 números")).toBeVisible();
  await page.getByLabel("Código de 6 números").fill(totp(key));
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/equipe");
  await expect(page).toHaveURL(/\/admin$/);

  await switchTo(page, admin);
  await page.goto("/admin/equipe");
  await page.getByLabel("E-mail da conta").fill(fresh);
  await page.getByLabel("Papel").selectOption("finance");
  await page.getByRole("button", { name: "Salvar acesso" }).click();
  await expect(page.getByText("Acesso salvo.")).toBeVisible();
  const member = page.getByRole("listitem").filter({ hasText: fresh });
  await expect(member).toContainText("Financeiro");
  await noOverflow(page);
  await member.getByText("Alterar acesso").click();
  await member.getByRole("button", { name: "Retirar da equipe" }).click();
  await expect(member).toHaveCount(0);
  await page.goto("/admin/auditoria?tipo=staff_roles");
  await expect(page.getByText("Apagou: Papel na equipe").first()).toBeVisible();
  await noOverflow(page);
});

test("administrador cria contas de teste e a oferta avisa na hora", async ({ browser, page }) => {
  test.setTimeout(120_000);
  const [companyEmail, helperEmail, admin] = [await user(), await user(), await user("admin")];
  await switchTo(page, admin);
  for (const [email, kind] of [[companyEmail, "Empresa"], [helperEmail, "Ajudante"]]) {
    await page.goto("/admin/cadastros-incompletos");
    const row = page.getByRole("listitem").filter({ hasText: email });
    await row.getByText("Usar como conta de teste").click();
    await row.getByLabel("Testar como").selectOption({ label: kind });
    await noOverflow(page);
    await row.getByRole("button", { name: "Criar conta de teste" }).click();
    await expect(page.getByRole("heading", { name: "Conta de teste", exact: true })).toBeVisible();
  }
  const phone = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  await switchTo(phone, helperEmail);
  await expect(phone.getByText(/Conta de teste\. Depósitos/)).toBeVisible();

  const local = (h: number) => new Date(Date.now() + (h - 3) * 36e5).toISOString().slice(0, 16), place = `Rua ${companyEmail.slice(11, 19)}`;
  await switchTo(page, companyEmail);
  await page.goto("/conta/servicos/novo");
  await page.getByLabel("Modalidade").selectOption({ label: "Ajudante por diária" });
  await page.getByLabel("Local de trabalho").fill(place);
  await page.getByLabel("Cidade").selectOption({ label: "Barreiras/BA" });
  await page.getByLabel("Início").fill(local(30));
  await page.getByLabel("Término previsto").fill(local(38));
  await page.getByLabel(/Valor de cada diária/).fill("120");
  await page.getByLabel("O que será feito").fill("Teste de aviso");
  await page.getByLabel("Calça comprida").check();
  await expect(page.getByText("Sapato fechado e colete refletivo: sempre obrigatórios")).toBeVisible();
  await page.getByLabel("Outra exigência (opcional)").fill("Crachá na portaria");
  await page.getByRole("button", { name: "Publicar serviço" }).click();
  await expect(page.getByText("Aguardando contratação")).toBeVisible();

  await phone.goto("/conta/avisos");
  await expect(phone.getByText(/Ajudante por diária em Barreiras/).first()).toBeVisible();
  await noOverflow(phone);
  await phone.getByRole("link", { name: /para você/ }).first().click();
  await openOffer(phone, place);
  await expect(phone.getByText("Calça comprida, Sapato fechado, Colete refletivo")).toBeVisible();
  await expect(phone.getByText("Crachá na portaria").first()).toBeVisible();
  await phone.getByRole("button", { name: "Tenho interesse", exact: true }).click();
  await expect(phone.getByText("Você se candidatou").first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Escolher/ }).first()).toBeVisible();
});

test("quem não confirmou o e-mail aparece no painel e recebe outro", async ({ page, request }) => {
  const email = `parou-${crypto.randomUUID()}@teste.local`, count = async () => (await (await request.get(`http://127.0.0.1:54324/api/v1/search?query=to:${email}`)).json()).messages.length;
  await page.goto("/criar-conta");
  await page.getByLabel("Seu nome").fill("Parou no Meio");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel(/Senha/).fill(password);
  await page.getByLabel(/aviso de privacidade/).check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByText("Enviamos um link")).toBeVisible();
  await expect.poll(count).toBe(1);
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "Reenviar e-mail de confirmação" }).click();
  await expect(page.getByText("Pedido feito.")).toBeVisible();
  await expect.poll(count).toBe(2);
  await login(page, email);
  await expect(page.getByText("Confirme seu e-mail pelo link")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reenviar e-mail de confirmação" })).toBeVisible();
  await noOverflow(page);

  await switchTo(page, await user("admin"));
  await page.goto("/admin/profissionais");
  await page.getByRole("link", { name: /não termin.* o cadastro/ }).click();
  const row = page.getByRole("listitem").filter({ hasText: email });
  await expect(row).toContainText("Falta confirmar o e-mail.");
  await noOverflow(page);
  await row.getByRole("button", { name: "Reenviar e-mail" }).click();
  await expect(row.getByText("E-mail enviado.")).toBeVisible();
  await expect.poll(count).toBe(3);
  await page.context().clearCookies();
  await page.goto(await mailLink(request, email));
  await expect(page.getByRole("heading", { name: "Complete seu cadastro" })).toBeVisible();
});

test("proteções do navegador e página inexistente", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) problems.push(m.text()); });
  const r = await page.goto("/");
  expect(r!.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  await page.goto("/criar-conta");
  expect(problems).toEqual([]);
  expect((await page.goto("/nao-existe"))!.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
});

test("celular ativa a notificação, recebe o aviso na tela e desliga ao sair", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium");
  const email = await user(), pid = crypto.randomUUID(), device = createECDH("prime256v1"), endpoint = `https://fcm.googleapis.com/fcm/send/teste-${pid}`;
  sql(`insert into professionals (id, user_id, kinds, full_name, cpf, status) select '${pid}', id, '{helper}', 'Aparelho Teste', '${newCpf()}', 'approved' from auth.users where email = '${email}'`);
  // O navegador de teste não fala com o serviço do Google: só a assinatura do aparelho é simulada.
  const keys = { p256dh: device.generateKeys("base64url"), auth: randomBytes(16).toString("base64url") };
  await page.context().grantPermissions(["notifications"], { origin: "http://localhost:3000" });
  await page.addInitScript(({ endpoint, keys }) => {
    const sub = { endpoint, toJSON: () => ({ endpoint, keys }), unsubscribe: async () => { sessionStorage.removeItem("ligado"); return true; } };
    PushManager.prototype.subscribe = async function () { sessionStorage.setItem("ligado", "1"); return sub as unknown as PushSubscription; };
    PushManager.prototype.getSubscription = async () => (sessionStorage.getItem("ligado") ? (sub as unknown as PushSubscription) : null);
  }, { endpoint, keys });
  const devices = () => sql(`select count(*) from private.push_subscriptions s join auth.users u on u.id = s.user_id where u.email = '${email}'`).trim();
  await switchTo(page, email);
  await page.goto("/conta/inicio");
  await page.getByRole("button", { name: "Ativar notificações" }).click();
  await expect(page.getByText("Notificações ligadas.")).toBeVisible();
  expect(devices()).toBe("1");
  await noOverflow(page);
  await page.goto("/conta/avisos");
  await expect(page.getByRole("heading", { name: "Notificações na tela: ligadas" })).toBeVisible();
  await page.getByRole("button", { name: "Enviar teste" }).click();
  await expect(page.getByText(/Bloqueie a tela agora/)).toBeVisible();
  await page.getByRole("button", { name: "Enviar teste" }).click();
  await expect(page.getByText(/Aguarde 30 segundos/)).toBeVisible();

  // Entrega de verdade ao service worker, como faz o serviço de notificação
  const cdp = await page.context().newCDPSession(page);
  const id = new Promise<string>((ok) => cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => { const r = e.registrations.find((x) => x.scopeURL.startsWith("http://localhost:3000")); if (r) ok(r.registrationId); }));
  // Sem o service worker ativo, o navegador descarta a entrega.
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state)).toBe("activated");
  await cdp.send("ServiceWorker.enable");
  await cdp.send("ServiceWorker.deliverPushMessage", { origin: "http://localhost:3000", registrationId: await id, data: JSON.stringify({ title: "Nova oferta para você", body: "Ajudante em Salvador", path: "/conta/ofertas", tag: "t1" }) });
  await expect.poll(() => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title}|${n.body}|${n.data.path}`))).toEqual(["Nova oferta para você|Ajudante em Salvador|/conta/ofertas"]);

  await page.goto("/conta");
  await page.getByRole("button", { name: "Sair da conta" }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(devices()).toBe("0");
});

test("administrador preenche os contratos com os dados da Mlog", async ({ page }) => {
  await switchTo(page, await user("admin"));
  await page.goto("/admin/configuracoes/contrato");
  await page.getByLabel("Razão social").fill("Mlog Teste Ltda");
  await page.getByLabel("CNPJ", { exact: true }).fill("11.222.333/0001-81");
  await page.getByLabel("Endereço completo").fill("Rua de Teste, 10, Centro, Salvador/BA");
  await page.getByLabel("Cidade do foro").fill("Salvador");
  await page.getByRole("button", { name: /Preencher os contratos|Salvar mudanças/ }).click();
  await expect(page.getByLabel("Texto do contrato").getByText(/Mlog Teste Ltda, CNPJ 11\.222\.333\/0001-81, com sede em Rua de Teste/)).toBeVisible();
  await page.getByRole("link", { name: "Agregados com veículo" }).click();
  await expect(page.getByLabel("Texto do contrato").getByText(/foro de Salvador\/BA/)).toBeVisible();
  await noOverflow(page);
});

test("profissional faz a integração e consulta a ajuda", async ({ page }) => {
  const email = await user(), pid = crypto.randomUUID();
  sql(`insert into professionals (id, user_id, kinds, full_name, cpf, status) select '${pid}', id, '{helper}', 'Integra Teste', '${newCpf()}', 'pending' from auth.users where email = '${email}'`);
  signContract(pid);
  await switchTo(page, email);
  await page.goto("/conta/inicio");
  await expect(page.getByRole("heading", { name: "Falta pouco para começar" })).toBeVisible();
  await noOverflow(page);
  await page.getByRole("link", { name: /Integração.*0 de 6/ }).click();
  await page.getByRole("link", { name: "Começar" }).click();
  await page.getByLabel("É descontada dos R$ 200").check();
  await page.getByRole("button", { name: "Responder" }).click();
  await expect(page.getByText("Ainda não. Leia os pontos de novo")).toBeVisible();
  for (const answer of ["É cobrada da empresa, por fora", "Quando a empresa me escolhe e eu aceito", "Envio o comprovante pelo aplicativo", "Chamar o socorro", "O valor fica aguardando a nota", "Desisto pelo aplicativo e digo o motivo"]) {
    await page.getByLabel(answer).check();
    await noOverflow(page);
    await page.getByRole("button", { name: "Responder" }).click();
  }
  await expect(page.getByText("Integração concluída. Bom trabalho!")).toBeVisible();
  await page.goto("/conta/integracao/veiculo");
  await expect(page.getByRole("heading", { name: "Veículo e carga" })).toHaveCount(0);
  sql(`update professionals set status = 'approved' where id = '${pid}'`);
  await page.goto("/conta");
  await expect(page.getByText("Novo na Mlog")).toBeVisible();
  await noOverflow(page);
  await page.getByRole("link", { name: "Central de ajuda" }).click();
  await page.getByLabel("Qual é a sua dúvida?").fill("nota fiscal prefeitura");
  await page.getByText("Como informo a nota fiscal?").click();
  await expect(page.getByText("Valor igual ao do serviço")).toBeVisible();
  await expect(page.getByText("Como ganho pontos?")).toHaveCount(0);
  await noOverflow(page);
  await page.goto("/conta/privacidade");
  await expect(page.getByRole("heading", { name: "Seus direitos" })).toBeVisible();
  await noOverflow(page);
});

test("profissional envia a foto e só a empresa em que se candidatou vê", async ({ page }) => {
  const [email, companyEmail, otherEmail] = [await user(), await user(), await user()], [pid, cid, other, sid] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()], name = `Foto ${pid.slice(0, 8)}`;
  sql(`insert into professionals (id, user_id, kinds, full_name, cpf, status) select '${pid}', id, '{helper}', '${name}', '${newCpf()}', 'approved' from auth.users where email = '${email}';
    insert into professional_regions select '${pid}', id from regions where city = 'Salvador';
    insert into companies (id, legal_name, cnpj, status) values ('${cid}', 'Empresa ${name}', '${newCnpj()}', 'approved'), ('${other}', 'Outra ${name}', '${newCnpj()}', 'approved');
    insert into company_members (company_id, user_id) select '${cid}'::uuid, id from auth.users where email = '${companyEmail}' union all select '${other}'::uuid, id from auth.users where email = '${otherEmail}';
    insert into services (id, company_id, modality_id, origin, origin_region_id, starts_at, due_at, unit_price_cents, units) select '${sid}', '${cid}', m.id, 'Rua Foto', r.id, now() + interval '2 days', now() + interval '3 days', 10000, 1 from service_modalities m, regions r where m.worker_kind = 'helper' and m.unit = 'per_day' and m.active and r.city = 'Salvador' limit 1`);
  signContract(pid);
  await switchTo(page, email);
  await page.goto("/conta");
  await page.getByRole("link", { name: "Adicionar foto de perfil" }).click();
  await page.getByLabel("Escolher foto").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("não é imagem") });
  await expect(page.getByText("Não foi possível abrir esta foto.")).toBeVisible();
  await page.getByLabel("Escolher foto").setInputFiles("src/assets/motorista.jpg");
  await expect(page.getByAltText("Prévia da sua foto")).toBeVisible();
  await noOverflow(page);
  await page.getByRole("button", { name: "Salvar foto" }).click();
  await expect(page.getByAltText("Foto de você")).toBeVisible();
  const url = (await page.getByAltText("Foto de você").getAttribute("src"))!, photo = await page.request.get(url);
  expect(photo.headers()["content-type"]).toBe("image/jpeg");
  expect((await photo.body()).length).toBeLessThan(150_000);
  sql(`insert into service_applications (service_id, professional_id, status) values ('${sid}', '${pid}', 'applied')`);
  await switchTo(page, companyEmail);
  await page.goto(`/conta/servicos/${sid}`);
  await expect(page.getByAltText(`Foto de ${name}`)).toBeVisible();
  await noOverflow(page);
  await switchTo(page, otherEmail);
  expect((await page.request.get(url)).status()).toBe(404);
  await page.context().clearCookies();
  expect((await page.request.get(url)).status()).toBe(404);
  await switchTo(page, await user("operations"));
  await page.goto(`/admin/profissionais/${pid}`);
  await expect(page.getByAltText(`Foto de ${name}`)).toBeVisible();
  await page.getByRole("button", { name: "Remover foto" }).click();
  await expect(page.getByAltText(`Foto de ${name}`)).toHaveCount(0);
});

test("aplicativo abre com a apresentação e troca de aba ao deslizar", async ({ page, isMobile }) => {
  await page.goto("/bem-vindo");
  await expect(page.getByRole("heading", { name: "Seu próximo serviço está na Bahia" })).toBeInViewport();
  for (const title of ["Veja o valor antes de aceitar", "Tudo pelo celular", "Saiba o que tem a receber"]) {
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("heading", { name: title })).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByRole("link", { name: "Criar conta grátis" })).toHaveAttribute("href", "/criar-conta?perfil=profissional");
  await noOverflow(page);
  const email = await user(), pid = crypto.randomUUID();
  sql(`insert into professionals (id, user_id, kinds, full_name, cpf, status) select '${pid}', id, '{helper}', 'Desliza Teste', '${newCpf()}', 'approved' from auth.users where email = '${email}'`);
  signContract(pid);
  await switchTo(page, email);
  await page.goto("/conta/inicio");
  await expect(page.getByRole("heading", { name: "Olá, Desliza" })).toBeVisible();
  await noOverflow(page);
  if (!isMobile) return;
  const touch = await page.context().newCDPSession(page);
  const swipe = async (from: number, to: number, y: number) => {
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from, y }] });
    for (let i = 1; i <= 8; i++) { await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from + ((to - from) * i) / 8, y }] }); await page.waitForTimeout(15); }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const y = (await page.getByRole("heading", { name: "Fique por dentro" }).boundingBox())!.y;
  await swipe(320, 60, y);
  await expect(page).toHaveURL(/ofertas$/);
  await expect(page.getByRole("heading", { name: "Ofertas para você" })).toBeVisible();
  await swipe(60, 330, 500);
  await expect(page).toHaveURL(/inicio$/);
  // Dentro de um carrossel, o gesto rola os cartões e não troca de aba.
  await page.goto("/conta/treinalog");
  const course = page.locator("[data-swipe] li").first(), box = (await course.boundingBox())!;
  await swipe(320, 60, box.y + 60);
  await expect.poll(async () => (await course.boundingBox())!.x).toBeLessThan(box.x - 50);
  await expect(page).toHaveURL(/treinalog$/);
});

test("profissional conclui curso do TreinaLog e o certificado é conferido", async ({ page, browser }) => {
  const email = await user(), pid = crypto.randomUUID(), cpf = newCpf();
  sql(`insert into professionals (id, user_id, kinds, full_name, cpf, status) select '${pid}', id, '{helper}', 'Treina Teste', '${cpf}', 'pending' from auth.users where email = '${email}'`);
  signContract(pid);
  await switchTo(page, email);
  await page.goto("/conta/inicio");
  await page.getByRole("navigation").getByRole("link", { name: "TreinaLog" }).click();
  await expect(page.getByRole("heading", { name: "Biblioteca de cursos" })).toBeVisible();
  await expect(page.getByText("Direção defensiva")).toHaveCount(0);
  await noOverflow(page);
  await page.getByRole("link", { name: /Entrega de carga fracionada/ }).first().click();
  await expect(page.getByText("Abre quando você concluir as 5 aulas.")).toBeVisible();
  expect((await page.request.get("/conta/treinalog/fracionada/certificado")).status()).toBe(404);
  await noOverflow(page);
  await page.getByRole("link", { name: "Começar o curso" }).click();
  await expect(page.locator("video")).toBeVisible();
  const part = await page.request.get("/treinalog/fracionada-1.mp4", { headers: { range: "bytes=0-99" } });
  expect(part.status()).toBe(206);
  expect(part.headers()["content-type"]).toBe("video/mp4");
  await page.getByLabel("Coloco embaixo dos outros volumes", { exact: true }).check();
  await page.getByRole("button", { name: "Responder" }).click();
  await expect(page.getByText("Ainda não. Reveja a aula")).toBeVisible();
  for (const [i, answer] of ["Fotografo e aviso antes de sair", "O da última entrega", "Junto com quem recebe", "Ainda no local da entrega", "Procuro de novo no baú"].entries()) {
    await expect(page.getByText(`Aula ${i + 1} de 5`)).toBeVisible();
    await page.getByLabel(answer, { exact: true }).check();
    await noOverflow(page);
    await page.getByRole("button", { name: "Responder" }).click();
  }
  await expect(page.getByRole("heading", { name: "Prova final" })).toBeVisible();
  const pick = async (key: number[]) => { for (const [i, k] of key.entries()) await page.locator(`input[name="q${i}"][value="${k}"]`).check(); await page.getByRole("button", { name: "Concluir curso" }).click(); };
  await pick([0, 2, 0, 2, 0]);
  await expect(page.getByText("Reveja a pergunta 1 e tente de novo.")).toBeVisible();
  await noOverflow(page);
  await pick([1, 2, 0, 2, 0]);
  await expect(page.getByRole("heading", { name: "Curso concluído. Parabéns!" })).toBeVisible();
  const file = await page.request.get("/conta/treinalog/fracionada/certificado");
  expect(file.headers()["content-type"]).toBe("application/pdf");
  expect((await file.body()).subarray(0, 4).toString()).toBe("%PDF");
  const { data } = await db.from("course_completions").select("code").eq("professional_id", pid).single();
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/certificado/${data!.code}`);
  await expect(visitor.getByRole("heading", { name: "Certificado válido" })).toBeVisible();
  await expect(visitor.getByText("Treina Teste")).toBeVisible();
  await expect(visitor.getByText(cpf)).toHaveCount(0);
  await noOverflow(visitor);
  await visitor.goto("/certificado/NAOEXISTE");
  await expect(visitor.getByRole("heading", { name: "Certificado não encontrado" })).toBeVisible();
  await visitor.goto("/login");
  await noOverflow(visitor);
  await visitor.context().close();
});

test("profissional entra com o CPF", async ({ page }) => {
  const email = await user(), cpf = newCpf();
  sql(`insert into professionals (user_id, kinds, full_name, cpf, status) select id, '{helper}', 'Entra Cpf', '${cpf}', 'pending' from auth.users where email = '${email}'`);
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Esqueci minha senha" })).toBeVisible();
  await noOverflow(page);
  const enter = async (secret: string) => { await page.getByLabel("CPF ou e-mail").fill(cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")); await page.getByLabel("Senha", { exact: true }).fill(secret); await page.getByRole("button", { name: "Entrar", exact: true }).click(); };
  await page.getByLabel("Senha", { exact: true }).fill("abc");
  await page.getByRole("button", { name: "Mostrar o que foi digitado" }).click();
  await expect(page.getByLabel("Senha", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("switch", { name: "Lembrar acesso" }).check();
  await enter("senha-errada-1");
  await expect(page.getByText("CPF ou senha incorretos.")).toBeVisible();
  // O aparelho guarda só o CPF, e só enquanto a chave estiver ligada.
  await page.reload();
  await expect(page.getByLabel("CPF ou e-mail")).toHaveValue(/\d{3}\.\d{3}\.\d{3}-\d{2}/);
  await expect(page.getByLabel("Senha", { exact: true })).toHaveValue("");
  await page.getByRole("switch", { name: "Lembrar acesso" }).uncheck();
  await enter(password);
  await expect(page).toHaveURL(/\/conta/);
  await expect(page.getByRole("heading", { name: /Olá, Entra/ })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("mlog-acesso"))).toBeNull();
});

test("administrador cadastra o piso da ANTT e os eixos", async ({ page }) => {
  await switchTo(page, await user("admin"));
  await page.goto("/admin/configuracoes/piso");
  await page.getByLabel("Tipo de carga").selectOption({ label: "Granel sólido" });
  await page.getByLabel("Em vigor desde").fill("2021-01-01");
  await page.getByLabel("Portaria").fill("Número de teste");
  const two = page.getByRole("group", { name: "2 eixos" });
  await two.getByLabel("CCD").fill("abc");
  await two.getByLabel("CC (R$)").fill("123,45");
  await page.getByLabel("Conferi os números").check();
  await page.getByRole("button", { name: "Salvar tabela" }).click();
  await expect(page.getByText("Confira os números de 2 eixos.")).toBeVisible();
  await two.getByLabel("CCD").fill("1,2345");
  await page.getByRole("button", { name: "Salvar tabela" }).click();
  await expect(page.getByText("Tabela salva.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "1,2345" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "R$ 123,45" })).toBeVisible();
  await noOverflow(page);
});

test("agregado propõe outro valor, empresa aceita e salva nos favoritos", async ({ page }) => {
  test.setTimeout(120_000);
  const tag = crypto.randomUUID().slice(0, 8), [companyEmail, driverEmail, admin] = [await user(), await user(), await user("admin")], [cid, pid, vid] = Array.from({ length: 3 }, () => crypto.randomUUID()), name = `Nina${tag}`;
  const as = (email: string) => `select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = '${email}'), 'role', 'authenticated', 'aal', 'aal2')::text, false);`;
  sql(`insert into companies (id, legal_name, cnpj, status) values ('${cid}', 'Proposta ${tag}', '${newCnpj()}', 'approved');
    insert into company_members (company_id, user_id) select '${cid}', id from auth.users where email = '${companyEmail}';
    insert into professionals (id, user_id, kinds, full_name, cpf, status, cnh_category, cnh_expires_on, phone, rntrc) select '${pid}', id, '{carrier}', '${name} Teste', '${newCpf()}', 'approved', 'B', '2099-12-31', '71988887777', '123' from auth.users where email = '${driverEmail}';
    insert into professional_regions select '${pid}', id from regions where city = 'Feira de Santana';
    insert into vehicles (id, vehicle_type_id, plate, capacity_kg, body, owner_professional_id) select '${vid}', id, '${random(3).map((n) => "ABCDEFGHIJ"[n]).join("")}${random(1)[0]}B${random(2).join("")}', 900, 'Baú', '${pid}' from vehicle_types where name = 'Van';
    insert into vehicle_documents (vehicle_id, kind, storage_path, status) values ('${vid}', 'CRLV', 'teste/${vid}', 'approved');
    insert into staff_roles select id, 'finance' from auth.users where email = '${admin}';
    ${as(admin)} select record_deposit('${cid}', 100000, current_date - 1, 'teste', gen_random_uuid());`);
  signContract(pid);
  sql(`${as(companyEmail)} select publish_service(jsonb_build_object('company_id', '${cid}', 'modality_id', (select id from service_modalities where name = 'Veículo com motorista por carga'), 'origin', 'Galpão ${tag}', 'origin_region_id', r.id, 'destination_region_id', r.id, 'starts_at', now() + interval '3 hours', 'due_at', now() + interval '9 hours', 'vehicle_type_id', (select id from vehicle_types where name = 'Van'), 'unit_price_cents', 30000, 'units', 1, 'distance_km', 60, 'stops', 4, 'areas', 'Tomba ${tag}', 'load_kind', 'partial', 'cargo', 'general', 'toll', 'company', 'toll_cents', 2500, 'insurance_by', 'driver')) from regions r where r.city = 'Feira de Santana';`);
  await switchTo(page, driverEmail);
  await page.goto("/conta/ofertas");
  const offer = await openOffer(page, `Tomba ${tag}`);
  await expect(offer).toContainText("Fracionada, carga geral");
  await expect(offer).toContainText("Vale de R$ 25,00, pago à parte pela empresa");
  await offer.getByText("Propor outro valor").click();
  await offer.getByLabel("Quanto você pede pela carga (R$)").fill("250");
  await offer.getByLabel("Motivo (a empresa vai ver)").fill("Trecho de terra");
  await offer.getByRole("button", { name: "Enviar proposta" }).click();
  await expect(offer.getByText("Informe um valor maior que o da oferta.")).toBeVisible();
  await offer.getByLabel("Quanto você pede pela carga (R$)").fill("400");
  await noOverflow(page);
  await offer.getByRole("button", { name: "Enviar proposta" }).click();
  await expect(offer.getByText("Você propôs R$ 400,00. Aguarde a resposta da empresa.")).toBeVisible();

  await switchTo(page, companyEmail);
  await page.goto("/conta/inicio");
  await page.getByRole("link", { name: /Proposta de valor no serviço/ }).click();
  await expect(page.getByText("Trecho de terra")).toBeVisible();
  await expect(page.getByText("R$ 440,00")).toBeVisible();
  await noOverflow(page);
  await page.getByRole("button", { name: "Aceitar proposta" }).click();
  await expect(page.getByText("Proposta aceita. A oferta era de R$ 300,00.")).toBeVisible();
  await page.getByLabel("Comprovante do vale-pedágio").fill("VP-1");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Dados salvos.")).toBeVisible();
  await page.getByRole("button", { name: "Salvar nos favoritos" }).click();
  await expect(page.getByRole("button", { name: "Tirar dos favoritos" })).toBeVisible();
  const url = page.url();
  await page.goto("/conta/favoritos");
  await expect(page.getByRole("heading", { name: `${name} Teste` })).toBeVisible();
  await expect(page.getByText(/Novo na rota, 0 pontos/)).toBeVisible();
  await noOverflow(page);

  // Conta de teste já gera o contrato do serviço, com a marca de teste
  const sid = url.split("/").pop();
  sql(`update companies set is_test = true where id = (select company_id from services where id = '${sid}'); update professionals set is_test = true where id = (select professional_id from services where id = '${sid}')`);
  await switchTo(page, driverEmail);
  await page.goto(url);
  const paper = page.getByRole("region", { name: "Texto do contrato do serviço" });
  await expect(paper).toContainText("TESTE, SEM VALIDADE");
  await expect(paper).toContainText("Total: R$ 400,00.");
  await noOverflow(page);
  await page.getByLabel("Li e aceito o contrato deste serviço.").check();
  await page.getByRole("button", { name: "Aceitar serviço" }).click();
  await expect(page.getByText("Falta o motorista informar o seguro.")).toBeVisible();
  await page.getByText(/Contrato do serviço, aceito em/).click();
  await expect(page.getByText("Código do texto", { exact: true })).toBeVisible();
  await noOverflow(page);
  const file = await page.request.get(`/exportar/contrato-servico/${sid}`);
  expect(file.headers()["content-type"]).toBe("application/pdf");
  await page.getByLabel("Seguradora").fill("Seguradora Teste");
  await page.getByLabel("Número da apólice").fill("AP-9");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Registrar início" })).toBeVisible();
  await noOverflow(page);
  await page.getByRole("button", { name: "Registrar início" }).click();
  await expect(page.getByText("Em andamento").first()).toBeVisible();
});

test("recupera a senha pelo CPF sem revelar o e-mail", async ({ page, request }) => {
  const email = await user(), cpf = newCpf();
  sql(`insert into professionals (user_id, kinds, full_name, cpf, status) select id, '{helper}', 'Recupera Teste', '${cpf}', 'pending' from auth.users where email = '${email}'`);
  await page.goto("/recuperar-senha");
  await page.getByLabel("CPF ou e-mail").fill("123");
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByText("Informe os 11 números do CPF ou o e-mail.")).toBeVisible();
  await page.getByLabel("CPF ou e-mail").fill(cpf.replace(/(...)(...)(...)(..)/, "$1.$2.$3-$4"));
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByText("Se houver uma conta com esses dados")).toBeVisible();
  await expect(page.getByText(email)).toHaveCount(0);
  await page.goto(await mailLink(request, email));
  await expect(page).toHaveURL(/nova-senha|auth\/confirm/);
});

test("aplicativo instalado mostra a abertura uma vez, e o site não", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator(".splash")).toBeHidden();
  await page.addInitScript(() => { const real = window.matchMedia.bind(window); window.matchMedia = (q) => (q === "(display-mode: standalone)" ? ({ matches: true } as MediaQueryList) : real(q)); });
  await page.goto("/login");
  await expect(page.locator(".splash")).toBeVisible();
  await expect(page.locator(".splash")).toBeHidden();
  await page.reload();
  await expect(page.locator(".splash")).toBeHidden();
  const image = await page.locator('link[rel="apple-touch-startup-image"]').first().getAttribute("href");
  expect((await page.request.get(image!)).headers()["content-type"]).toBe("image/png");
});

test("operação registra a consulta da gerenciadora de risco", async ({ page }) => {
  const tag = crypto.randomUUID().slice(0, 8), name = `Aaa Risco ${tag}`, pid = crypto.randomUUID();
  // Regra continua desligada: ligar aqui bloquearia os testes que rodam ao mesmo tempo.
  sql(`update risk_settings set provider = 'Gerenciadora Teste'; insert into professionals (id, kinds, full_name, cpf, status) values ('${pid}', '{driver}', '${name}', '${newCpf()}', 'approved')`);
  await switchTo(page, await user("operations"));
  await page.goto("/admin/risco");
  await expect(page.getByText("Só o administrador muda a regra.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Salvar regra" })).toHaveCount(0);
  await noOverflow(page);
  await page.getByRole("link", { name }).click();
  await page.getByText("Registrar consulta").click();
  await page.getByLabel("Resultado").selectOption("adequate");
  await page.getByLabel("Número da consulta").fill(`P-${tag}`);
  await page.getByLabel("Válida até").fill(new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Salvar consulta" }).click();
  await expect(page.getByText(`protocolo P-${tag}`)).toBeVisible();
  await expect(page.getByText("Em dia. Vale a consulta mais recente.")).toBeVisible();
  await noOverflow(page);
  await switchTo(page, await user("admin"));
  await page.goto("/admin/risco");
  await expect(page.getByRole("button", { name: "Salvar regra" })).toBeVisible();
});

test("empresa usa o painel em grupos e simula o custo", async ({ page }, info) => {
  const email = await user(), cid = crypto.randomUUID();
  sql(`insert into companies (id, legal_name, cnpj, status, city, state) values ('${cid}', 'Painel ${cid.slice(0, 8)}', '${newCnpj()}', 'approved', 'Salvador', 'BA'); insert into company_members (company_id, user_id) select '${cid}', id from auth.users where email = '${email}'`);
  await switchTo(page, email); await page.goto("/conta/inicio");
  await expect(page.getByRole("heading", { name: "Minhas finanças" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Profissionais em Salvador" })).toBeVisible();
  await noOverflow(page);
  if (info.project.name === "computador") {
    const menu = page.getByRole("navigation", { name: "Painel da empresa" });
    await menu.getByRole("link", { name: "Depósitos e notas" }).click();
    await expect(page).toHaveURL(/extrato\/saldo/);
    await expect(menu.locator("[aria-current=page]")).toHaveText("Depósitos e notas");
    await menu.locator("summary", { hasText: "Operacional" }).click();
    await expect(menu.getByRole("link", { name: "Favoritos" })).toBeHidden();
    await menu.getByRole("link", { name: "Simular custo" }).click();
  } else { await page.getByRole("link", { name: "Simular custo" }).click(); }
  await page.getByLabel("Tipo de serviço").selectOption({ label: "Ajudante por diária" });
  await page.getByLabel(/^Valor por dia/).fill("200,00"); await page.getByLabel("Quantidade").fill("2");
  await page.getByRole("button", { name: "Calcular" }).click();
  const result = page.getByRole("status");
  await expect(result).toContainText("400,00"); await expect(result).toContainText("Total para a empresa");
  await noOverflow(page);
  await page.getByLabel(/^Valor por dia/).fill("abc"); await page.getByRole("button", { name: "Calcular" }).click();
  await expect(page.getByText("Confira o tipo, o valor e a quantidade.")).toBeVisible();
});

test("painéis da empresa e da Mlog funcionam como aplicativo no celular", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, await user("operations"));
  const menu = page.getByRole("navigation", { name: "Menu" });
  await expect(menu.getByRole("link", { name: /Serviços/ })).toBeVisible();
  await expect(menu.getByRole("link", { name: /Financeiro/ })).toHaveCount(0);
  await menu.getByRole("link", { name: /Serviços/ }).click();
  await expect(page.getByLabel("Só em atraso")).toBeHidden();
  await page.getByRole("button", { name: "Filtros" }).click();
  await page.getByLabel("Só em atraso").check();
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByRole("button", { name: "Filtros 1 ativo" })).toBeVisible();
  await menu.getByRole("button", { name: /Mais/ }).click();
  await page.getByRole("dialog").getByRole("link", { name: /Empresas/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/admin\/empresas/);
  await page.getByRole("link", { name: "Cadastrar empresa" }).click();
  await page.getByRole("link", { name: "Voltar" }).click();
  await expect(page).toHaveURL(/admin\/empresas$/);
  // Campos com menos de 16px fazem o iPhone aproximar a tela.
  expect(await page.getByRole("textbox").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
  await menu.getByRole("button", { name: /Mais/ }).click();
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/login/);
});

test("página de instalar mostra os passos de cada celular", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/instalar/);
  expect((await page.request.get(new URL((await page.locator('meta[property="og:image"]').getAttribute("content"))!).pathname)).headers()["content-type"]).toBe("image/jpeg");
  await page.getByRole("button", { name: "iPhone" }).click();
  await expect(page.getByText("Escolha Adicionar à Tela de Início")).toBeVisible();
  await page.getByRole("button", { name: "Android" }).click();
  await expect(page.getByText("Toque em Instalar app")).toBeVisible();
  await expect(page.getByText("Escolha Adicionar à Tela de Início")).toHaveCount(0);
  await page.getByRole("link", { name: "Usar no navegador" }).click();
  await expect(page).toHaveURL(/login/);
});
