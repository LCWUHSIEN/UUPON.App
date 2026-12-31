import { Route, Routes } from "react-router-dom";
import { AdminLayout } from "./AdminLayout";
import { CampaignCalendar } from "./CampaignCalendar";
import { CampaignEditor } from "./CampaignEditor";
import { CampaignGenerator } from "./CampaignGenerator";
import { CampaignPlanner } from "./CampaignPlanner";
import { CampaignList } from "./CampaignList";
import { CatalogPage } from "./CatalogPage";
import { IssuesPage } from "./IssuesPage";
import { OperationsPage } from "./OperationsPage";
import { LoginPage } from "./LoginPage";
import { RequireLogin, RequirePermission, SessionProvider } from "./operator";
import { RedemptionsPage } from "./RedemptionsPage";

/** 點鑽管理端的所有頁面。由 App.tsx 在進入 /admin 時才載入，會員端不必下載。 */
export default function AdminApp() {
  return (
    <SessionProvider><Routes>
      <Route path="login" element={<LoginPage />} />
      <Route element={<RequireLogin><AdminLayout /></RequireLogin>}>
        <Route index element={<CampaignList />} />
        <Route path="campaigns/generate" element={<RequirePermission permission="campaign-edit"><CampaignGenerator /></RequirePermission>} />
        <Route path="campaigns/plan" element={<RequirePermission permission="campaign-edit"><CampaignPlanner /></RequirePermission>} />
        <Route path="campaigns/calendar" element={<CampaignCalendar />} />
        <Route path="campaigns/new" element={<RequirePermission permission="campaign-edit"><CampaignEditor /></RequirePermission>} />
        <Route path="campaigns/:id" element={<CampaignEditor />} />
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="redemptions" element={<RedemptionsPage />} />
        <Route path="operations" element={<RequirePermission permission="operations-view"><OperationsPage /></RequirePermission>} />
        <Route path="issues" element={<RequirePermission permission="issues-view"><IssuesPage /></RequirePermission>} />
      </Route>
    </Routes></SessionProvider>
  );
}
