import { Link, useLocation } from "react-router-dom";
import { PORTAL_NAV_ITEMS, PRODUCT_ROUTES, isProductRouteActive } from "../navigation/product-navigation.js";
import "./product-navigation.less";

/**
 * 共享顶栏 —— 品牌 + 主导航 + 工作台快捷入口。
 * 门户、展厅等页面的内容各不相同，但“品牌、入口”只应写这一份。
 */
export function ProductNavigation({ className = "" }) {
  const location = useLocation();
  const navClassName = className ? `product-navigation ${className}` : "product-navigation";

  return (
    <header className={navClassName}>
      <Link className="product-navigation-brand" to={PRODUCT_ROUTES.portal} aria-label="返回 SY·ME 门户">
        <span className="product-navigation-mark">SY</span>
        <span>
          <strong>SY·ME</strong>
          <small>MODEL SHOWROOM</small>
        </span>
      </Link>
      <nav className="product-navigation-links" aria-label="系统主导航">
        {PORTAL_NAV_ITEMS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={isProductRouteActive(location.pathname, item.to, item.end) ? "is-active" : ""}
            aria-current={isProductRouteActive(location.pathname, item.to, item.end) ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <Link
        className={`product-navigation-action${isProductRouteActive(location.pathname, PRODUCT_ROUTES.workbench) ? " is-active" : ""}`}
        to={PRODUCT_ROUTES.workbench}
      >
        <span>资产工作台</span>
        <small>加载 · 装配 · 视觉</small>
        <b>→</b>
      </Link>
    </header>
  );
}

export function ProductRouteTrail({ current, className = "" }) {
  const trailClassName = className ? `product-route-trail ${className}` : "product-route-trail";

  return (
    <nav className={trailClassName} aria-label="当前页面路径">
      <Link to={PRODUCT_ROUTES.portal}>门户</Link>
      <span aria-hidden="true">/</span>
      <Link to={PRODUCT_ROUTES.workspace}>统一工作区</Link>
      <span aria-hidden="true">/</span>
      <strong>{current}</strong>
    </nav>
  );
}
