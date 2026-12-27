import type { z } from "zod";
import {
  cheaperCombos,
  ASSISTANT_NEARBY_ITEMS,
  ASSISTANT_MAX_CALLS,
  ASSISTANT_TIMEOUT_MS,
  collectNumbers,
  falseOpenClaims,
  numbersIn,
  asksFor, quantityMismatches, traitOrderProblem, useMeasureWord,
  quoteCombo,
  sharedStores,
  spokenName,
  unsupportedNumbers,
  type AssistantCombo,
  type AssistantReply,
  type ComboLine,
} from "../shared/assistant";
import { isOpenAt, weekdayLabels, weeklyHoursText, type WeeklyHours } from "../shared/hours";
import type { RedemptionItem } from "../shared/redemption";
import { NEARBY_RADIUS_KM, type NearbyOffer } from "../shared/nearby";
import { assistantStepSchema, type assistantQuestionSchema } from "../shared/schemas";
import type { SearchResult } from "../shared/search";
import { AiError, failAi, invalidOutput } from "./ai/failure";
import type { AssistantStepInput, AssistantToolCall, RedemptionAssistantProvider } from "./ai/redemption-assistant";
import type { Db } from "./db";
import { pointBalance } from "./points";
import { memberInterests } from "./recommendations";
import { memberTickets, redemptionItems } from "./redemptions";
import { memberSearch, resolveLocation, type Location } from "./search";
import { getDisplayTime } from "./settings";

type Question = z.infer<typeof assistantQuestionSchema>;

const weekdayOf = (time: string) => new Date(`${time.slice(0, 10)}T00:00:00Z`).getUTCDay();
/** 給 AI 的距離只到 0.1 公里，與畫面一致，也避免透露精確位置 */
const roundKm = (km: number) => Math.round(km * 10) / 10;
/** 比對名稱時忽略空格，「好食堂內湖店」也找得到「好食堂 內湖店」 */
const compact = (text: string) => text.replace(/\s+/g, "").toLowerCase();
/** 不限距離的查詢 */
const ANYWHERE_KM = 20_000;
const comboKey = (lines: ComboLine[]) => lines.map((l) => `${l.itemId}×${l.quantity}`).sort().join("+");

