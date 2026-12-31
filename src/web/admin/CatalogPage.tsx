import { useState } from "react";
import { defaultDayHours, weekdayDisplayOrder, weekdayLabels, type WeeklyHours } from "../../shared/hours";
import { api, uploadImage, type Audience, type Brand, type Category, type Product, type Store } from "../api";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Chips,
  Field,
  FieldRow,
  Fieldset,
  Heading,
  HiddenLabelField,
  Input,
  Muted,
  Row,
  Select,
  Stack,
  TableCell,
  TableRow,
  TextArea,
} from "../ui";
import { BRAND_VOICE_MAX } from "../../shared/brand";
import { can } from "../../shared/roles";
import { useLoad } from "../useLoad";
import { DataTable } from "./DataTable";
import { useOperator } from "./operator";
import { ImageFields, imageSlots, type ImageChanges, type SlotName } from "./ImageFields";

type Tab = "brands" | "products" | "audiences" | "stores";
const tabs: { value: Tab; label: string }[] = [
  { value: "brands", label: "品牌" },
  { value: "products", label: "產品或服務" },
  { value: "audiences", label: "目標客群" },
  { value: "stores", label: "門市" },
];

const defaultHours = (): WeeklyHours => Array.from({ length: 7 }, () => ({ ...defaultDayHours }));

interface Data {
  categories: Category[];
  brands: Brand[];
  products: Product[];
  audiences: Audience[];
  stores: Store[];
}

