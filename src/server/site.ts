import { createHash, timingSafeEqual } from "node:crypto";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";

export type SiteOptions = {
  /** `npm run build` 產生的畫面檔案所在資料夾 */
  dist: string;
  /** 全站共用密碼；null 表示不需要密碼 */
  password: string | null;
};

const MIN_PASSWORD_LENGTH = 12;

/** 共用密碼是選用的：沒設定就不需要密碼，任何有網址的人都能開啟，包含管理端（ADR 0014） */
export function sitePasswordFromEnv(env: Record<string, string | undefined>): string | null {
  const password = env.UUPON_SITE_PASSWORD;
  if (!password) return null;
  if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`UUPON_SITE_PASSWORD 至少 ${MIN_PASSWORD_LENGTH} 個字`);
  return password;
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** 線上展示：由同一個網址提供畫面與 API，設定了共用密碼時才需要輸入 */
export function createSite(api: Hono<any, any, any>, { dist, password }: SiteOptions) {
  const site = new Hono();

  site.use(async (c, next) => {
    await next();
    c.res.headers.set("x-robots-tag", "noindex");
  });
  site.get("/healthz", (c) => c.text("ok"));
  if (password !== null) {
    const expected = digest(password);
    site.use(basicAuth({
      realm: "UUPON demo",
      verifyUser: (_user, given) => timingSafeEqual(digest(given), expected),
    }));
  }

  site.all("/api/*", (c) => api.fetch(c.req.raw, c.env));
  site.get("/assets/*", serveStatic({
    root: dist,
    onFound: (_path, c) => c.header("cache-control", "private, max-age=31536000, immutable"),
  }));
  site.get("/assets/*", (c) => c.notFound());
  site.get("*", serveStatic({ root: dist, onFound: (_path, c) => c.header("cache-control", "no-cache") }));
  // 內頁網址（例如 /admin）由瀏覽器端的路由處理
  site.get("*", serveStatic({ root: dist, path: "index.html", onFound: (_path, c) => c.header("cache-control", "no-cache") }));
  return site;
}
