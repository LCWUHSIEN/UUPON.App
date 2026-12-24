import { Route, Routes } from "react-router-dom";
import { AdminLayout } from "./AdminLayout";
import { CampaignEditor } from "./CampaignEditor";
import { CampaignGenerator } from "./CampaignGenerator";
import { CampaignList } from "./CampaignList";
import { CatalogPage } from "./CatalogPage";
import { IssuesPage } from "./IssuesPage";
import { OperationsPage } from "./OperationsPage";
import { RedemptionsPage } from "./RedemptionsPage";

/** 點鑽管理端的所有頁面。由 App.tsx 在進入 /admin 時才載入，會員端不必下載。 */
export default function AdminApp() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<CampaignList />} />
        <Route path="campaigns/generate" element={<CampaignGenerator />} />
        <Route path="campaigns/new" element={<CampaignEditor />} />
        <Route path="campaigns/:id" element={<CampaignEditor />} />
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="redemptions" element={<RedemptionsPage />} />
        <Route path="operations" element={<OperationsPage />} />
        <Route path="issues" element={<IssuesPage />} />
      </Route>
    </Routes>
  );
}
