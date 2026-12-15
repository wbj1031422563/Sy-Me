import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import {
  readAdminConfig,
  writeAdminConfig,
  subscribeAdminConfig,
  isSessionUnlocked,
  verifyAdminPasscode,
} from "../../navigation/admin-config.js";
import { listShowroomEntries } from "../../scenes/showroom-catalog.js";
import { listShowcaseLibrary, setShowcaseEntryPinned } from "../../features/asset-workbench/showcase-library.js";
import { PAGE_THEMES, usePageTheme } from "../../theme/page-themes.js";
import "./admin.less";

const QUALITY_OPTIONS = [
  { id: "auto", label: "自动（推荐）", detail: "按设备性能自动升降档，性能不足时切 L2 低模" },
  { id: "high", label: "固定高质量", detail: "始终完整模型与后期特效，适合演示机" },
  { id: "balanced", label: "固定均衡", detail: "降低像素比保留特效，适合集显办公机" },
  { id: "performance", label: "固定流畅", detail: "L2 低模 + 关闭阴影特效，适合老设备与多开" },
];

const THEME_OPTIONS = [
  { id: "__builtin", label: "跟随内置默认", detail: "使用 page-themes.js 里的站点默认" },
  ...PAGE_THEMES.map((theme) => ({ id: theme.id, label: theme.label, detail: theme.description })),
];

/** 重资产清单：public/ 下对首屏与带宽有影响的大目录/大文件（KB 级以下不列） */
const HEAVY_ASSETS = [
  { path: "/model/harvester-web（L1 高模，junction）", size: "470 MB", note: "收获机分件原始档，仅在画质高质量档或无 L2 时加载" },
  { path: "/model/harvester-web-l2（L2 低模，junction）", size: "149 MB", note: "压缩低模，性能档自动切换目标" },
  { path: "/model/harvester-parts（CAD 原始档，junction）", size: "2.0 GB", note: "工作台/装配原始档，展厅展示不直接加载" },
  { path: "/model/街道.glb + 街景.glb", size: "13 MB", note: "赛博地图 Demo 专用，停用该条目后仅按需加载" },
  { path: "/model/汽车.glb + low_poly_cars_pack.glb", size: "4 MB", note: "汽车展厅 Demo 专用，停用该条目后仅按需加载" },
  { path: "/envMap", size: "13 MB", note: "环境贴图，展厅加载时拉取" },
  { path: "/texture", size: "8.5 MB", note: "通用贴图" },
  { path: "/img", size: "3.3 MB", note: "页面图片与目录封面" },
  { path: "/chinaTrain.json", size: "1.9 MB", note: "赛博地图交通数据" },
];

/** manifest 扫描结果没有消费方信息，这里按路径补齐展示 */
const ASSET_CONSUMERS = {
  "/model": "收获机展厅/汽车展厅/赛博地图按需加载",
  "/envMap": "环境贴图，展厅加载时拉取",
  "/texture": "通用贴图",
  "/img": "页面图片与目录封面",
  "/chinaTrain.json": "赛博地图交通数据",
  "/draco": "GLB 解码器（Draco 压缩）",
};

function formatDate(value) {
  if (!value) return "尚未保存";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "时间未知" : date.toLocaleString("zh-CN");
}

function AdminSection({ index, title, kicker, detail, children }) {
  return (
    <section className="studio-admin-section">
      <div className="studio-section-heading">
        <div>
          <span className="studio-section-kicker">{kicker}</span>
          <h3><i>{index}</i>{title}</h3>
        </div>
        <p>{detail}</p>
      </div>
      {children}
    </section>
  );
}

