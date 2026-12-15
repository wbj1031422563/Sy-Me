import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "./home.less";
import PageThemeControl from "../../features/page-theme/PageThemeControl.jsx";
import { usePageTheme } from "../../theme/page-themes.js";
import { ProductNavigation } from "../../components/ProductNavigation.jsx";
import { PRODUCT_ROUTES } from "../../navigation/product-navigation.js";
import { readWorkspaceSession } from "../../navigation/workspace-session.js";
import { readMyShowroom } from "../../navigation/my-showroom.js";
import { listShowroomEntries } from "../../scenes/showroom-catalog.js";
import { HeroSpecPanel } from "./components/HeroSpecPanel.jsx";
import { CatalogCard } from "./components/CatalogCard.jsx";

const WORKFLOW_STEPS = [
  {
    id: "scenes",
    title: "挑场景",
    detail: "在场景库选择展厅条目或本地方案",
    to: PRODUCT_ROUTES.scenes,
  },
  {
    id: "assets",
    title: "调资产",
    detail: "工作台加载、装配并调校模型与视觉",
    to: PRODUCT_ROUTES.workbench,
  },
  {
    id: "present",
    title: "进展厅",
    detail: "镜头、热点与巡演，直接面向交付",
    to: PRODUCT_ROUTES.showroom,
  },
];

function Home() {
  const { themeId, setThemeId } = usePageTheme();
  const [resumeSession] = useState(() => readWorkspaceSession());
  const [myShowroom] = useState(() => readMyShowroom());
  const catalogEntries = listShowroomEntries().filter((entry) => entry.route);
  const featuredEntry = catalogEntries.find((entry) => entry.featured);
  const useMyShowroom = myShowroom?.mode === "mine" && myShowroom?.modelName;

  useEffect(() => {
    // 展厅门户默认偏向麦田金展示主题；用户已自选其它主题时不强行覆盖。
    if (themeId === "forest") setThemeId("amber");
  }, [themeId, setThemeId]);

  return (
    <div className="home home--showroom">
      <ProductNavigation className="home-product-navigation" />
      <PageThemeControl className="home-page-theme-control" />

      <main className="home-main">
        {/* ---- Hero：左主张 + 右铭牌，双栏填满首屏 ---- */}
        <section className="home-hero">
          <div className="home-hero-glow" aria-hidden="true" />
          <div className="home-hero-copy">
            <p className="home-hero-eyebrow">LOVOL · GS8239 数字孪生</p>
            <h1 className="home-hero-title">
              让每台机器
              <em>开口讲解</em>
            </h1>
            <p className="home-hero-lead">
              电影感镜头、热点讲解、整机动作演示与一键巡演，
              面向客户演示与展会交付。
            </p>
            <div className="home-hero-actions">
              <Link type="button" className="home-cta-primary" to={PRODUCT_ROUTES.showroom}>
                <span>{useMyShowroom ? "进入我的展台" : "进入收获机展厅"}</span>
                <small>{useMyShowroom ? myShowroom.modelName : "主视觉 · 镜头 · 部件讲解"}</small>
              </Link>
              <Link type="button" className="home-cta-secondary" to={PRODUCT_ROUTES.workspace}>
                进入统一工作区
              </Link>
            </div>
            <dl className="home-hero-stats" aria-label="展厅概览">
              <div>
                <dt>{catalogEntries.length}</dt>
                <dd>在线展厅</dd>
              </div>
              <div>
                <dt>23</dt>
                <dd>整机分件装配</dd>
              </div>
              <div>
                <dt>3</dt>
                <dd>交付工作流</dd>
              </div>
            </dl>
          </div>
          {featuredEntry && <HeroSpecPanel entryTitle={featuredEntry.title} />}
          {resumeSession && (
            <Link type="button" className="home-resume-action" to={resumeSession.route}>
              <span>继续上次工作</span>
              <small>{resumeSession.label} · {resumeSession.detail}</small>
              <b>→</b>
            </Link>
          )}
        </section>

        {/* ---- 主推条目 + 目录 ---- */}
        <section className="home-catalog" aria-label="展厅条目">
          <header className="home-section-head">
            <span className="home-section-kicker">SHOWROOM</span>
            <h2>选择一个展厅进入</h2>
          </header>
          <div className="home-catalog-grid">
            {catalogEntries.map((entry) => (
              <CatalogCard key={entry.id} entry={entry} />
            ))}
          </div>
        </section>

        {/* ---- 工作流：横向步进 ---- */}
        <section className="home-workflow" aria-label="使用流程">
          <header className="home-section-head">
            <span className="home-section-kicker">WORKFLOW</span>
            <h2>三步完成一次交付</h2>
          </header>
          <ol className="home-workflow-steps">
            {WORKFLOW_STEPS.map((step, index) => (
              <li key={step.id}>
                <Link to={step.to} className="home-workflow-step">
                  <i aria-hidden="true">{index + 1}</i>
                  <strong>{step.title}</strong>
                  <p>{step.detail}</p>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="home-footer">
        <span className="home-footer-brand">AGRI·VISTA DIGITAL SHOWROOM · 机汇数字展厅</span>
        <nav aria-label="页脚导航">
          <Link to={PRODUCT_ROUTES.portal}>门户</Link>
          <span aria-hidden="true">/</span>
          <Link to={PRODUCT_ROUTES.workspace}>统一工作区</Link>
          <span aria-hidden="true">/</span>
          <Link to={PRODUCT_ROUTES.workbench}>资产工作台</Link>
          {featuredEntry && (
            <>
              <span aria-hidden="true">/</span>
              <Link to={featuredEntry.route}>{featuredEntry.title}</Link>
            </>
          )}
        </nav>
      </footer>
    </div>
  );
}

export default Home;
