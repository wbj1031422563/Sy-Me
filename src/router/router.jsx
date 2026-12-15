/* eslint-disable react-refresh/only-export-components */

import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Route,
} from "react-router-dom";
import { lazy, Suspense } from "react";
import { isEntryDisabled } from "../navigation/admin-config.js";

const LoadingPage = lazy(() => import("../views/loading-page/loading-page.jsx"));
const HomePage = lazy(() => import("../views/home/home.jsx"));
const SbpkMapPage = lazy(() => import("../example/sbpk-map/sbpk-map.jsx"));
const MaxwellCarPage = lazy(() => import("../example/maxwell-car/maxwell-car.jsx"));
const ShowroomViewerPage = lazy(() => import("../views/scene-viewer-page/ShowroomViewerPage.jsx"));
const AssetWorkbench = lazy(() => import("../features/asset-workbench/AssetWorkbench.jsx"));
const StudioLayout = lazy(() => import("../views/studio/StudioLayout.jsx"));
const StudioHome = lazy(() => import("../views/studio/StudioHome.jsx"));
const SceneLibraryPage = lazy(() => import("../views/studio/SceneLibraryPage.jsx"));
const AssetCatalogPage = lazy(() => import("../views/studio/AssetCatalogPage.jsx"));
const DiagnosticsPage = lazy(() => import("../views/studio/DiagnosticsPage.jsx"));
const AdminPage = lazy(() => import("../views/studio/AdminPage.jsx"));
const NotFoundPage = lazy(() => import("../views/not-found/NotFoundPage.jsx"));

function page(element) {
  return <Suspense fallback={<LoadingPage />}>{element}</Suspense>;
}

/**
 * 旧 Demo 短路由守卫：管理中枢停用对应条目后重定向回门户。
 * /viewer/:sceneId 的守卫在 ShowroomViewerPage 内，这里只管直接挂载的 demo 页。
 */
function DemoGate({ sceneId, children }) {
  if (isEntryDisabled(sceneId)) return <Navigate to="/" replace />;
  return children;
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route>
      <Route path="/" element={page(<HomePage />)} />
      <Route path="/sbpk-map" element={page(<DemoGate sceneId="sbpk-map"><SbpkMapPage /></DemoGate>)} />
      <Route path="/maxwell-car" element={page(<DemoGate sceneId="maxwell-car"><MaxwellCarPage /></DemoGate>)} />
      {/* 全部展厅场景（含 harvester、warehouse 与工作台导出方案）统一走动态路由，
          由 catalog 注册表分发到对应展厅页面。 */}
      <Route path="/viewer/:sceneId" element={page(<ShowroomViewerPage />)} />
      <Route path="/tools/asset-workbench" element={page(<AssetWorkbench />)} />
      <Route path="/studio" element={page(<StudioLayout />)}>
        <Route index element={page(<StudioHome />)} />
        <Route path="scenes" element={page(<SceneLibraryPage />)} />
        <Route path="assets" element={page(<AssetCatalogPage />)} />
        <Route path="diagnostics" element={page(<DiagnosticsPage />)} />
        <Route path="admin" element={page(<AdminPage />)} />
      </Route>
      {/* 对用户更容易记忆的短路径，统一指向规范页面。 */}
      <Route path="/workspace" element={<Navigate to="/studio" replace />} />
      <Route path="/workbench" element={<Navigate to="/tools/asset-workbench" replace />} />
      <Route path="/showroom" element={<Navigate to="/viewer/harvester" replace />} />
      <Route path="/warehouse" element={<Navigate to="/viewer/warehouse" replace />} />
      <Route path="*" element={page(<NotFoundPage />)} />
    </Route>
  )
);

export default router;