/** 維護品牌、產品或服務、目標客群與門市 */
export function CatalogPage() {
  const operator = useOperator();
  const editable = can(operator.role, "catalog-edit");
  const [tab, setTab] = useState<Tab>("brands");
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [images, setImages] = useState<ImageChanges>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const data = useLoad<Data>(async () => {
    const [c, b, p, a, s] = await Promise.all([
      api<{ categories: Category[] }>("/categories"),
      api<{ items: Brand[] }>("/admin/brands"),
      api<{ items: Product[] }>("/admin/products"),
      api<{ items: Audience[] }>("/admin/audiences"),
      api<{ items: Store[] }>("/admin/stores"),
    ]);
    return { categories: c.categories, brands: b.items, products: p.items, audiences: a.items, stores: s.items };
  }, []);

  if (data.error) return <Alert tone="danger">{data.error}</Alert>;
  if (!data.data) return <Muted>載入中…</Muted>;
  const d = data.data;
  const brandName = (id: unknown) => d.brands.find((b) => b.id === id)?.name ?? "—";
  const categoryName = (id: unknown) => d.categories.find((c) => c.id === id)?.name ?? "—";
  const brandOptions = d.brands.map((b) => ({ value: b.id, label: b.name }));

  const blank: Record<Tab, Record<string, unknown>> = {
    brands: { name: "", categoryId: d.categories[0]?.id ?? "", description: "", voice: "" },
    products: { brandId: d.brands[0]?.id ?? "", name: "", description: "" },
    audiences: { name: "", description: "" },
    stores: { brandId: d.brands[0]?.id ?? "", name: "", address: "", lat: null, lng: null, hours: defaultHours() },
  };

  const save = async () => {
    if (!editing) return;
    const { id: savedId, ...body } = editing;
    let id = savedId as string | undefined;
    setSaving(true);
    try {
      const { item } = await api<{ item: { id: string } }>(`/admin/${tab}${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", body, operator });
      id = item.id;
      const remaining = { ...images };
      try {
        for (const [slot, change] of Object.entries(images) as [SlotName, ImageChanges[SlotName]][]) {
          if (change === undefined) continue;
          const path = `/admin/${tab}/${id}/${slot}`;
          if (change) await uploadImage(path, change.blob, operator);
          else await api(path, { method: "DELETE", operator });
          delete remaining[slot];
        }
      } catch (e) {
        // 文字已經存好：保留表單與還沒上傳的圖片，再按一次儲存只會補傳圖片
        setEditing({ ...editing, ...item });
        setImages(remaining);
        throw new Error(`文字已儲存，但圖片沒有存成功：${(e as Error).message}`);
      } finally {
        data.reload();
      }
      setMessage({ tone: "ok", text: "已儲存" });
      setEditing(null);
    } catch (e) {
      setMessage({ tone: "danger", text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  // 表單在表格上方；打開時游標移到名稱欄位，畫面會跟著捲過去
  const startEditing = (item: Record<string, unknown>) => {
    setMessage(null);
    setImages({});
    setEditing(item);
  };
  const set = (patch: Record<string, unknown>) => setEditing((e) => ({ ...e, ...patch }));
  const text = (key: string) => (editing?.[key] as string) ?? "";
  const coord = (v: string) => (v === "" ? null : Number(v));

  const rows: Record<Tab, { id: string; cells: string[]; item: object }[]> = {
    brands: d.brands.map((b) => ({ id: b.id, cells: [b.name, categoryName(b.categoryId), b.description], item: b })),
    products: d.products.map((p) => ({ id: p.id, cells: [p.name, brandName(p.brandId), p.description], item: p })),
    audiences: d.audiences.map((a) => ({ id: a.id, cells: [a.name, a.description], item: a })),
    stores: d.stores.map((s) => ({ id: s.id, cells: [s.name, brandName(s.brandId), s.address], item: s })),
  };
  const heads: Record<Tab, string[]> = {
    brands: ["品牌", "品牌類別", "簡介"],
    products: ["名稱", "品牌", "說明"],
    audiences: ["名稱", "描述"],
    stores: ["門市", "品牌", "地址"],
  };

  const tabLabel = tabs.find((t) => t.value === tab)!.label;

  return (
    <Stack gap={16}>
      <Row align="between">
        <Heading level={1}>品牌與門市</Heading>
        {editable && <Button variant="primary" onClick={() => startEditing({ ...blank[tab] })}>新增{tabLabel}</Button>}
      </Row>
      <Chips label="資料類別" value={tab} onChange={(t) => (setTab(t), setEditing(null), setMessage(null))} items={tabs} />
      {message && !editing && <Alert tone={message.tone}>{message.text}</Alert>}
      {editable && editing && (
        <Card key={String(editing.id ?? "new")}>
          <Stack>
            <Heading level={2}>{editing.id ? "編輯" : "新增"}{tabLabel}</Heading>
            {(tab === "products" || tab === "stores") && (
              <Field label="品牌">
                <Select value={text("brandId")} onChange={(e) => set({ brandId: e.target.value })} options={brandOptions} />
              </Field>
            )}
            <Field label={tab === "stores" ? "門市名稱" : tab === "brands" ? "品牌名稱" : "名稱"}>
              <Input value={text("name")} autoFocus onChange={(e) => set({ name: e.target.value })} />
            </Field>
            {tab === "brands" && (
              <Field label="品牌類別">
                <Select
                  value={text("categoryId")}
                  onChange={(e) => set({ categoryId: e.target.value })}
                  options={d.categories.map((c) => ({ value: c.id, label: c.name }))}
                />
              </Field>
            )}
            {tab !== "stores" && (
              <Field label={tab === "brands" ? "簡介" : tab === "audiences" ? "描述" : "說明"}>
                <TextArea value={text("description")} onChange={(e) => set({ description: e.target.value })} />
              </Field>
            )}
            {tab === "brands" && (
              <Field label="品牌語氣（選填）">
                <TextArea rows={2} value={text("voice")} maxLength={BRAND_VOICE_MAX} placeholder="例如：溫暖、口語，像熟識的店員在說話"
                  onChange={(e) => set({ voice: e.target.value })} />
              </Field>
            )}
            {tab === "stores" && (
              <>
                <Field label="地址">
                  <Input value={text("address")} onChange={(e) => set({ address: e.target.value })} />
                </Field>
                <FieldRow>
                  <Field label="緯度">
                    <Input type="number" step="0.0001" value={(editing.lat as number | null) ?? ""} onChange={(e) => set({ lat: coord(e.target.value) })} />
                  </Field>
                  <Field label="經度">
                    <Input type="number" step="0.0001" value={(editing.lng as number | null) ?? ""} onChange={(e) => set({ lng: coord(e.target.value) })} />
                  </Field>
                </FieldRow>
                <HoursEditor value={editing.hours as WeeklyHours} onChange={(hours) => set({ hours })} />
              </>
            )}
            {(tab === "brands" || tab === "products") && (
              <ImageFields slots={imageSlots[tab]} item={editing} changes={images} onChange={setImages} />
            )}
            {/* 表單較長，儲存失敗的說明放在按鈕旁邊 */}
            {message && <Alert tone={message.tone}>{message.text}</Alert>}
            <Row>
              <Button variant="primary" disabled={saving} onClick={save}>{saving ? "儲存中…" : "儲存"}</Button>
              <Button disabled={saving} onClick={() => setEditing(null)}>取消編輯</Button>
            </Row>
          </Stack>
        </Card>
      )}

      <DataTable pinLast={editable} head={editable ? [...heads[tab], "操作"] : heads[tab]} items={rows[tab]} empty={{ title: `目前沒有${tabLabel}。`, description: editable ? `按「新增${tabLabel}」建立第一筆。` : undefined }}>
        {(r) => (
          <TableRow key={r.id}>
            {r.cells.map((c, i) => <TableCell key={i} wide={i === r.cells.length - 1}>{c}</TableCell>)}
            {editable && <TableCell><Button name={`編輯 ${r.cells[0]}`} onClick={() => startEditing({ ...r.item })}>編輯</Button></TableCell>}
          </TableRow>
        )}
      </DataTable>
    </Stack>
  );
}

function HoursEditor({ value, onChange }: { value: WeeklyHours; onChange: (v: WeeklyHours) => void }) {
  const setDay = (d: number, h: WeeklyHours[number]) => onChange(value.map((x, i) => (i === d ? h : x)));
  return (
    <Fieldset legend="營業時間">
      <Stack gap={8}>
        {weekdayDisplayOrder.map((d) => {
          const h = value[d];
          const day = `星期${weekdayLabels[d]}`;
          return (
            <Row key={d}>
              <Checkbox label={`${day}公休`} checked={h === null} onChange={(closed) => setDay(d, closed ? null : { ...defaultDayHours })} />
              {h && (
                <Row>
                  <HiddenLabelField label={`${day}開店`}>
                    <Input type="time" value={h.open} onChange={(e) => setDay(d, { ...h, open: e.target.value })} />
                  </HiddenLabelField>
                  –
                  <HiddenLabelField label={`${day}打烊`}>
                    <Input type="time" value={h.close} onChange={(e) => setDay(d, { ...h, close: e.target.value })} />
                  </HiddenLabelField>
                </Row>
              )}
            </Row>
          );
        })}
      </Stack>
    </Fieldset>
  );
}
