import { expect, test as base, type APIRequestContext } from "@playwright/test";

/** 以示範帳號登入管理端（帳號與密碼見 docs/delivery.md） */
export async function logIn(request: APIRequestContext, account: string) {
  expect((await request.post("/api/admin/login", { data: { account, password: "000" } })).ok()).toBe(true);
}

/**
 * 預設已用管理者 mb01 登入。重建示範資料會清掉登入狀態，
 * 所以在 beforeEach 重建之後、測試開始前才登入；beforeEach 不要使用 page 或 request。
 */
export const test = base.extend({
  context: async ({ context }, use) => {
    await logIn(context.request, "mb01");
    await use(context);
  },
  request: async ({ request }, use) => {
    await logIn(request, "mb01");
    await use(request);
  },
});

export { expect };
