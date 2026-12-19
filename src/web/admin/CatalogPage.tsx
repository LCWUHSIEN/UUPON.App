import { useState } from "react";
import type { WeeklyHours } from "../../shared/hours";
import { weekdayLabels } from "../../shared/hours";
import { api, ApiError, type Audience, type Brand, type Category, type Product, type Store } from "../api";
import { Alert, Button, Card, Chips, Field, Input, Muted, Row, Select, Stack, Table, TextArea } from "../ui";
import { useLoad } from "../useLoad";

type Tab = "brands" | "products" | "audiences" | "stores";
const tabs: { value: Tab; label: string }[] = [
  { value: "brands", label: "品牌" },
  { value: "products", label: "產品或服務" },
  { value: "audiences", label: "目標客群" },
  { value: "stores", label: "門市" },
];

const defaultHours = (): WeeklyHours => Array.from({ length: 7 }, () => ({ open: "09:00", close: "18:00" }));

interface Data {
  categories: Category[];
  brands: Brand[];
  products: Product[];
  audiences: Audience[];
  stores: Store[];
}

/** 維護品牌、產品或服務、目標客群與門市 */
export function CatalogPage() {
  const [tab, setTab] = useState<Tab>("brands");
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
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

  if (!data.data) return <Muted>載入中…</Muted>;
  const d = data.data;
  const brandName = (id: unknown) => d.brands.find((b) => b.id === id)?.name ?? "—";
  const categoryName = (id: unknown) => d.categories.find((c) => c.id === id)?.name ?? "—";
  const brandOptions = d.brands.map((b) => ({ value: b.id, label: b.name }));

  const blank: Record<Tab, Record<string, unknown>> = {
    brands: { name: "", categoryId: d.categories[0]?.id ?? "", description: "" },
    products: { brandId: d.brands[0]?.id ?? "", name: "", description: "" },
    audiences: { name: "", description: "" },
    stores: { brandId: d.brands[0]?.id ?? "", name: "", address: "", lat: null, lng: null, hours: defaultHours() },
  };

  const save = async () => {
    if (!editing) return;
    const { id, ...body } = editing;
    try {
      await api(`/admin/${tab}${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", body });
      setMessage({ tone: "ok", text: "已儲存" });
      setEditing(null);
      data.reload();
    } catch (e) {
      setMessage({ tone: "danger", text: e instanceof ApiError ? e.message : String(e) });
    }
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

  return (
    <Stack gap={16}>
      <h1>品牌與門市</h1>
      <Chips label="資料類別" value={tab} onChange={(t) => (setTab(t), setEditing(null), setMessage(null))} items={tabs} />
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <Row>
        <Button variant="primary" onClick={() => setEditing({ ...blank[tab] })}>新增{tabs.find((t) => t.value === tab)!.label}</Button>
      </Row>

      {editing && (
        <Card>
          <Stack>
            <h2>{editing.id ? "編輯" : "新增"}{tabs.find((t) => t.value === tab)!.label}</h2>
            {(tab === "products" || tab === "stores") && (
              <Field label="品牌">
                <Select value={text("brandId")} onChange={(e) => set({ brandId: e.target.value })} options={brandOptions} />
              </Field>
            )}
            <Field label={tab === "stores" ? "門市名稱" : tab === "brands" ? "品牌名稱" : "名稱"}>
              <Input value={text("name")} onChange={(e) => set({ name: e.target.value })} />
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
            {tab === "stores" && (
              <>
                <Field label="地址">
                  <Input value={text("address")} onChange={(e) => set({ address: e.target.value })} />
                </Field>
                <Row gap={12}>
                  <Field label="緯度">
                    <Input type="number" step="0.0001" value={(editing.lat as number | null) ?? ""} onChange={(e) => set({ lat: coord(e.target.value) })} />
                  </Field>
                  <Field label="經度">
                    <Input type="number" step="0.0001" value={(editing.lng as number | null) ?? ""} onChange={(e) => set({ lng: coord(e.target.value) })} />
                  </Field>
                </Row>
                <HoursEditor value={editing.hours as WeeklyHours} onChange={(hours) => set({ hours })} />
              </>
            )}
            <Row>
              <Button variant="primary" onClick={save}>儲存</Button>
              <Button onClick={() => setEditing(null)}>取消編輯</Button>
            </Row>
          </Stack>
        </Card>
      )}

      <Table head={[...heads[tab], ""]}>
        {rows[tab].map((r) => (
          <tr key={r.id}>
            {r.cells.map((c, i) => <td key={i}>{c}</td>)}
            <td><Button onClick={() => setEditing({ ...r.item })}>編輯</Button></td>
          </tr>
        ))}
      </Table>
    </Stack>
  );
}

function HoursEditor({ value, onChange }: { value: WeeklyHours; onChange: (v: WeeklyHours) => void }) {
  const setDay = (d: number, h: WeeklyHours[number]) => onChange(value.map((x, i) => (i === d ? h : x)));
  return (
    <fieldset style={{ border: 0, padding: 0 }}>
      <legend className="ui-muted">營業時間</legend>
      {[1, 2, 3, 4, 5, 6, 0].map((d) => {
        const h = value[d];
        return (
          <Row key={d}>
            <span style={{ width: 56 }}>星期{weekdayLabels[d]}</span>
            <label>
              <input type="checkbox" checked={h === null} onChange={(e) => setDay(d, e.target.checked ? null : { open: "09:00", close: "18:00" })} /> 公休
            </label>
            {h && (
              <>
                <input className="ui-input" style={{ width: 120 }} type="time" aria-label={`星期${weekdayLabels[d]}開店`} value={h.open} onChange={(e) => setDay(d, { ...h, open: e.target.value })} />
                –
                <input className="ui-input" style={{ width: 120 }} type="time" aria-label={`星期${weekdayLabels[d]}打烊`} value={h.close} onChange={(e) => setDay(d, { ...h, close: e.target.value })} />
              </>
            )}
          </Row>
        );
      })}
    </fieldset>
  );
}
