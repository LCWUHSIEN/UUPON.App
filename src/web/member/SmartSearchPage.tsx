import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { SmartSearchGroups } from "../../shared/smart-search";
import { taskDecisionLabels } from "../../shared/task-verification";
import type { RedemptionItem } from "../../shared/redemption";
import { api, type MemberBrand, type SmartSearchResponse, type SmartSearchTask } from "../api";
import { Alert, BrandMark, Button, Card, CardList, Field, Grid, Heading, Input, Loading, Muted, Row, Shelf, Stack, Text } from "../ui";
import { useLoad } from "../useLoad";
import { brandLogo } from "./brandLogo";
import { CampaignCard } from "./CampaignCard";
import { PopularItem } from "./RedemptionCard";

/** 結果分任務、商品、品牌三組，沒有內容的組不顯示 */
function Groups({ groups: { tasks, products, brands } }: { groups: SmartSearchGroups<SmartSearchTask, RedemptionItem, MemberBrand> }) {
  return (
    <>
      {tasks.length > 0 && (
        <section aria-labelledby="found-tasks">
          <Stack>
            <Heading level={2} id="found-tasks">任務</Heading>
            {/* 看得到但不能參加時（例如已領取點數），以原因取代活動文案；還沒開始的在卡片上已有標示 */}
            <Grid>{tasks.map((t) => <CampaignCard key={t.id} campaign={t} compact
              details={t.eligibility === "eligible" || t.upcoming ? undefined : <Muted>{taskDecisionLabels[t.eligibility]}</Muted>} />)}</Grid>
          </Stack>
        </section>
      )}
      {products.length > 0 && (
        <section aria-labelledby="found-products">
          <Stack>
            <Heading level={2} id="found-products">商品</Heading>
            <Shelf>{products.map((item) => <PopularItem key={item.id} item={item} />)}</Shelf>
          </Stack>
        </section>
      )}
      {brands.length > 0 && (
        <section aria-labelledby="found-brands">
          <Stack>
            <Heading level={2} id="found-brands">品牌</Heading>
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

/** 智慧搜尋：用關鍵字找任務、商品與品牌。關鍵字放在網址，從結果返回時保留。和保留給搜尋比較的折抵搜尋（SearchPage）分開。 */
export function SmartSearchPage() {
  const [params, setParams] = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  const search = useLoad(() => (q ? api<SmartSearchResponse>(`/member/smart-search?${new URLSearchParams({ q })}`) : Promise.resolve(null)), [q]);
  // 換關鍵字時，不把上一次的結果當成這一次的答案
  const result = search.data?.q === q ? search.data : null;
  const submit = () => setParams(text.trim() ? { q: text.trim() } : {}, { replace: true });

  return (
    <Stack gap={16}>
      <Heading level={1}>智慧搜尋</Heading>
      <form role="search" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <Stack>
          <Field label="關鍵字">
            <Input value={text} maxLength={100} autoFocus={!q} placeholder="例如：拿鐵、問卷、雲豆咖啡" onChange={(e) => setText(e.target.value)} />
          </Field>
          <Row><Button type="submit">搜尋</Button></Row>
        </Stack>
      </form>
      {!q && <Muted>可以找任務、商品與品牌。多個關鍵字用空白分開。</Muted>}
      {search.error && <Alert tone="danger">{search.error}</Alert>}
      {q && !result && !search.error && <Loading />}
      {result && (result.missing ? (
        <>
          <Alert tone="warn" items={result.missing.reasons}>{result.summary}</Alert>
          <Heading level={2}>{result.missing.related ? "相近的項目" : "沒有相近的項目，先看看這些"}</Heading>
          <Groups groups={result.missing.alternatives} />
        </>
      ) : (
        <>
          <Text strong>{result.summary}</Text>
          <Groups groups={result} />
        </>
      ))}
    </Stack>
  );
}
