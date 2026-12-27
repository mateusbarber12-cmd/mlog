import { defineConfig, devices } from "@playwright/test";

/** Exige o Supabase local (npm run db:start) e .env.local preenchido. */
export default defineConfig({
  testDir: "tests",
  workers: 2,
  use: {
    channel: "chromium", // o navegador completo aceita notificações; o reduzido não
    actionTimeout: 10_000, baseURL: "http://localhost:3000", locale: "pt-BR", timezoneId: "America/Bahia" },
  projects: [
    { name: "computador", use: { ...devices["Desktop Chrome"] } },
    { name: "celular", use: { ...devices["Pixel 7"] } },
  ],
  webServer: { command: "npm run start", url: "http://localhost:3000", reuseExistingServer: true },
});
