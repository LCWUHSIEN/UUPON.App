import { Route, Routes } from "react-router-dom";
import { AdminLayout } from "./admin/AdminLayout";
import { CampaignEditor } from "./admin/CampaignEditor";
import { CampaignGenerator } from "./admin/CampaignGenerator";
import { CampaignList } from "./admin/CampaignList";
import { CatalogPage } from "./admin/CatalogPage";
import { RedemptionsPage } from "./admin/RedemptionsPage";
import { BrandDirectory } from "./member/BrandDirectory";
import { BrandPage } from "./member/BrandPage";
import { MemberHome } from "./member/MemberHome";
import { MemberLayout } from "./member/MemberLayout";
import { MyPage } from "./member/MyPage";
import { PointsPage } from "./member/PointsPage";
import { RedemptionCatalog } from "./member/RedemptionCatalog";
import { RedemptionConfirm } from "./member/RedemptionConfirm";
import { StorePage } from "./member/StorePage";
import { StoreRedeem } from "./member/StoreRedeem";
import { CompletedTasks } from "./member/CompletedTasks";
import { RedemptionStoresPage, TaskStoresPage } from "./member/StoreListPage";
import { TaskList } from "./member/TaskList";
import { TaskDetail } from "./member/TaskDetail";
import { TicketDetail, TicketsPage } from "./member/TicketsPage";
import { SearchPage } from "./member/SearchPage";

export function App() {
  return (
    <Routes>
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<CampaignList />} />
        <Route path="campaigns/generate" element={<CampaignGenerator />} />
        <Route path="campaigns/new" element={<CampaignEditor />} />
        <Route path="campaigns/:id" element={<CampaignEditor />} />
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="redemptions" element={<RedemptionsPage />} />
      </Route>
      <Route element={<MemberLayout />}>
        <Route index element={<MemberHome />} />
        <Route path="tasks" element={<TaskList key="activity" kind="activity" />} />
        <Route path="surveys" element={<TaskList key="survey" kind="survey" />} />
        <Route path="me" element={<MyPage />} />
        <Route path="tasks/completed" element={<CompletedTasks />} />
        <Route path="tasks/:id/stores" element={<TaskStoresPage />} />
        <Route path="tasks/:id" element={<TaskDetail />} />
        <Route path="points" element={<PointsPage />} />
        <Route path="rewards" element={<RedemptionCatalog />} />
        <Route path="rewards/:id/stores" element={<RedemptionStoresPage />} />
        <Route path="rewards/:id" element={<RedemptionConfirm />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="tickets/:id" element={<TicketDetail />} />
        <Route path="brands" element={<BrandDirectory />} />
        <Route path="brands/:id" element={<BrandPage />} />
        <Route path="store-redeem" element={<StoreRedeem />} />
        <Route path="stores/:id" element={<StorePage />} />
      </Route>
    </Routes>
  );
}
