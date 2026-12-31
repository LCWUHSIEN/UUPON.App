import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { SearchCondition, SmartSearchGroups } from "../../shared/smart-search";
import { taskDecisionLabels } from "../../shared/task-verification";
import type { RedemptionItem } from "../../shared/redemption";
import { api, type MemberBrand, type SmartSearchAiResponse, type SmartSearchResponse, type SmartSearchTask } from "../api";
import { AiFailureDialog } from "../AiFailureDialog";
import { Alert, BrandMark, Button, ButtonLink, Card, CardList, Field, Grid, Heading, Input, Loading, Muted, Row, Shelf, Stack, Text } from "../ui";
import { useLoad } from "../useLoad";
import { brandLogo } from "./brandLogo";
import { CampaignCard } from "./CampaignCard";
import { PopularItem } from "./RedemptionCard";

/** 結果分任務、商品、品牌三組，沒有內容的組不顯示。level 是各組標題的層級：放在「相近的項目」底下時小一級 */
function Groups({ groups: { tasks, products, brands }, level }: { level: 2 | 3; groups: SmartSearchGroups<SmartSearchTask, RedemptionItem, MemberBrand> }) {
  return (
    <>
      {tasks.length > 0 && (
        <section aria-labelledby="found-tasks">
          <Stack>
            <Heading level={level} id="found-tasks">任務</Heading>
            {/* 看得到但不能參加時（例如已領取點數），以原因取代活動文案；還沒開始的在卡片上已有標示 */}
            <Grid>{tasks.map((t) => <CampaignCard key={t.id} campaign={t} compact
              details={t.eligibility === "eligible" || t.upcoming ? undefined : <Muted>{taskDecisionLabels[t.eligibility]}</Muted>} />)}</Grid>
          </Stack>
        </section>
      )}
      {products.length > 0 && (
        <section aria-labelledby="found-products">
          <Stack>
            <Heading level={level} id="found-products">商品</Heading>
            <Shelf>{products.map((item) => <PopularItem key={item.id} item={item} />)}</Shelf>
          </Stack>
        </section>
      )}
      {brands.length > 0 && (
        <section aria-labelledby="found-brands">
          <Stack>
            <Heading level={level} id="found-brands">品牌</Heading>
            <CardList>{brands.map((b) => (
              <Card key={b.id} to={`/brands/${encodeURIComponent(b.id)}`} label={b.name}>
                <Row align="between">
                  <Heading level={3}><BrandMark logo={brandLogo(b)} name={b.name} /></Heading>
                  <Muted>{b.category.name}</Muted>
                </Row>
              </Card>
            ))}</CardList>
          </Stack>
        </section>
      )}
    </>
  );
}

/** 記住這次開啟期間 AI 轉出的條件，從結果返回時重新查詢，不必再等 AI，也不多用額度。只放在記憶體，重新整理就清除。 */
const understoodBefore = new Map<string, SearchCondition>();
const REMEMBERED = 20;

/** 失敗也當成結果回傳，和問句放在一起，換問句時才不會顯示上一次的失敗 */
async function askAi(q: string, attempt: number): Promise<{ q: string; attempt: number; data?: SmartSearchAiResponse; failure?: Error }> {
  try {
    const data = await api<SmartSearchAiResponse>("/member/smart-search/ai", { method: "POST", body: { q, condition: understoodBefore.get(q) } });
    understoodBefore.set(q, data.ai.condition);
    if (understoodBefore.size > REMEMBERED) understoodBefore.delete([...understoodBefore.keys()][0]);
    return { q, attempt, data };
  } catch (error) {
    return { q, attempt, failure: error as Error };
  }
}

/**
 * 智慧搜尋：用關鍵字或一句話找任務、商品與品牌。先列出關鍵字結果；輸入一句話或找不到時，才請 AI 轉成條件再查一次。
 * 輸入的文字放在網址，從結果返回時保留。和保留給搜尋比較的折抵搜尋（SearchPage）分開。
 */
export function SmartSearchPage() {
  const [params, setParams] = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  const search = useLoad(() => (q ? api<SmartSearchResponse>(`/member/smart-search?${new URLSearchParams({ q })}`) : Promise.resolve(null)), [q]);
  // 換關鍵字時，不把上一次的結果當成這一次的答案
  const byKeyword = search.data?.q === q ? search.data : null;
  const needsAi = byKeyword?.needsAi ?? false;
  const [attempt, setAttempt] = useState(0);
  const asked = useLoad(() => (needsAi ? askAi(q, attempt) : Promise.resolve(null)), [q, needsAi, attempt]);
  const answer = needsAi && asked.data?.q === q && asked.data.attempt === attempt ? asked.data : null;
  const thinking = needsAi && !answer;
  const ai = answer?.data?.ai;
  // AI 還在理解時先列關鍵字結果；關鍵字沒有結果就等 AI，不先說找不到
  const result = answer?.data ?? (thinking && byKeyword?.missing ? null : byKeyword);
  const submit = () => {
    // 同一句話 AI 失敗過，再按一次搜尋就重試
    if (text.trim() === q && answer?.failure) return setAttempt((n) => n + 1);
    setParams(text.trim() ? { q: text.trim() } : {}, { replace: true });
  };

  return (
    <Stack gap={16}>
      <Heading level={1}>智慧搜尋</Heading>
      <form role="search" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <Stack>
          <Field label="關鍵字或一句話">
            <Input value={text} maxLength={100} autoFocus={!q} placeholder="例如：拿鐵、有哪些 50 點的問卷" onChange={(e) => setText(e.target.value)} />
          </Field>
          <Row><Button type="submit">搜尋</Button></Row>
        </Stack>
      </form>
      {!q && <Muted>可以找任務、商品與品牌。多個關鍵字用空白分開，也可以直接說想找什麼。</Muted>}
      {search.error && <Alert tone="danger">{search.error}</Alert>}
      {q && !byKeyword && !search.error && <Loading />}
      {thinking && <Alert tone="info">AI 正在理解你想找什麼，通常需要幾秒。</Alert>}
      <AiFailureDialog error={answer?.failure} />
      {answer?.failure && <Alert tone="warn">{answer.failure.message}再按一次「搜尋」可以重試。</Alert>}
      {ai && (
        <Muted>
          {ai.understood ? `AI 理解為：${ai.reading}。` : "AI 看不出要找什麼，可以換個說法。"}
          {ai.simulated ? "目前為模擬 AI，只驗證操作流程。" : "由 AI 產生，請確認內容；結果由平台查詢。"}
        </Muted>
      )}
      {result && (result.missing ? (
        <>
          <Alert tone="warn" items={result.missing.reasons}>{result.summary}</Alert>
          <Heading level={2}>{result.missing.related ? "相近的項目" : "沒有相近的項目，先看看這些"}</Heading>
          <Groups groups={result.missing.alternatives} level={3} />
        </>
      ) : (
        <>
          <Text strong>{result.summary}</Text>
          <Groups groups={result} level={2} />
        </>
      ))}
      {result?.needsCalculation && !thinking && (
        <section aria-labelledby="to-assistant">
          <Stack>
            <Heading level={2} id="to-assistant">要計算點數怎麼用？</Heading>
            <Muted>兌換助理會依你的點數計算份數與組合。會帶上你剛才輸入的內容，確認後再送出。</Muted>
            <Row><ButtonLink variant="primary" to={`/rewards?${new URLSearchParams({ view: "nearby", ask: q })}`}>帶著這句話問兌換助理</ButtonLink></Row>
          </Stack>
        </section>
      )}
    </Stack>
  );
}
