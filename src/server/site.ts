import { createHash, timingSafeEqual } from "node:crypto";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";

export type SiteOptions = {
  /** `npm run build` 產生的畫面檔案所在資料夾 */
  dist: string;
  /** 全站共用密碼 */
  password: string;
};

const MIN_PASSWORD_LENGTH = 12;

/** 首版沒有登入，所以線上展示一定要有密碼：沒設定就不啟動，避免管理端意外公開（ADR 0014） */
export function sitePasswordFromEnv(env: Record<string, string | undefined>): string {
  const password = env.UUPON_SITE_PASSWORD;
  if (!password) throw new Error("線上展示要先設定環境變數 UUPON_SITE_PASSWORD（全站共用密碼）");
  if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`UUPON_SITE_PASSWORD 至少 ${MIN_PASSWORD_LENGTH} 個字`);
  return password;
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** 線上展示：由同一個網址提供畫面與 API，並以共用密碼保護 */
export function createSite(api: Hono<any, any, any>, { dist, password }: SiteOptions) {
  const site = new Hono();
  const expected = digest(password);

  site.use(async (c, next) => {
    await next();
    c.res.headers.set("x-robots-tag", "noindex");
  });
  site.get("/healthz", (c) => c.text("ok"));
  site.use(basicAuth({
    realm: "UUPON demo",
    verifyUser: (_user, given) => timingSafeEqual(digest(given), expected),
  }));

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
