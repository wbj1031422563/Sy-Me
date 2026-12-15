import { useEffect } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import PageThemeControl from "../../features/page-theme/PageThemeControl.jsx";
import { STUDIO_NAV_ITEMS, PRODUCT_ROUTES } from "../../navigation/product-navigation.js";
import { rememberWorkspaceSession } from "../../navigation/workspace-session.js";
import "./studio-layout.less";

const PAGE_META = {
  "/studio": { eyebrow: "MODEL SHOWROOM", title: "工作区总览" },
  "/studio/scenes": { eyebrow: "SCENE LIBRARY", title: "场景库" },
  "/studio/assets": { eyebrow: "ASSET CATALOG", title: "资产目录" },
  "/studio/diagnostics": { eyebrow: "DIAGNOSTICS", title: "诊断中心" },
  "/studio/admin": { eyebrow: "ADMIN CONSOLE", title: "管理中枢" },
};

export default function StudioLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const meta = PAGE_META[location.pathname] || PAGE_META["/studio"];

  useEffect(() => {
    rememberWorkspaceSession({
      route: location.pathname,
      label: meta.title,
      detail: "统一工作区",
    });
  }, [location.pathname, meta.title]);

  return (
    <div className="studio-shell">
      <aside className="studio-sidebar">
        <div className="studio-brand">
          <span className="studio-brand-mark">机</span>
          <div>
            <strong>AGRI·VISTA</strong>
            <small>机汇数字展厅</small>
          </div>
        </div>

        <div className="studio-workspace-card">
          <span>当前工作区</span>
          <strong>农机数字孪生</strong>
          <small>Scene Schema v2 · 本地工作区</small>
        </div>

        <nav className="studio-nav" aria-label="场景工作区导航">
          <span className="studio-nav-label">工作区</span>
          {STUDIO_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? "is-active" : "")}
            >
              <span className="studio-nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="studio-sidebar-footer">
          <span className="studio-sync-dot" aria-hidden="true" />
          <span>本地配置已就绪</span>
          <button type="button" onClick={() => navigate(PRODUCT_ROUTES.portal)}>返回首页</button>
        </div>
      </aside>

      <main className="studio-main">
        <header className="studio-topbar">
          <div>
            <span className="studio-topbar-eyebrow">{meta.eyebrow}</span>
            <h1>{meta.title}</h1>
          </div>
          <div className="studio-topbar-actions">
            <PageThemeControl className="studio-theme-action" />
            <span className="studio-status-pill"><i /> 本地工作区</span>
            <button type="button" onClick={() => navigate(PRODUCT_ROUTES.workbench)}>打开资产工作台</button>
          </div>
        </header>
        <div className="studio-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
