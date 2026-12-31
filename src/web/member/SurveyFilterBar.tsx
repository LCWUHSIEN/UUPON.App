import { surveySorts, type SurveyFilters } from "../../shared/survey-list";
import type { MemberCampaign } from "../api";
import { ListFilters, HiddenLabelField, Select } from "../ui";

const options = (entries: [string, string][]) => [...new Map(entries)].map(([value, label]) => ({ value, label }));

/** U 問卷的品牌、品牌類別與排序。選項只列有問卷的品牌；surveys 包含已完成的，做完最後一份時選中的條件仍看得到名稱。 */
export function SurveyFilterBar({ surveys, filters, onChange }: {
  surveys: MemberCampaign[];
  filters: SurveyFilters;
  onChange: (filters: SurveyFilters) => void;
}) {
  return (
    <ListFilters label="篩選與排序">
      <HiddenLabelField label="品牌">
        <Select placeholder="全部品牌" value={filters.brand} onChange={(e) => onChange({ ...filters, brand: e.target.value })}
          options={options(surveys.map(({ brand }) => [brand.id, brand.name]))} />
      </HiddenLabelField>
      <HiddenLabelField label="品牌類別">
        <Select placeholder="全部類別" value={filters.category} onChange={(e) => onChange({ ...filters, category: e.target.value })}
          options={options(surveys.map(({ brand }) => [brand.category.id, brand.category.name]))} />
      </HiddenLabelField>
      <HiddenLabelField label="排序">
        <Select value={filters.sort} options={surveySorts}
          onChange={(e) => onChange({ ...filters, sort: surveySorts.find((s) => s.value === e.target.value)?.value ?? "recommended" })} />
      </HiddenLabelField>
    </ListFilters>
  );
}
