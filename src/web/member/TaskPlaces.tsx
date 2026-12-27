import { useParams } from "react-router-dom";
import type { TaskDetail } from "../../shared/task-verification";
import { Fact, Row, TextLink } from "../ui";

/** 超過這個數量時不逐一列出，改連到適用門市頁 */
const MAX_LISTED_STORES = 3;

function StoreLinks({ stores }: Pick<TaskDetail, "stores">) {
  const { id } = useParams();
  if (stores.length > MAX_LISTED_STORES) return <TextLink to={`/tasks/${encodeURIComponent(id!)}/stores`}>共 {stores.length} 間門市</TextLink>;
  return <Row>{stores.map((s) => <TextLink key={s.id} to={`/stores/${encodeURIComponent(s.id)}`}>{s.name}</TextLink>)}</Row>;
}

/** 任務頁的品牌與適用門市，各自連到品牌頁與門市頁。放在 Facts 裡 */
export const taskPlaces = ({ brand, stores }: Pick<TaskDetail, "brand" | "stores">) => [
  <Fact key="brand" label="品牌"><TextLink to={`/brands/${encodeURIComponent(brand.id)}`}>{brand.name}</TextLink></Fact>,
  <Fact key="stores" label="適用門市"><StoreLinks stores={stores} /></Fact>,
];
