import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { BirthdayPage } from "./member/BirthdayPage";
import { BrandDirectory } from "./member/BrandDirectory";
import { BrandPage } from "./member/BrandPage";
import { GiftPage } from "./member/GiftPage";
import { MemberHome } from "./member/MemberHome";
import { MemberLayout } from "./member/MemberLayout";
import { MyPage } from "./member/MyPage";
import { PointsPage } from "./member/PointsPage";
import { RedemptionCatalog } from "./member/RedemptionCatalog";
import { RedemptionConfirm } from "./member/RedemptionConfirm";
import { StorePage } from "./member/StorePage";
import { CompletedTasks } from "./member/CompletedTasks";
import { RedemptionStoresPage, TaskStoresPage } from "./member/StoreListPage";
import { TaskList } from "./member/TaskList";
import { TaskDetail } from "./member/TaskDetail";
import { NotificationsPage } from "./member/NotificationsPage";
import { TicketDetail, TicketsPage } from "./member/TicketsPage";
import { SearchPage } from "./member/SearchPage";
import { SmartSearchPage } from "./member/SmartSearchPage";
import { Loading } from "./ui";

const AdminApp = lazy(() => import("./admin/AdminApp"));

export function App() {
  return (
    <Routes>
      <Route path="/admin/*" element={<Suspense fallback={<Loading />}><AdminApp /></Suspense>} />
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
        <Route path="smart-search" element={<SmartSearchPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="birthday" element={<BirthdayPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="tickets/:id" element={<TicketDetail />} />
        <Route path="gifts/:token" element={<GiftPage />} />
        <Route path="brands" element={<BrandDirectory />} />
        <Route path="brands/:id" element={<BrandPage />} />
        <Route path="store-redeem" element={<Navigate to="/tickets" replace />} />
        <Route path="stores/:id" element={<StorePage />} />
      </Route>
    </Routes>
  );
}