/** 一次提問使用的工具。全部只能查詢，不會異動點數、票券或任何資料。 */
function assistantTools(db: Db, memberId: string, location: Location, previous: ComboLine[][]) {
  const items = new Map(redemptionItems(db).map((item) => [item.id, item]));
  const balance = pointBalance(db, memberId);
  const now = getDisplayTime(db);
  const categories = memberInterests(db, memberId).categories.map((c) => c.name);
  /** 查到過的「品項＋門市」，距離以查詢時的出發地為準 */
  const seen = new Map<string, NearbyOffer>();
  const combos = new Map<string, AssistantCombo>();
  /** 點數不夠的單一品項，最多能換幾份 */
  const limits: { itemId: string; title: string; max: number }[] = [];
  /** AI 自己提出、點數足夠的組合；不含系統附上的替代組合 */
  const proposed = new Set<string>();
  /** 會員要的組合差幾點：AI 列在第一個、算出不夠的，以及上一輪推薦過、在新條件下不夠的 */
  const shortages: { title: string; total: number; short: number; lines: ComboLine[]; previous: boolean }[] = [];

  const remember = (r: SearchResult) => {
    const item = items.get(r.itemId);
    if (!item) return;
    // 卡片寫的是現在是否營業；問其他時間時，那個時間的營業狀態由文字說明
    const store = { ...r.store, openNow: storeOpenAt(r.store.id, now) };
    seen.set(`${r.itemId}@${r.store.id}`, { item, store, pointsShort: Math.max(0, item.pointCost - balance), ticketId: null });
  };
  const storeRows = db.prepare(
    "SELECT s.id, s.name, s.address, s.hours, s.brand_id AS brandId, b.name AS brandName FROM stores s JOIN brands b ON b.id = s.brand_id ORDER BY s.id",
  ).all() as { id: string; name: string; address: string; hours: string; brandId: string; brandName: string }[];
  const hoursOf = new Map(storeRows.map((s) => [s.id, JSON.parse(s.hours) as WeeklyHours]));
  const storeOpenAt = (id: string, at: string) => isOpenAt(hoursOf.get(id) ?? [], at);
  const hoursOn = (id: string, at: string) => {
    const day = hoursOf.get(id)?.[weekdayOf(at)];
    return day ? `${day.open}–${day.close}` : "公休";
  };

  const run = (call: AssistantToolCall): unknown => {
    const at = call.at ?? now;
    switch (call.tool) {
      case "member": {
        const { categories: all, selected } = memberInterests(db, memberId);
        return {
          pointBalance: balance,
          tickets: memberTickets(db, memberId).filter((t) => t.status === "unused")
            .map((t) => ({ title: t.title, expiresOn: t.expiresOn, stores: t.stores.map((s) => s.name) })),
          interests: all.filter((c) => selected.includes(c.id)).map((c) => c.name),
        };
      }
      case "find-items": {
        if (call.category && !categories.includes(call.category)) return { error: `category 只能是：${categories.join("、")}` };
        const from = call.area === "current" ? location : call.area;
        const radius = Math.min(call.maxKm ?? NEARBY_RADIUS_KM, NEARBY_RADIUS_KM);
        // 多個關鍵字符合其中一個就列出
        const matches = (item: RedemptionItem, store: SearchResult["store"]) => call.keywords.length === 0
          || call.keywords.some((w) => compact(`${item.title}${item.description}${item.brand.name}${store.name}${store.address}`).includes(compact(w)));
        const inRange = memberSearch(db, memberId, { q: "", location: from, radius: NEARBY_RADIUS_KM }, call.category, at).results
          .filter((r) => items.has(r.itemId) && matches(items.get(r.itemId)!, r.store))
          .sort((a, b) => a.store.distanceKm - b.store.distanceKm);
        const results = inRange.filter((r) => r.store.distanceKm <= radius);
        const farther = inRange.length - results.length;
        results.forEach(remember);
        const list = [...new Set(results.map((r) => r.itemId))].flatMap((id) => {
          const item = items.get(id);
          if (!item || (call.maxPoints !== null && item.pointCost > call.maxPoints)) return [];
          return [{
            itemId: id, title: item.title, description: item.description, brand: item.brand.name, pointCost: item.pointCost,
            pointsShort: Math.max(0, item.pointCost - balance), ticketExpiresOn: item.expiresOn,
            stores: results.filter((r) => r.itemId === id).map(({ store }) => ({
              storeId: store.id, name: store.name, distanceKm: roundKm(store.distanceKm), openAtThatTime: store.openNow, hoursThatDay: hoursOn(store.id, at),
            })),
          }];
        });
        return { from: resolveLocation(from).name, radiusKm: radius, at, weekday: weekdayLabels[weekdayOf(at)], items: list, 
          ...(farther > 0 && { fartherNote: `maxKm 之外、${NEARBY_RADIUS_KM} 公里內還有符合的品項，最近的在 ${roundKm(inRange[results.length].store.distanceKm)} 公里` }),
          ...(list.length === 0 && { note: "沒有符合的品項。可以放寬條件再查，或直接告訴會員沒有。" }) };
      }
      case "calculate": {
        if (call.combos.length === 0) return { error: "combos 至少要有一個組合" };
        const open = (list: { id: string; name: string }[]) =>
          list.map((x) => ({ storeId: x.id, name: x.name, openAtThatTime: storeOpenAt(x.id, at), hoursThatDay: hoursOn(x.id, at) }));
        /** 計算一個組合；點數足夠就登記代號，AI 才能推薦 */
        const quote = (lines: ComboLine[]) => {
          const chosen = lines.map((l) => items.get(l.itemId)!);
          const result = quoteCombo(lines.map((l, i) => ({ ...l, pointCost: chosen[i].pointCost })), balance, call.reservePoints);
          const stores = sharedStores(chosen);
          const title = result.lines.map((l) => `${items.get(l.itemId)!.title}×${l.quantity}`).join("＋");
          let comboId: string | null = null;
          if (result.balanceAfter !== null) {
            const key = comboKey(lines);
            comboId = [...combos].find(([, c]) => comboKey(c.lines) === key)?.[0] ?? `combo-${combos.size + 1}`;
            combos.set(comboId, {
              id: comboId, total: result.total, balance, balanceAfter: result.balanceAfter, sameStores: stores.map((s) => s.name),
              lines: result.lines.map(({ itemId, quantity, subtotal }) => ({ itemId, quantity, subtotal, title: items.get(itemId)!.title })),
            });
          }
          return { comboId, title, chosen, stores, result };
        };
        /** 點數不夠時直接附上換得起的組合，AI 不必再算一次；適不適合會員的需求由 AI 判斷 */
        const alternatives = (lines: ComboLine[], available: number) => {
          const here = new Set(lines.flatMap((l) => items.get(l.itemId)!.stores.map((x) => x.id)));
          const reachable = [...items.values()].filter((i) => i.stores.some((x) => here.has(x.id) || seen.has(`${i.id}@${x.id}`)));
          return cheaperCombos(lines, [...new Map([...lines.map((l) => items.get(l.itemId)!), ...reachable].map((i) => [i.id, i])).values()], available)
            .map((alternative) => {
              const { comboId, title, chosen, stores, result } = quote(alternative);
              return {
                comboId, title, total: result.total, balanceAfter: result.balanceAfter, sameStores: open(stores),
                items: chosen.map((i) => ({ title: i.title, description: i.description, ...(stores.length === 0 && { stores: open(i.stores) }) })),
              };
            });
        };
        /** 同一種品項要太多份時，直接附上最多能換的份數 */
        const mostOf = (lines: ComboLine[], max: number) => {
          if (lines.length !== 1 || max < 1) return null;
          const { comboId, title, result } = quote([{ ...lines[0], quantity: max }]);
          return { comboId, title, maxQuantity: max, total: result.total, balanceAfter: result.balanceAfter, note: `這個品項最多只能換 ${max} 份。會員的重點是這個品項時，用它的 comboId 推薦。` };
        };
        const shortNote = (short: number) =>
          `超過可用點數，不能推薦這個組合。這是會員要的組合時，message 要寫出差 ${short} 點，再從 alternatives 挑符合需求的推薦；都不適合時，自己找其他換法或說明沒有。`;

        const asked = new Set(call.combos.map((c) => comboKey(c.lines)));
        const quoted = call.combos.map(({ lines }, i) => {
          const unknown = lines.filter((l) => !items.has(l.itemId)).map((l) => l.itemId);
          if (unknown.length) return { comboId: null, error: `沒有這些品項：${unknown.join("、")}` };
          const { comboId, title, chosen, stores, result } = quote(lines);
          if (comboId) proposed.add(comboId);
          else {
            const shownBefore = previous.some((p) => comboKey(p) === comboKey(lines));
            if (shownBefore || (i === 0 && shortages.length === 0)) shortages.push({ title, total: result.total, short: result.short, lines, previous: shownBefore });
            if (chosen.length === 1) limits.push({ itemId: chosen[0].id, title: chosen[0].title, max: result.lines[0].maxQuantity });
          }
          return {
            comboId, pointBalance: balance, total: result.total, available: result.available, short: result.short, balanceAfter: result.balanceAfter,
            sameStores: open(stores),
            lines: result.lines.map((l, n) => ({ ...l, title: chosen[n].title, ...(stores.length === 0 && { stores: open(chosen[n].stores) }) })),
            ...(stores.length === 0 && { storeNote: "沒有一家店能一次領齊，推薦時要說明要去不同門市。" }),
            ...(comboId === null && { note: shortNote(result.short), alternatives: alternatives(lines, result.available),
              ...(lines.length === 1 && { most: mostOf(lines, result.lines[0].maxQuantity) }) }),
          };
        });
        // 條件改變時（例如多留一些點數），上一輪推薦過的組合可能不夠了，一併告訴 AI
        const previousCombos = previous.filter((lines) => !asked.has(comboKey(lines))).flatMap((lines) => {
          const { title, stores, result } = quote(lines);
          if (result.short === 0) return [];
          shortages.push({ title, total: result.total, short: result.short, lines, previous: true });
          return [{
            title, total: result.total, available: result.available, short: result.short, sameStores: open(stores),
            note: `上一輪推薦的組合在這次的條件下點數不夠。會員是在修改條件時，message 要寫出它差 ${result.short} 點。`,
          }];
        });
        return { at, weekday: weekdayLabels[weekdayOf(at)], combos: quoted, ...(previousCombos.length > 0 && { previousCombos }) };
      }
      case "stores": {
        const words = call.keywords;
        const found = storeRows.filter((s) => words.length === 0 || words.some((w) => compact(`${s.name}${s.address}${s.brandName}`).includes(compact(w))));
        // 名稱對不上時列出全部，讓 AI 對照，不要直接說沒有
        return { at, weekday: weekdayLabels[weekdayOf(at)], ...(found.length === 0 && { note: "沒有符合關鍵字的門市，以下是全部門市" }), stores: (found.length ? found : storeRows).map((s) => ({
          storeId: s.id, name: s.name, address: s.address, openAtThatTime: storeOpenAt(s.id, at),
          weeklyHours: hoursOf.get(s.id)!.map((h, i) => `週${weekdayLabels[i]} ${h ? `${h.open}–${h.close}` : "公休"}`),
          redeemableItems: [...items.values()].filter((i) => i.stores.some((x) => x.id === s.id))
            .map((i) => ({ itemId: i.id, title: i.title, description: i.description, pointCost: i.pointCost })),
        })) };
      }
    }
  };

  /** 提問時一併附給 AI 的附近品項與門市 */
  const nearby = (): AssistantStepInput["nearby"] => {
    const results = memberSearch(db, memberId, { q: "", location, radius: NEARBY_RADIUS_KM }).results
      .filter((r) => items.has(r.itemId)).sort((a, b) => a.store.distanceKm - b.store.distanceKm);
    results.forEach(remember);
    const ids = [...new Set(results.map((r) => r.itemId))];
    const shown = results.filter((r) => ids.slice(0, ASSISTANT_NEARBY_ITEMS).includes(r.itemId));
    const stores = new Map(shown.map((r) => [r.store.id, r.store]));
    return {
      radiusKm: NEARBY_RADIUS_KM, hasMore: ids.length > ASSISTANT_NEARBY_ITEMS,
      items: ids.slice(0, ASSISTANT_NEARBY_ITEMS).map((id) => {
        const item = items.get(id)!;
        return {
          itemId: id, title: item.title, description: item.description, pointCost: item.pointCost, ticketExpiresOn: item.expiresOn,
          storeIds: shown.filter((r) => r.itemId === id).map((r) => r.store.id),
        };
      }),
      stores: [...stores.values()].map((s) => ({
        storeId: s.id, name: s.name, address: s.address, distanceKm: roundKm(s.distanceKm), openNow: s.openNow, hours: weeklyHoursText(hoursOf.get(s.id) ?? []),
      })),
    };
  };
  /** 卡片：先用查到過的，沒查過就從會員目前的位置算。平台沒有這個品項與門市時是 undefined */
  const offerAt = (itemId: string, storeId: string): NearbyOffer | undefined => {
    const key = `${itemId}@${storeId}`;
    if (!seen.has(key)) {
      memberSearch(db, memberId, { q: "", location, radius: ANYWHERE_KM }).results
        .filter((r) => r.itemId === itemId && r.store.id === storeId).forEach(remember);
    }
    return seen.get(key);
  };
  /** 組合裡的品項也要有卡片可以兌換；優先用能一次領齊的門市，其次最近的 */
  const offerFor = (itemId: string, preferred: string[]): NearbyOffer | undefined => {
    const options = (items.get(itemId)?.stores ?? []).flatMap((s) => offerAt(itemId, s.id) ?? []);
    return options.find((o) => preferred.includes(o.store.name)) ?? options.sort((a, b) => a.store.distanceKm - b.store.distanceKm)[0];
  };
  /** 有兩種以上品項的門市，供「同一家店領齊」對照 */
  const oneStop = () => storeRows.flatMap((s) => {
    const here = [...items.values()].filter((i) => i.stores.some((x) => x.id === s.id));
    return here.length > 1 ? [`${s.name}（${here.map((i) => `${i.title} ${i.pointCost} 點`).join("、")}）`] : [];
  }).join("；");
  return { run, oneStop, nearby, items, balance, now, categories, combos, offerAt, offerFor, limits, proposed, shortages, storeOpenAt, hoursOn };
}

