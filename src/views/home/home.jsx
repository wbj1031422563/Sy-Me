/*
 * @Author: FMC
 * @Date: 2024-06-23 09:58:48
 * @LastEditors: FMC
 * @LastEditTime: 2026-03-23 10:00:00
 * @FilePath: \fmc-personal-blog\src\views\home\home.jsx
 * @Description: SY·ME 模型展厅门户首页
 */
import { useEffect, useState } from "react";
import "./home.less";
import { useNavigate } from "react-router-dom";
import PageThemeControl from "../../features/page-theme/PageThemeControl.jsx";
import { usePageTheme } from "../../theme/page-themes.js";
import { ProductNavigation } from "../../components/ProductNavigation.jsx";
import { PRODUCT_ROUTES, WORKFLOW_STEPS } from "../../navigation/product-navigation.js";
import { readWorkspaceSession } from "../../navigation/workspace-session.js";

const SHOWROOM_ENTRIES = [
  {
    id: "harvester",
    title: "收获机展厅",
    subtitle: "产品主视觉 · 镜头巡演 · 热点讲解",
    to: PRODUCT_ROUTES.showroom,
    image: "/img/banner2.jpg",
    featured: true,
  },
  {
    id: "workbench",
    title: "资产工作台",
    subtitle: "装配 · 视觉方案 · 动作绑定",
    to: PRODUCT_ROUTES.workbench,
    image: "/img/banner2.jpg",
  },
  {
    id: "warehouse",
    title: "农机仓库",
    subtitle: "设备库 · 分区导览 · 批量导入",
    to: PRODUCT_ROUTES.warehouse,
    image: "/img/banner2.jpg",
  },
  {
    id: "sbpk-map",
    title: "赛博地图",
    subtitle: "精品 Demo · 城市可视化",
    to: "/sbpk-map",
    image: "/img/banner1.jpg",
  },
  {
    id: "maxwell-car",
    title: "汽车展厅",
    subtitle: "精品 Demo · 氛围与后期",
    to: "/maxwell-car",
    image: "/img/banner1.jpg",
  },
];

function Home() {
  const navigate = useNavigate();
  const { themeId, setThemeId } = usePageTheme();
  const [resumeSession] = useState(() => readWorkspaceSession());

  useEffect(() => {
    // 展厅门户默认偏向麦田金展示主题；用户已自选其它主题时不强行覆盖。
    if (themeId === "forest") setThemeId("amber");
  }, [themeId, setThemeId]);

  const goRouter = (router) => {
    navigate(router);
  };

  return (
    <>
      <div className="home home--showroom">
        <ProductNavigation className="home-product-navigation" />
        <PageThemeControl className="home-page-theme-control" />
        <div className="home-hero">
          <div className="home-hero-glow" aria-hidden="true" />
          <p className="home-brand-mark">SY·ME</p>
          <h1 className="home-brand-title">模型展厅</h1>
          <p className="home-brand-lead">
            雷沃农机产品可视化展厅——电影感镜头、热点讲解与一键巡演，服务客户演示与展会交付。
          </p>
          <div className="home-hero-actions">
            <button
              type="button"
              className="home-cta-primary"
              onClick={() => goRouter(PRODUCT_ROUTES.workspace)}
            >
              <span>进入统一工作区</span>
              <small>场景 / 资产 / 工作台 / 诊断</small>
            </button>
            <button
              type="button"
              className="home-cta-secondary"
              onClick={() => goRouter(PRODUCT_ROUTES.showroom)}
            >
              直接看主推展厅
            </button>
            {resumeSession && (
              <button
                type="button"
                className="home-resume-action"
                onClick={() => goRouter(resumeSession.route)}
              >
                <span>继续上次工作</span>
                <small>{resumeSession.label} · {resumeSession.detail}</small>
                <b>→</b>
              </button>
            )}
          </div>
        </div>

        <section className="home-workflow-section" aria-label="推荐工作流">
          <div className="home-entry-heading">
            <span className="home-section-kicker">RECOMMENDED WORKFLOW</span>
            <h2>不知道从哪里开始？按这条路径进入</h2>
            <p>每一步都能回到统一工作区，场景、资产和工作台不会再互相“迷路”。</p>
          </div>
          <div className="home-workflow-grid">
            {WORKFLOW_STEPS.map((step) => (
              <button
                type="button"
                key={step.id}
                className="home-workflow-card"
                onClick={() => goRouter(step.to)}
              >
                <span>{step.index}</span>
                <strong>{step.label}</strong>
                <small>{step.detail}</small>
                <em>进入 →</em>
              </button>
            ))}
          </div>
        </section>

        <section className="home-entry-section" aria-label="展厅入口">
          <div className="home-entry-heading">
            <span className="home-section-kicker">SHOWROOM ENTRIES</span>
            <h2>展厅与工作入口</h2>
          </div>
          <div className="project-list">
            {SHOWROOM_ENTRIES.map((entry) => (
              <div
                key={entry.id}
                className={`project-list-item ${entry.featured ? "is-featured" : ""}`}
              >
                <div
                  className="image-container"
                  role="button"
                  tabIndex={0}
                  onClick={() => goRouter(entry.to)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      goRouter(entry.to);
                    }
                  }}
                >
                  <img className="pre-img" src={entry.image} alt="" aria-hidden="true" />
                  <div className="mask">
                    <span>{entry.featured ? "进入展厅" : "打开"}</span>
                  </div>
                  {entry.featured && <em className="project-featured-badge">主推</em>}
                </div>
                <p className="project-item-name">{entry.title}</p>
                <p className="project-item-time">{entry.subtitle}</p>
                <button
                  type="button"
                  className="project-item-action"
                  onClick={() => goRouter(entry.to)}
                >
                  {entry.featured ? "进入展厅 →" : "打开 →"}
                </button>
              </div>
            ))}
          </div>
        </section>
        <div className="footer" />
      </div>
    </>
  );
}

export default Home;
