import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { openDatabase } from "./db";
import { seedDemo } from "./seed";
import { createSite, sitePasswordFromEnv } from "./site";

const password = "demo-pass-2026";
let dist: string;
let site: ReturnType<typeof createSite>;

const login = (user: string, pass: string) => ({ headers: { authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}` } });

beforeEach(() => {
  dist = mkdtempSync(join(tmpdir(), "uupon-site-"));
  mkdirSync(join(dist, "assets"));
  writeFileSync(join(dist, "index.html"), "<title>UUPON</title>");
  writeFileSync(join(dist, "assets", "app-1.js"), "console.log(1)");
  const db = openDatabase(":memory:");
  seedDemo(db);
  site = createSite(createApp(db), { dist, password });
});
afterEach(() => rmSync(dist, { recursive: true, force: true }));

describe("線上展示：同一個網址提供畫面與 API", () => {
  it("沒有密碼或密碼錯誤時，畫面、管理端、檔案與 API 都打不開", async () => {
    for (const path of ["/", "/admin", "/assets/app-1.js", "/api/settings"]) {
      const res = await site.request(path);
      expect(res.status, path).toBe(401);
      expect(res.headers.get("www-authenticate"), path).toContain("Basic");
      expect((await site.request(path, login("demo", "wrong"))).status, path).toBe(401);
    }
    expect((await site.request("/api/admin/campaigns", { method: "POST" })).status).toBe(401);
  });

  it("密碼正確時（使用者名稱不限）可以開啟畫面、直接輸入的內頁網址與 API", async () => {
    for (const path of ["/", "/admin", "/tasks/campaign-1"]) {
      const res = await site.request(path, login("anyone", password));
      expect(res.status, path).toBe(200);
      expect(await res.text(), path).toContain("UUPON");
      expect(res.headers.get("cache-control"), path).toBe("no-cache");
    }
    const asset = await site.request("/assets/app-1.js", login("", password));
    expect(asset.status).toBe(200);
    expect(asset.headers.get("content-type")).toContain("javascript");
    const settings = await site.request("/api/settings", login("a", password));
    expect(await settings.json()).toHaveProperty("displayTime");
  });

  it("不存在的檔案與 API 回 404，不會回傳首頁", async () => {
    for (const path of ["/assets/missing.js", "/api/missing"]) {
      const res = await site.request(path, login("a", password));
      expect(res.status, path).toBe(404);
      expect(await res.text(), path).not.toContain("<title>");
    }
  });

  it("主機的健康檢查不需要密碼，並且要求搜尋引擎不要收錄", async () => {
    const res = await site.request("/healthz");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
  });

  it("沒有設定密碼時，從其他網站點連結也能直接開啟", async () => {
    const db = openDatabase(":memory:");
    seedDemo(db);
    const open = createSite(createApp(db), { dist, password: sitePasswordFromEnv({}) });
    const fromOtherSite = { headers: { referer: "https://example.com/", "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate" } };
    for (const path of ["/", "/admin", "/gifts/some-token", "/assets/app-1.js", "/api/settings"]) {
      expect((await open.request(path, fromOtherSite)).status, path).toBe(200);
    }
  });

  it("密碼是選用的；設定了但太短時不啟動", () => {
    expect(sitePasswordFromEnv({})).toBeNull();
    expect(sitePasswordFromEnv({ UUPON_SITE_PASSWORD: "" })).toBeNull();
    expect(() => sitePasswordFromEnv({ UUPON_SITE_PASSWORD: "short" })).toThrow("至少 12 個字");
    expect(sitePasswordFromEnv({ UUPON_SITE_PASSWORD: password })).toBe(password);
  });
});