/** 把和平台資料矛盾的句子拿掉；有附上組合時，用平台算好的組合代替 */
function rewriteSentences(message: string, wrong: (sentence: string) => boolean, combos: AssistantCombo[]): string {
  const kept = message.split(/(?<=[。！？；\n])/).filter((sentence) => !wrong(sentence)).join("").trim();
  const facts = combos.map((c) => `${c.lines.map((l) => `${l.title}×${l.quantity}`).join("＋")}，共 ${c.total} 點，兌換後剩 ${c.balanceAfter} 點。`);
  return kept + (facts.length ? `可以換：${facts.join("或")}` : "") || "請參考下方的品項卡片。";
}

/** 一次提問：AI 逐步決定查什麼，平台執行唯讀工具並檢查回答。失敗時丟出 503，畫面退回關鍵字搜尋。 */
export async function askAssistant(
  db: Db, memberId: string, provider: RedemptionAssistantProvider, { question, history, location }: Question,
  timeoutMs = ASSISTANT_TIMEOUT_MS,
): Promise<AssistantReply> {
  const tools = assistantTools(db, memberId, location, history.at(-1)?.combos ?? []);
  const input: AssistantStepInput = {
    question,
    history: history.map((turn) => ({
      question: turn.question, reply: turn.reply,
      shownItems: turn.itemIds.flatMap((itemId) => {
        const item = tools.items.get(itemId);
        return item ? [{ itemId, title: item.title }] : [];
      }),
      shownCombos: turn.combos,
    })),
    now: { time: tools.now, weekday: `星期${weekdayLabels[weekdayOf(tools.now)]}` },
    currentLocation: resolveLocation(location).name,
    pointBalance: tools.balance,
    nearby: tools.nearby(),
    categories: tools.categories,
    understood: null, toolLog: [], callsLeft: ASSISTANT_MAX_CALLS, problem: null,
  };
  const asked = [question, ...history.map((t) => t.question)].flatMap(numbersIn);

  let reminded = false;
  /** 文字和平台資料矛盾而退回的次數；退回後仍然矛盾，就由平台改寫那一句 */
  let contradicted = false;
  /** 已符合規則、只是被提醒補充的回答；之後的步驟沒有更好的結果時就用它 */
  let acceptable: AssistantReply | null = null;
  /** 這一步的輸出哪裡不能接受；沒有問題就回傳回答，用了工具則回傳 null */
  const accept = (output: unknown): AssistantReply | { error: AiError } | null => {
    const parsed = assistantStepSchema.safeParse(output);
    if (!parsed.success) return { error: invalidOutput(parsed.error) };
    const step = parsed.data;
    input.understood = step.request ?? input.understood;
    const refuse = (detail: string) => ({ error: new AiError("invalid-output", detail) });
    if (step.action === "tools") {
      if (step.toolCalls.length === 0) return refuse("toolCalls：選擇使用工具，但沒有指定工具");
      if (input.callsLeft === 1) return refuse("action：已經到步數上限，只能回答或反問");
      input.toolLog = [...input.toolLog, ...step.toolCalls.map((original) => {
        // 拆解出的時間與保留點數每次查詢都適用，AI 漏填時補上
        const call = { ...original, at: original.at ?? input.understood?.at ?? null, reservePoints: original.reservePoints || (input.understood?.reservePoints ?? 0) };
        return { call, result: tools.run(call) };
      })];
      return null;
    }
    if (!step.message) return refuse("message：沒有內容");
    const known = collectNumbers([input.pointBalance, input.nearby, ...input.toolLog.map((entry) => entry.result)]);
    asked.forEach((n) => { known.points.add(n); known.km.add(n); });
    const invented = unsupportedNumbers(step.message, known);
    // 只記件數，不記內容，避免把會員的提問寫進系統問題
    if (invented.length) {
      input.problem = `message 裡的 ${invented.join("、")} 不在工具結果中。請用工具查詢或計算，不要自己算。`;
      return refuse(`message：有 ${invented.length} 個點數或距離不是平台查到的`);
    }
    if (step.cards.some((c) => !tools.offerAt(c.itemId, c.storeId))) return refuse("cards：這個門市沒有這個品項，請依工具結果填 itemId 與 storeId");
    if (step.comboIds.some((id) => !tools.combos.has(id))) return refuse("comboIds：引用了不存在或點數不夠的組合");

    const answer = step.action === "answer";
    const combos = answer ? [...new Set(step.comboIds)].map((id) => tools.combos.get(id)!) : [];
    const offers = new Map(answer ? step.cards.map((c) => [c.itemId, tools.offerAt(c.itemId, c.storeId)!]) : []);
    for (const combo of combos) {
      for (const { itemId } of combo.lines) {
        const offer = offers.get(itemId) ?? tools.offerFor(itemId, combo.sameStores);
        if (offer) offers.set(itemId, offer);
      }
    }
    // 份數、總點數與營業狀態都有平台資料可以對照：矛盾時先退回一次，還是矛盾就用平台的資料改寫
    const visit = input.understood?.at ?? tools.now;
    // 卡片的門市那時沒有營業，而文字建議了同一品項另一家有營業的門市時，卡片跟著文字
    for (const [itemId, { item, store }] of offers) {
      if (tools.storeOpenAt(store.id, visit)) continue;
      const better = item.stores.find((x) => step.message.includes(x.name.replace(item.brand.name, "").trim()) && tools.storeOpenAt(x.id, visit));
      if (better) offers.set(itemId, tools.offerAt(itemId, better.id)!);
    }
    const recommended = [...offers.values()].map(({ store }) => ({ name: store.name, id: store.id, openNow: tools.storeOpenAt(store.id, tools.now), openThen: tools.storeOpenAt(store.id, visit) }));
    const shown = combos.length ? combos.map((c) => c.lines) : [...tools.combos.values()].map((c) => c.lines);
    const wrongQuantities = (text: string) =>
      quantityMismatches(text, [...tools.items.values()], [...shown, ...tools.shortages.map((x) => x.lines), ...(history.at(-1)?.combos ?? [])]);
    const mismatches = answer ? wrongQuantities(step.message) : [];
    const falseOpen = answer ? falseOpenClaims(step.message, recommended) : [];
    if ((mismatches.length || falseOpen.length) && !contradicted && input.callsLeft > 1) {
      contradicted = true;
      input.problem = [
        ...(mismatches.length ? [`message 寫的份數或點數和平台的計算不同：${mismatches.join("；")}。只寫 comboIds 裡那個組合的品項、份數與總點數，推薦的品項不必更換。`] : []),
        ...(falseOpen.length ? [`message 說門市現在可以前往或營業中，但 ${recommended.filter((x) => !x.openNow).map((x) => x.name).join("、")} 現在沒有營業。改寫這一句，推薦的品項與順序不必更換。`] : []),
      ].join("");
      return refuse("message：份數、點數或營業狀態和平台資料不同");
    }
    const corrected = mismatches.length || falseOpen.length
      ? rewriteSentences(step.message, (text) => wrongQuantities(text).length > 0 || falseOpenClaims(text, recommended).length > 0, combos)
      : step.message;
    // 推薦的門市那時沒有營業、文字又沒寫營業時間時，由平台補上。品項很多時（例如列出全部可換的）只在全部都沒營業時補
    const closed = recommended.filter((x) => !x.openThen);
    const when = visit === tools.now ? "目前" : `在 ${Number(visit.slice(5, 7))}/${Number(visit.slice(8, 10))} ${visit.slice(11)} `;
    const unmentioned = closed.length && (recommended.length <= 3 || closed.length === recommended.length)
      ? [...new Map(closed.map((x) => [x.id, x])).values()].filter((x) => {
          const hours = tools.hoursOn(x.id, visit);
          return hours === "公休" ? !/公休|沒有營業|未營業|不營業|休息|沒開/.test(corrected) : !corrected.includes(hours.slice(0, 5));
        }) : [];
    // 會員要的組合差幾點、最多能換幾份，AI 沒寫時由平台補上；AI 自己試算的組合不補
    const asks = (itemId: string) => asksFor(question, tools.items.get(itemId)!);
    // 營業時間不是點數或份數，「20:00」不能當成已經說了差 20 點
    const numbers = numbersIn(corrected.replace(/\d{1,2}[:：]\d{2}/g, ""));
    // 問「最多幾杯」時，答案是上限；AI 為了找上限多試一份差幾點，不必告訴會員
    const asksForMost = /最多.*幾/.test(question);
    const facts = answer ? [
      ...[...tools.shortages].sort((a, b) => Number(b.previous) - Number(a.previous)).filter(({ previous, lines }) => previous || (!asksForMost && lines.some((l) => asks(l.itemId)))).slice(0, 1)
        .filter(({ short }) => !numbers.includes(short)).map(({ title, total, short, previous }) => `${previous ? `上一輪的組合（${title}）` : title}需要 ${total} 點，還差 ${short} 點。`),
      ...tools.limits.filter(({ itemId }) => asks(itemId)).slice(0, 1)
        .filter(({ max }) => max > 0 && !(numbers.includes(max) && /最多|頂多|上限/.test(corrected))).map(({ title, max }) => `${title}最多能換 ${max} 份。`),
    ] : [];
    const full = corrected + facts.join("") + unmentioned.map((x) => {
      const hours = tools.hoursOn(x.id, visit);
      return `${x.name}${when}沒有營業（${hours === "公休" ? "當天公休" : `營業時間 ${hours}`}）。`;
    }).join("");
    // 只推薦一家門市，文字只寫「該店」卻沒說是哪一家時，換成店名
    const [only, ...others] = new Set([...offers.values()].map(({ store }) => store.name));
    const shortName = only?.slice(only.lastIndexOf(" ") + 1);
    const located = only && others.length === 0 && !full.includes(shortName!) ? full.replace(/該店|該門市|這家店/, only) : full;
    const message = offers.size === 1 ? useMeasureWord(located, question) : located;
    const reply: AssistantReply = {
      kind: step.action, message, balance: tools.balance, offers: [...offers.values()], combos,
      // 附近品項一開始就附給 AI，所以回答一定參考過
      used: [...new Set([...input.toolLog.map((entry) => entry.call.tool), ...(answer ? ["find-items" as const] : [])])],
    };
    // 規則都符合，但可能漏了對會員有用的資訊：提醒一次，要不要改由 AI 決定
    // 名稱去掉品牌與「兌換券」再比對，「雲豆咖啡的季節單品豆」也算提到
    const mentioned = [...tools.items.values()].filter((i) => step.message.includes(spokenName(i)));
    const wanted = input.understood;
    // 會員明說的特性（例如「熱的」）。同一個需求常被拆成好幾項或換個說法，所以每一項都檢查；原話沒提到的特性、會員自己點名排第一的品項不管
    const cardItems = [...offers.values()].map(({ item }) => item);
    const [traitOrder] = wanted && cardItems.length && !asks(cardItems[0].id)
      ? [...wanted.wants, ...wanted.others].flatMap((want) => { const found = traitOrderProblem(want, cardItems); return found && question.includes(found.trait) ? [{ ...found, want: `${found.trait}的` }] : []; })
      : [];
    const reminders = answer && !reminded && input.callsLeft > 1 ? [
      ...(traitOrder ? [`會員要「${traitOrder.want}」：${traitOrder.better}的說明寫明「${traitOrder.trait}」，排在第一的${traitOrder.first}沒有。較近或營業中不能取代會員明說的條件；請把最符合的排第一並先介紹，確定原本的更適合才維持。`] : []),
      ...(tools.proposed.size > 0 && step.comboIds.length === 0 ? ["算出了點數足夠的組合，但 comboIds 是空的。如果 message 推薦了組合，請填上；沒有推薦就維持空的。"] : []),
      ...(wanted?.sameStore && combos.length === 0 ? [`會員要在同一家店領齊，但沒有推薦組合。能一次領兩種以上品項的門市：${tools.oneStop()}。依會員的原話重新判斷有沒有合適的搭配，用 calculate 確認；確定沒有才維持原樣。`] : []),
      ...((wanted?.wants.length ?? 0) > 1 && combos.length === 0 && tools.proposed.size === 0 && tools.shortages.length === 0
        ? [`會員一次想要 ${wanted!.wants.length} 樣東西（${wanted!.wants.join("、")}），但沒有推薦組合。先用 calculate 比較幾種搭配，同一品牌的不同品項也可以；確定沒有合適的才維持原樣。`] : []),
      ...(wanted?.reservePoints && combos.some((c) => c.balanceAfter < wanted.reservePoints!) ? [`會員要保留 ${wanted.reservePoints} 點，但推薦的組合兌換後不到這個點數。`] : []),
      ...(wanted?.sameStore && combos.some((c) => c.sameStores.length === 0) ? ["會員要在同一家店領齊，但推薦的組合要跑不同門市。換成同一家店的組合；做不到時在 message 說明。"] : []),
      ...(mentioned.length > (wanted?.wants.length ? 0 : 1) && step.cards.length === 0 && step.comboIds.length === 0 ? ["message 提到會員可以換的品項，但 cards 與 comboIds 都是空的，會員沒有東西可以按。推薦一起換時，先用 calculate 算出組合再填 comboIds；只是分別推薦就填 cards；沒有推薦就維持原樣。"] : []),
      ...(history.at(-1)?.combos.length && step.cards.length > 1 && step.comboIds.length === 0 && tools.proposed.size === 0 ? ["上一輪推薦的是組合，這次只有個別品項。如果是要會員一起換，先用 calculate 算出組合再填 comboIds；不是就維持原樣。"] : []),
      ...(tools.shortages.length > 0 && tools.proposed.size === 0 && step.comboIds.length === 0 ? ["會員要的組合點數不夠，但沒有推薦替代的組合。calculate 結果的 alternatives、most 或其他換法符合需求時，填上 comboIds；確定沒有就維持原樣。"] : []),
    ] : [];
    if (reminders.length) {
      reminded = true;
      // AI 來不及重排（逾時或額度用完）時，由平台把符合特性的品項排第一，並寫在文字裡
      acceptable = traitOrder ? {
        ...reply,
        message: `${reply.message}最符合「${traitOrder.want}」的是${traitOrder.better}。`,
        offers: [...reply.offers].sort((a, b) => Number(b.item.title === traitOrder.better) - Number(a.item.title === traitOrder.better)),
      } : reply;
      input.problem = `請檢查上一步的回答，只補充缺少的內容，沒有提到的部分維持原本推薦的品項與順序，重新輸出完整的 answer：${reminders.join("")}上一步的回答：${JSON.stringify({ message: step.message, cards: step.cards, comboIds: step.comboIds })}`;
      return refuse("answer：需要補充");
    }
    return reply;
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AiError("timeout", "超過一次提問的時間上限")), timeoutMs);
  });
  try {
    let last: AiError | null = null;
    for (; input.callsLeft > 0; input.callsLeft--) {
      const output = await Promise.race([provider.next({ ...input }), timeout]);
      input.problem = null;
      const result = accept(output);
      if (result && !("error" in result)) return result;
      last = result?.error ?? null;
      if (last) input.problem ??= `上一步的輸出不符合規則：${last.message}`;
    }
    throw last ?? new AiError("invalid-output", "到步數上限仍沒有回答");
  } catch (error) {
    if (acceptable) return acceptable;
    failAi(db, error, {
      source: "redemption-assistant", provider: provider.name, reasonFor: "member", message: "兌換助理暫時無法使用，請改用關鍵字搜尋。",
    });
  } finally {
    clearTimeout(timer);
  }
}
