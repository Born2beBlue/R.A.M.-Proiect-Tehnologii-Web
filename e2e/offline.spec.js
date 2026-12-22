import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, expect, chromium, request } from "@playwright/test";

const APP = "http://localhost:4173";
const credentials = { email: "inspector1@example.test", password: "Demo-parola-2026" };

async function apiClient() {
  const anonymous = await request.newContext({ baseURL: "http://localhost:3000" });
  const { token } = await (await anonymous.post("/api/auth/login", { data: credentials })).json();
  return request.newContext({ baseURL: "http://localhost:3000", extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
}
const find = async (api, site) => {
  const { items } = await (await api.get("/api/inspections?pageSize=50")).json();
  return items.filter((item) => item.site === site);
};

test("offline, restart, sincronizare, conflict și răspuns pierdut", async () => {
  // Cale scurtă, fără diacritice: altfel Chromium poate să nu deschidă IndexedDB.
  const profile = await mkdtemp(join(tmpdir(), "e2e-"));
  const api = await apiClient();
  let context = await chromium.launchPersistentContext(profile);
  let page = context.pages()[0] ?? (await context.newPage());
  const status = () => page.getByText("Sincronizare: Sincronizat");
  const openList = () => page.getByRole("link", { name: "Toate inspecțiile" }).click();
  const open = (site) => page.getByRole("link", { name: site, exact: true }).click();

  await page.goto(APP);
  await page.getByLabel("E-mail").fill(credentials.email);
  await page.getByLabel("Parolă").fill(credentials.password);
  await page.getByRole("button", { name: "Conectare" }).click();
  await expect(page.getByText("Ultima sincronizare completă")).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));

  // Offline: completare și inspecție nouă.
  await context.setOffline(true);
  await page.reload();
  await open("Clădirea 1");
  await page.getByLabel("Stingătoarele").selectOption("true");
  await page.getByLabel("Număr de").fill("2");
  await page.getByRole("button", { name: "Trimite" }).click();
  await expect(page.getByText("Sincronizare: În așteptare")).toBeVisible();
  await openList();
  await page.getByLabel("Loc").fill("Subsol");
  await page.getByRole("button", { name: "Creează" }).click();
  await page.getByLabel("Număr de").fill("5");
  await page.getByRole("button", { name: "Salvează" }).click();
  await page.waitForTimeout(1000);
  await page.waitForTimeout(Number(process.env.OFFLINE_MS ?? 0));

  // Restart complet al browserului, tot offline.
  await context.close();
  context = await chromium.launchPersistentContext(profile);
  await context.setOffline(true);
  page = context.pages()[0] ?? (await context.newPage());
  await page.goto(APP);
  await open("Subsol");
  await expect(page.getByLabel("Număr de")).toHaveValue("5");

  await context.setOffline(false);
  await expect(status()).toBeVisible({ timeout: 30_000 });
  expect((await find(api, "Clădirea 1"))[0].status).toBe("SUBMITTED");
  expect(await find(api, "Subsol")).toHaveLength(1);

  // Conflict: serverul se schimbă cât clientul este offline.
  const [target] = await find(api, "Clădirea 3");
  const url = `/api/inspections/${target.id}`;
  await context.setOffline(true);
  await openList();
  await open("Clădirea 3");
  await page.getByLabel("Număr de").fill("7");
  await page.getByRole("button", { name: "Salvează" }).click();
  const detail = await (await api.get(url)).json();
  const itemId = detail.ChecklistTemplate.TemplateItems[1].id;
  const other = await api.put(url, {
    data: { mutationId: crypto.randomUUID(), baseVersion: 1, submit: false, answers: [{ itemId, value: "9" }] },
  });
  expect(other.ok()).toBe(true);
  await context.setOffline(false);
  await expect(page.getByText("Comparați")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Păstrează" }).click();
  await expect(status()).toBeVisible();

  // Serverul salvează, dar răspunsul se pierde.
  let lost = false;
  await context.route("**/api/inspections/*", async (route) => {
    if (route.request().method() !== "PUT" || lost) return route.continue();
    lost = true;
    await route.fetch();
    await route.abort();
  });
  await page.getByLabel("Număr de").fill("8");
  await page.getByRole("button", { name: "Salvează" }).click();
  await expect(status()).toBeVisible({ timeout: 40_000 });
  expect(lost).toBe(true);
  const final = await (await api.get(url)).json();
  expect(final.version).toBe(4);
  expect(final.Answers[0].value).toBe("8");

  await context.close();
  await api.dispose();
  await rm(profile, { recursive: true, force: true });
});
