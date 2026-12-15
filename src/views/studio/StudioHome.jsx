import { Link } from "react-router-dom";
import { VISUAL_PRESETS } from "../../features/asset-workbench/visual-presets.js";
import { listShowroomEntries } from "../../scenes/showroom-catalog.js";
import { listShowcaseLibrary } from "../../features/asset-workbench/showcase-library.js";
import { filterEnabledEntries, readAdminConfig } from "../../navigation/admin-config.js";
import { PRODUCT_ROUTES } from "../../navigation/product-navigation.js";

function buildStudioStats() {
  const catalog = filterEnabledEntries(listShowroomEntries(), readAdminConfig());
  const localShowcases = listShowcaseLibrary();
  return [
    { label: "展厅条目", value: String(catalog.length).padStart(2, "0"), hint: "当前启用" },
    { label: "本地方案", value: String(localShowcases.length).padStart(2, "0"), hint: "浏览器已保存" },
    { label: "视觉预设", value: String(VISUAL_PRESETS.length).padStart(2, "0"), hint: "可直接应用" },
    { label: "Schema", value: "v2", hint: "迁移已启用" },
  ];
}

export default function StudioHome() {
  const stats = buildStudioStats();

  return (
    <div className="studio-home">
      <section className="studio-hero-panel">
        <div className="studio-hero-copy">
          <span className="studio-section-kicker">AGRI·VISTA SHOWROOM / 2026</span>
          <h2>从模型资产，<br /><em>走向产品展厅。</em></h2>
          <p>先从主推展厅开始；需要替换模型、调整装配或保存方案时，再进入资产工作台。</p>
          <div className="studio-hero-actions">
            <Link className="studio-primary-action" to={PRODUCT_ROUTES.showroom}>打开收获机展厅 <span>→</span></Link>
            <Link className="studio-secondary-action" to={PRODUCT_ROUTES.workbench}>打开资产工作台</Link>
          </div>
        </div>
        <div className="studio-hero-visual" aria-hidden="true">
          <div className="studio-radar-ring ring-one" />
          <div className="studio-radar-ring ring-two" />
          <div className="studio-radar-line line-horizontal" />
          <div className="studio-radar-line line-vertical" />
          <div className="studio-radar-core"><span>机</span></div>
          <small>SCENE<br />GRAPH</small>
        </div>
      </section>

      <section className="studio-stat-row" aria-label="工作区概览">
        {stats.map((item) => (
          <div key={item.label}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <small>{item.hint}</small>
          </div>
        ))}
      </section>

    </div>
  );
}
