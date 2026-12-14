import { Link, useLocation } from "react-router-dom";
import PageShell from "../../components/PageShell.jsx";
import { PRODUCT_ROUTES } from "../../navigation/product-navigation.js";
import "./not-found.less";

export default function NotFoundPage() {
  const location = useLocation();

  return (
    <PageShell footer={false}>
      <main className="not-found-page">
        <span className="not-found-mark">SY·ME / 404</span>
        <h1>这个入口还没有接入</h1>
        <p>地址 <code>{location.pathname}</code> 暂无对应页面。可以从统一工作区继续，系统会把你带到正确的功能入口。</p>
        <div className="not-found-actions">
          <Link className="not-found-primary" to={PRODUCT_ROUTES.workspace}>进入统一工作区 →</Link>
          <Link to={PRODUCT_ROUTES.portal}>返回门户</Link>
        </div>
      </main>
    </PageShell>
  );
}
