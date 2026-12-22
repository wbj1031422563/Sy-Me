/* eslint-disable react-refresh/only-export-components */

import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Route,
} from "react-router-dom";
import { lazy, Suspense } from "react";

const LoadingPage = lazy(() => import("../views/loading-page/loading-page.jsx"));
const HomePage = lazy(() => import("../views/home/home.jsx"));
const ShowroomViewerPage = lazy(() => import("../views/scene-viewer-page/ShowroomViewerPage.jsx"));
const AssetWorkbench = lazy(() => import("../features/asset-workbench/AssetWorkbench.jsx"));
const StudioLayout = lazy(() => import("../views/studio/StudioLayout.jsx"));
const StudioHome = lazy(() => import("../views/studio/StudioHome.jsx"));
const SceneLibraryPage = lazy(() => import("../views/studio/SceneLibraryPage.jsx"));
const AssetCatalogPage = lazy(() => import("../views/studio/AssetCatalogPage.jsx"));
const DiagnosticsPage = lazy(() => import("../views/studio/DiagnosticsPage.jsx"));
const AdminPage = lazy(() => import("../views/studio/AdminPage.jsx"));
const MotionLabPage = lazy(() => import("../views/studio/MotionLabPage.jsx"));
const NotFoundPage = lazy(() => import("../views/not-found/NotFoundPage.jsx"));

function page(element) {
  return <Suspense fallback={<LoadingPage />}>{element}</Suspense>;
}

/**
 * 2026-12-22 起 sbpk-map / maxwell-car 两个旧 demo 已退役归档
 * （../asset-archive/example-src），入口管理守卫 isEntryDisabled 仍用于
 * /viewer/:sceneId（ShowroomViewerPage 内）。未来挂新 demo 页时再恢复
 * DemoGate 短路由模式（git 历史可查）。
 */

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route>
      <Route path="/" element={page(<HomePage />)} />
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
        <Route path="motion-lab" element={page(<MotionLabPage />)} />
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