export default function AdminPage() {
  const config = useSyncExternalStore(subscribeAdminConfig, readAdminConfig, readAdminConfig);
  const { themeId, setThemeId } = usePageTheme();
  const entries = useMemo(() => listShowroomEntries(), []);
  const [savedFlash, setSavedFlash] = useState("");
  // 探测服务端基线是否在站点上存在（仅展示状态，合并逻辑在 loadAdminBaseline）
  const [baselineActive, setBaselineActive] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/admin-config.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((raw) => { if (alive && raw && typeof raw === "object") setBaselineActive(true); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  // 本地方案（工作台导出）：钉选进目录的能力；savedFlash 充当"钉选操作刚发生"的信号触发重读
  // eslint-disable-next-line react-hooks/exhaustive-deps -- listShowcaseLibrary 读 localStorage，无响应式来源
  const localPlans = useMemo(() => listShowcaseLibrary(), [savedFlash]);
  // 构建时扫描的重资产清单（vite buildStart 生成）；失败退回手写 HEAVY_ASSETS
  const [scannedAssets, setScannedAssets] = useState(null);
  useEffect(() => {
    let alive = true;
    fetch("/heavy-assets.manifest.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (alive && data && Array.isArray(data.assets) && data.assets.length) setScannedAssets(data);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const togglePinned = (id, pinned) => {
    setShowcaseEntryPinned(id, pinned);
    setSavedFlash(pinned ? "已钉选进展厅目录" : "已移出展厅目录");
    window.setTimeout(() => setSavedFlash(""), 1800);
  };

  const update = (patch, flash = "已保存") => {
    writeAdminConfig(patch);
    setSavedFlash(flash);
    window.setTimeout(() => setSavedFlash(""), 1800);
  };

  const toggleEntry = (id) => {
    const next = config.disabledEntries.includes(id)
      ? config.disabledEntries.filter((item) => item !== id)
      : [...config.disabledEntries, id];
    update({ disabledEntries: next });
  };

  const enabledCount = entries.length - config.disabledEntries.length;

  // 口令门禁：基线声明 adminPasscode 且本会话未解锁时，只渲染解锁表单。
  // 等一拍再判定：loadAdminBaseline 是异步的，直接同步判定会在基线未到时放行。
  const [unlocked, setUnlocked] = useState(isSessionUnlocked());
  const [passcodeInput, setPasscodeInput] = useState("");
  const [passcodeError, setPasscodeError] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setUnlocked(isSessionUnlocked()), 600);
    return () => window.clearTimeout(timer);
  }, []);

  if (!unlocked) {
    const submit = (event) => {
      event.preventDefault();
      if (verifyAdminPasscode(passcodeInput)) {
        setUnlocked(true);
        setPasscodeError("");
      } else {
        setPasscodeError("口令不正确，请重试");
      }
    };
    return (
      <div className="studio-admin-page">
        <form className="studio-admin-gate" onSubmit={submit}>
          <span className="studio-section-kicker">ADMIN CONSOLE</span>
          <h2>管理中枢已锁定</h2>
          <p>本站点的管理功能设置了访问口令。输入口令解锁，本会话内只需输入一次。</p>
          <input
            type="password"
            value={passcodeInput}
            onChange={(event) => { setPasscodeInput(event.target.value); setPasscodeError(""); }}
            placeholder="管理口令"
            autoFocus
            aria-label="管理口令"
          />
          {passcodeError && <small role="alert">{passcodeError}</small>}
          <button type="submit">解锁</button>
          <Link to="/" className="studio-admin-gate-back">返回门户首页</Link>
        </form>
      </div>
    );
  }

  return (
    <div className="studio-admin-page">
      <section className="studio-diagnostics-hero">
        <div>
          <span className="studio-section-kicker">ADMIN CONSOLE</span>
          <h2>管理中枢</h2>
          <p>站点级默认值与目录启停的统一入口：改动立即生效并写入本机，交付机上设置一次即可。</p>
        </div>
        <div className={`studio-diagnostics-health is-${config.disabledEntries.length ? "attention" : "ready"}`}>
          <small>CATALOG STATUS</small>
          <strong>{enabledCount}/{entries.length} 启用</strong>
          <span>{savedFlash || (config.disabledEntries.length ? `${config.disabledEntries.length} 个条目已停用` : "全部条目启用")}</span>
        </div>
      </section>

      <AdminSection
        index="01"
        kicker="SHOWROOM CATALOG"
        title="展厅条目启停"
        detail="停用后条目从首页目录、场景库与 /viewer 路由同时消失，重资产 Demo 不会再被加载。"
      >
        <div className="studio-admin-entry-list">
          {entries.map((entry) => {
            const disabled = config.disabledEntries.includes(entry.id);
            return (
              <article key={entry.id} className={`studio-admin-entry is-${disabled ? "off" : "on"}`}>
                <div className="studio-admin-entry-copy">
                  <strong>{entry.title}</strong>
                  <small>{entry.subtitle}</small>
                  <span className="studio-admin-entry-meta">
                    {entry.route} · {entry.category || "未分类"}
                  </span>
                </div>
                <button
                  type="button"
                  className={`studio-admin-switch is-${disabled ? "off" : "on"}`}
                  onClick={() => toggleEntry(entry.id)}
                  aria-pressed={disabled}
                >
                  {disabled ? "已停用" : "启用中"}
                </button>
              </article>
            );
          })}
        </div>
      </AdminSection>

      <AdminSection
        index="02"
        kicker="SITE DEFAULTS"
        title="默认页面主题"
        detail="新访客与未自选主题的设备看到的站点主题；已手动选过主题的浏览器不受影响。"
      >
        <div className="studio-admin-option-grid">
          {THEME_OPTIONS.map((option) => {
            const active = option.id === "__builtin"
              ? config.defaultThemeId === null
              : config.defaultThemeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                className={`studio-admin-option is-${active ? "on" : "off"}`}
                onClick={() => {
                  if (option.id === "__builtin") {
                    update({ defaultThemeId: null }, "已恢复内置默认");
                  } else {
                    update({ defaultThemeId: option.id }, `默认主题已设为「${option.label}」`);
                    // 管理员通常希望本机立即看到效果
                    if (themeId !== option.id) setThemeId(option.id);
                  }
                }}
              >
                <strong>{option.label}</strong>
                <small>{option.detail}</small>
              </button>
            );
          })}
        </div>
      </AdminSection>

      <AdminSection
        index="03"
        kicker="RENDER QUALITY"
        title="默认画质与模型档位"
        detail="控制展厅加载 L1 高模还是 L2 低模；固定档会覆盖场景内置的自动策略。"
      >
        <div className="studio-admin-option-grid">
          {QUALITY_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`studio-admin-option is-${config.defaultQualityTier === option.id ? "on" : "off"}`}
              onClick={() => update({ defaultQualityTier: option.id }, `画质策略已设为「${option.label}」`)}
            >
              <strong>{option.label}</strong>
              <small>{option.detail}</small>
            </button>
          ))}
        </div>
        <label className="studio-admin-checkbox">
          <input
            type="checkbox"
            checked={config.disableAdaptiveLod}
            onChange={(event) => update(
              { disableAdaptiveLod: event.target.checked },
              event.target.checked ? "已锁定原始模型（禁用 L2）" : "已允许 L2 低模切换"
            )}
          />
          <span>禁用 L2 低模自动切换（展示原始高模，演示机画质优先时勾选）</span>
        </label>
      </AdminSection>

      <AdminSection
        index="04"
        kicker="ASSET BUDGET"
        title="重资产清单"
        detail="public/ 下体量大头与消费方。标记「Demo 专用」的目录在对应条目停用后不会被加载。"
      >
        <div className="studio-admin-asset-table" role="table">
          {(scannedAssets?.assets || HEAVY_ASSETS).map((asset) => (
            <div key={asset.path} className="studio-admin-asset-row" role="row">
              <code role="cell">{asset.path}</code>
              <strong role="cell">{asset.size}</strong>
              <small role="cell">
                {asset.note || ""}
                {!asset.note && ASSET_CONSUMERS[asset.path] ? ` · ${ASSET_CONSUMERS[asset.path]}` : ""}
              </small>
            </div>
          ))}
        </div>
        {scannedAssets && (
          <small className="studio-admin-asset-source">
            构建时扫描生成（public/heavy-assets.manifest.json，生成于 {formatDate(scannedAssets.generatedAt)}）
          </small>
        )}
      </AdminSection>

      <AdminSection
        index="05"
        kicker="LOCAL PLANS"
        title="本地方案目录"
        detail="资产工作台导出的展厅方案。钉选后出现在首页目录与场景库，作为常驻条目，可随 01 分区统一停用。"
      >
        {localPlans.length === 0 ? (
          <div className="studio-admin-empty">暂无工作台导出的本地方案。</div>
        ) : (
          <div className="studio-admin-entry-list">
            {localPlans.map((plan) => (
              <article key={plan.id} className={`studio-admin-entry is-${plan.pinned ? "on" : "off"}`}>
                <div className="studio-admin-entry-copy">
                  <strong>{plan.title}</strong>
                  <span className="studio-admin-entry-meta">
                    /viewer/{plan.id} · 保存于 {formatDate(plan.savedAt)}
                  </span>
                </div>
                <button
                  type="button"
                  className={`studio-admin-switch is-${plan.pinned ? "on" : "off"}`}
                  onClick={() => togglePinned(plan.id, !plan.pinned)}
                  aria-pressed={plan.pinned}
                >
                  {plan.pinned ? "已钉选" : "未钉选"}
                </button>
              </article>
            ))}
          </div>
        )}
      </AdminSection>

      <div className="studio-admin-footer">
        <span>
          最近保存 {formatDate(config.updatedAt)} · 配置保存在本机浏览器（sy-me.admin-config.v1）
          · 服务端基线 public/admin-config.json{baselineActive ? " 已合并生效" : " 未检测到（或与本机一致）"}
        </span>
        <Link to="/studio/diagnostics">打开诊断中心</Link>
      </div>
    </div>
  );
}
