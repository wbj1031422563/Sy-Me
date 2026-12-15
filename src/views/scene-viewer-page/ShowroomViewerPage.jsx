import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import SceneViewer from "../../viewer/SceneViewer.jsx";
import { resolveShowroomEntry } from "../../scenes/showroom-catalog.js";
import { isEntryDisabled } from "../../navigation/admin-config.js";
import { rememberWorkspaceSession } from "../../navigation/workspace-session.js";
import HarvesterPage from "./harvester-page.jsx";
import WarehouseViewerPage from "./WarehouseViewerPage.jsx";
import "./harvester-page.less";

/**
 * 通用展厅路由：/viewer/:sceneId
 * 分发规则集中在 showroom-catalog.js 的 resolveShowroomEntry，
 * 本页面只负责按解析结果渲染对应的展厅视图。
 */
export default function ShowroomViewerPage() {
  const { sceneId } = useParams();
  const navigate = useNavigate();
  const [resolved, setResolved] = useState(null);

  useEffect(() => {
    // resolveShowroomEntry 可能读取浏览器本地的方案库，放在 effect 中保持渲染纯净。
    setResolved(resolveShowroomEntry(sceneId));
  }, [sceneId]);

  const { kind, entry, scene } = resolved || { kind: "loading", entry: null, scene: null };

  useEffect(() => {
    if (kind !== "scene" || !sceneId) return;
    rememberWorkspaceSession({
      route: `/viewer/${sceneId}`,
      label: scene?.title || entry?.title || "展厅方案",
      detail: "本地展厅场景",
    });
  }, [entry, kind, scene, sceneId]);

  // 管理中枢停用的条目：路由直接回门户，避免重资产 Demo 被直链唤醒。
  if (sceneId && isEntryDisabled(sceneId)) {
    return <Navigate to="/" replace />;
  }

  if (kind === "harvester") {
    return <HarvesterPage />;
  }

  if (kind === "warehouse") {
    return <WarehouseViewerPage />;
  }

  if (kind === "legacy" && entry?.route) {
    return <Navigate to={entry.route} replace />;
  }

  if (kind === "loading") {
    return (
      <main className="harvester-showcase-landing">
        <div className="harvester-showcase-message">正在载入展厅场景…</div>
      </main>
    );
  }

  if (kind === "stale" && scene) {
    return (
      <main className="harvester-showcase-landing">
        <div className="harvester-showcase-landing-mark">AGRI·VISTA</div>
        <h1>本地模型需要重新选择</h1>
        <p>方案“{scene.title || sceneId}”的镜头、热点和视觉配置仍然保留，但浏览器刷新后本地文件句柄已失效。</p>
        <div className="harvester-showcase-landing-actions">
          <Link
            className="harvester-showcase-primary"
            to={`/tools/asset-workbench?showcaseId=${encodeURIComponent(sceneId)}`}
            style={{ display: "inline-grid", placeItems: "center", textDecoration: "none" }}
          >
            进入工作台重新选择模型
          </Link>
          <Link className="harvester-showcase-secondary" to="/studio/scenes" style={{ display: "inline-grid", placeItems: "center", textDecoration: "none" }}>
            返回场景库
          </Link>
        </div>
      </main>
    );
  }

  if (kind === "missing" || !scene) {
    return (
      <main className="harvester-showcase-landing">
        <div className="harvester-showcase-landing-mark">AGRI·VISTA</div>
        <h1>未找到展厅场景</h1>
        <p>场景标识「{sceneId}」不在注册表，也没有对应的本地方案。</p>
        <div className="harvester-showcase-landing-actions">
          <button type="button" className="harvester-showcase-primary" onClick={() => navigate("/viewer/harvester")}>
            进入收获机展厅
          </button>
          <Link className="harvester-showcase-secondary" to="/studio/scenes" style={{ display: "inline-grid", placeItems: "center", textDecoration: "none" }}>
            返回场景库
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="harvester-showcase-page">
      <SceneViewer scene={scene} mode="showcase" />
      <div className="harvester-showroom-chrome">
        <header className="harvester-showroom-brand">
          <div>
            <span className="harvester-showroom-brand-mark">AGRI·VISTA</span>
            <strong>{scene.title || sceneId}</strong>
            <small>展厅方案 · {sceneId}</small>
          </div>
          <div className="harvester-showroom-brand-actions">
            <Link to="/studio/scenes">场景库</Link>
            <Link to="/">门户</Link>
          </div>
        </header>
      </div>
    </div>
  );
}
