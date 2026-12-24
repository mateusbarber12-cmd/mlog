import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("Os testes só rodam no Supabase local.");
const db = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const password = "senha-teste-123";

async function user(role?: string) {
  const email = `${role ?? "sem-perfil"}-${crypto.randomUUID()}@teste.local`;
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Pessoa de teste" } });
  if (error) throw error;
  if (role) expect((await db.from("staff_roles").insert({ user_id: data.user.id, role })).error).toBeNull();
  return email;
}
async function login(page: Page, email: string, pass = password) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(pass);
  await page.getByRole("button", { name: "Entrar" }).click();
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
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
async function switchTo(page: Page, email: string) { await page.context().clearCookies(); await login(page, email); await expect(page).toHaveURL(/\/(admin|conta)$/); }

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

test("contato do site chega ao painel e muda de situação", async ({ page }) => {
  const company = `Transporte Teste ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto("/contato?perfil=empresa");
  await page.getByRole("button", { name: "Enviar contato" }).click();
  await expect(page.getByText("Informe seu nome.")).toBeVisible();
  await page.getByLabel("Nome", { exact: true }).fill("Pessoa de teste");
  await page.getByLabel("Empresa", { exact: true }).fill(company);
  await page.getByLabel("Telefone com DDD").fill("(71) 99999-0000");
  await page.getByLabel("E-mail").fill(`${crypto.randomUUID()}@teste.local`);
  await page.getByRole("button", { name: "Enviar contato" }).click();
  await expect(page.getByText("Recebemos seu contato")).toBeVisible();
  await login(page, await user("operations"));
  await page.getByRole("link", { name: /Contatos/ }).click();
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
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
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
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByText("o link chegará")).toBeVisible();
  const link = await mailLink(request, email);
  await page.goto(link);
  await page.getByLabel("Nova senha").fill("nova-senha-456");
  await page.getByLabel("Repita a senha").fill("nova-senha-456");
  await page.getByRole("button", { name: "Salvar senha" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.goto(link);
  await expect(page.getByText("Este link expirou")).toBeVisible();
});

test("administrador configura regras e simula o valor", async ({ page }) => {
  await login(page, await user("admin"));
  await page.getByRole("link", { name: "Regras" }).click();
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
  await page.getByRole("button", { name: "Cadastrar veículo" }).click();
  await expect(page.getByRole("heading", { name: plate })).toBeVisible();
  await noOverflow(page);

  const ops = await user("operations");
  const open = async (who: string) => {
    await switchTo(page, who);
    await page.getByRole("link", { name: /Empresas/ }).click();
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
  await expect(page.getByLabel(/Limite pós-pago/)).toHaveCount(0);

  await switchTo(page, email);
  await expect(page.getByText("Motivo: Endereço incompleto")).toBeVisible();
  await page.getByRole("button", { name: "Salvar e reenviar" }).click();
  await expect(page.getByText("A MLOG está analisando")).toBeVisible();

  await open(ops);
  await page.getByRole("button", { name: "Aprovar cadastro" }).click();
  await expect(page.getByText("Aprovado", { exact: true })).toBeVisible();
  await open(await user("finance"));
  await page.getByLabel(/Limite pós-pago/).fill("1.500,00");
  await page.getByRole("button", { name: "Salvar limite" }).click();
  await expect(page.getByText("R$ 1.500,00")).toBeVisible();
  await switchTo(page, email);
  await expect(page.getByText("Seu cadastro está aprovado.")).toBeVisible();
  await expect(page.getByLabel("Razão social")).toHaveCount(0);
});

test("motorista se cadastra, envia documentos e é aprovado", async ({ page, request }) => {
  test.setTimeout(60_000);
  const email = await register(page, request, "profissional");
  const name = `Motorista Teste ${crypto.randomUUID().slice(0, 8)}`, cpf = newCpf();
  for (const [k, v] of Object.entries({ "Nome completo": name, CPF: cpf, "CNPJ ou MEI": newCnpj(), "Telefone com DDD": "71999990000", "E-mail de contato": "m@teste.local", "Cidade onde mora": "Salvador", "Número da CNH": "12345678900", "Validade da CNH": "2099-12-31" })) await page.getByLabel(k, { exact: true }).fill(v);
  await page.getByLabel("Categoria").selectOption("E");
  await page.getByRole("button", { name: "Salvar e continuar" }).click();
  await expect(page.getByText("CNH: falta enviar")).toBeVisible();
  const file = { name: "teste.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 teste") };
  for (const [type, expires] of [["CNH", true], ["Comprovante de residência", false], ["Comprovante do CNPJ ou MEI", false]] as const) {
    const item = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: type, exact: true }) });
    await item.getByLabel(/PDF, JPG/).setInputFiles(file);
    if (expires) await item.getByLabel("Validade").fill("2099-12-31");
    await item.getByRole("button", { name: "Enviar", exact: true }).click();
    await expect(item.getByText("Em análise")).toBeVisible();
  }
  await page.getByLabel("Salvador/BA").check();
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
  for (let left = 3; left > 0; left--) {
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
  await expect(page.getByText("Seu cadastro está aprovado.")).toBeVisible();
});
