import { Link } from "react-router-dom";
import { ProductNavigation } from "./ProductNavigation.jsx";
import PageThemeControl from "../features/page-theme/PageThemeControl.jsx";
import { PRODUCT_ROUTES } from "../navigation/product-navigation.js";
import "./product-navigation.less";
import "./page-shell.less";

/**
 * 共享页面外壳 —— 顶栏 + 内容区 + 页脚回退链接。
 *
 * 新版页面不要自己拼品牌、导航、主题控件和“返回门户”链接：
 * 把页面内容作为 children 传入即可。footer 可以关（沉浸式 3D 页面）。
 *
 * 用法：
 *   <PageShell themeControlClassName="home-page-theme-control">
 *     <section>…页面内容…</section>
 *   </PageShell>
 */
export default function PageShell({
  children,
  className = "",
  footer = true,
  themeControlClassName = "page-shell-theme-control",
}) {
  return (
    <div className={`page-shell ${className}`.trim()}>
      <ProductNavigation />
      <PageThemeControl className={themeControlClassName} />
      <main className="page-shell-content">{children}</main>
      {footer && (
        <footer className="page-shell-footer" aria-label="页面回退路径">
          <Link to={PRODUCT_ROUTES.portal}>返回门户</Link>
          <span aria-hidden="true">/</span>
          <Link to={PRODUCT_ROUTES.workspace}>统一工作区</Link>
          <span aria-hidden="true">/</span>
          <Link to={PRODUCT_ROUTES.workbench}>资产工作台</Link>
        </footer>
      )}
    </div>
  );
}
