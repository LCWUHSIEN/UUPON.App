import { Route, Routes } from "react-router-dom";
import { AdminLayout } from "./admin/AdminLayout";
import { CampaignEditor } from "./admin/CampaignEditor";
import { CampaignList } from "./admin/CampaignList";
import { CatalogPage } from "./admin/CatalogPage";
import { BrandDirectory } from "./member/BrandDirectory";
import { BrandPage } from "./member/BrandPage";
import { MemberHome } from "./member/MemberHome";
import { MemberLayout } from "./member/MemberLayout";
import { PointsPage } from "./member/PointsPage";
import { StorePage } from "./member/StorePage";
import { TaskCenter } from "./member/TaskCenter";
import { TaskDetail } from "./member/TaskDetail";

export function App() {
  return (
    <Routes>
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<CampaignList />} />
        <Route path="campaigns/new" element={<CampaignEditor />} />
        <Route path="campaigns/:id" element={<CampaignEditor />} />
        <Route path="catalog" element={<CatalogPage />} />
      </Route>
      <Route element={<MemberLayout />}>
        <Route index element={<MemberHome />} />
        <Route path="tasks" element={<TaskCenter />} />
        <Route path="tasks/:id" element={<TaskDetail />} />
        <Route path="points" element={<PointsPage />} />
        <Route path="brands" element={<BrandDirectory />} />
        <Route path="brands/:id" element={<BrandPage />} />
        <Route path="stores/:id" element={<StorePage />} />
      </Route>
    </Routes>
  );
}
