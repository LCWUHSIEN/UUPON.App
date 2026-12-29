import { useState } from "react";
import { api, type Category, type MemberBrand } from "../api";
import { Alert, BrandMark, Card, Chips, Grid, Heading, Loading, Muted, Row, Stack } from "../ui";
import { useLoad } from "../useLoad";
import { brandLogo } from "./redemptionImage";

export function BrandDirectory() {
  const [category, setCategory] = useState("");
  const categories = useLoad(() => api<{ categories: Category[] }>("/categories"), []);
  const brands = useLoad(
    () => api<{ brands: MemberBrand[] }>(`/member/brands${category ? `?category=${category}` : ""}`),
    [category],
  );
  return (
    <Stack gap={16}>
      <Heading level={1}>品牌目錄</Heading>
      <Chips
        label="品牌類別"
        value={category}
        onChange={setCategory}
        items={[{ value: "", label: "全部" }, ...(categories.data?.categories ?? []).map((c) => ({ value: c.id, label: c.name }))]}
      />
      {brands.data?.brands.length === 0 && <Muted>這個類別目前沒有品牌。</Muted>}
      {!brands.data && !brands.error && <Loading />}
      {brands.error && <Alert tone="danger">{brands.error}</Alert>}
      <Grid>
        {brands.data?.brands.map((b) => (
          <Card key={b.id} to={`/brands/${b.id}`} label={b.name}>
            <Stack gap={6}>
              <Row align="between">
                <Heading level={3}><BrandMark logo={brandLogo(b)} name={b.name} /></Heading>
                <Muted>{b.category.name}</Muted>
              </Row>
              <Muted>{b.description}</Muted>
            </Stack>
          </Card>
        ))}
      </Grid>
    </Stack>
  );
}
