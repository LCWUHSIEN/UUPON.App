import { useOutletContext } from "react-router-dom";
import type { RedemptionItem } from "../../shared/redemption";
import { api, type MemberBrand } from "../api";
import { Alert, Heading, Loading, Logo, Muted, Row, Shelf, Stack, TextLink } from "../ui";
import { useLoad } from "../useLoad";
import { EarnNow, type EasyTask } from "./EarnNow";
import { HomeBrands } from "./HomeBrands";
import { PointsBalance } from "./PointsBalance";
import { PopularItem } from "./RedemptionCard";
import type { MemberOutletContext } from "./taskKind";

export function MemberHome() {
  const { reloadNotices } = useOutletContext<MemberOutletContext>();
  const home = useLoad(
    () => api<{ balance: number; easyTasks: EasyTask[]; popularRedemptionItems: RedemptionItem[] }>("/member/home"),
    [],
  );
  const brands = useLoad(() => api<{ brands: MemberBrand[] }>("/member/brands"), []);

  return (
    <Stack gap={16}>
      <Heading level={1}><Logo /></Heading>
      {!home.error && <PointsBalance balance={home.data?.balance} mascot />}
      {home.error && <Alert tone="danger">{home.error}</Alert>}
      {!home.data && !home.error && <Loading />}
      <EarnNow tasks={home.data?.easyTasks} onEarned={() => { home.reload(); reloadNotices(); }} />
      {home.data && (
        <section aria-labelledby="popular-title">
          <Stack>
            <Row align="between">
              <Heading level={2} id="popular-title">熱門兌點商品</Heading>
              <TextLink to="/rewards">查看全部</TextLink>
            </Row>
            {home.data.popularRedemptionItems.length === 0
              ? <Muted>目前沒有可兌換的商品。</Muted>
              : <Shelf>{home.data.popularRedemptionItems.map((item) => <PopularItem key={item.id} item={item} />)}</Shelf>}
          </Stack>
        </section>
      )}
      {brands.data && brands.data.brands.length > 0 && <HomeBrands brands={brands.data.brands} />}
    </Stack>
  );
}
