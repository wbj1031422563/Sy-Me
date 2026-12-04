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
import { PRODUCT_ROUTES } from "../../navigation/product-navigation.js";
import { readWorkspaceSession } from "../../navigation/workspace-session.js";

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
              onClick={() => goRouter(PRODUCT_ROUTES.showroom)}
            >
              <span>进入收获机展厅</span>
              <small>主视觉 · 镜头 · 部件讲解</small>
            </button>
            <button
              type="button"
              className="home-cta-secondary"
              onClick={() => goRouter(PRODUCT_ROUTES.workspace)}
            >
              进入统一工作区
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

        <div className="footer" />
      </div>
    </>
  );
}

export default Home;
