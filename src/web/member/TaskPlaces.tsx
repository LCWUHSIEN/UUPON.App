import type { TaskDetail } from "../../shared/task-verification";
import { Fact, Row, TextLink } from "../ui";

/** 任務頁的品牌與適用門市，各自連到品牌頁與門市頁。放在 Facts 裡 */
export const taskPlaces = ({ brand, stores }: Pick<TaskDetail, "brand" | "stores">) => [
  <Fact key="brand" label="品牌"><TextLink to={`/brands/${encodeURIComponent(brand.id)}`}>{brand.name}</TextLink></Fact>,
  <Fact key="stores" label="適用門市">
    <Row>{stores.map((s) => <TextLink key={s.id} to={`/stores/${encodeURIComponent(s.id)}`}>{s.name}</TextLink>)}</Row>
  </Fact>,
];
