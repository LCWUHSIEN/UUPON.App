import { expect, it } from "vitest";
import { selectCampaignImage } from "./images";

it("活動圖片優先於品牌活動圖，兩者都沒有時用示意圖", () => {
  expect(selectCampaignImage("活動", "品牌", "示意")).toBe("活動");
  expect(selectCampaignImage(null, "品牌", "示意")).toBe("品牌");
  expect(selectCampaignImage(null, null, "示意")).toBe("示意");
});
