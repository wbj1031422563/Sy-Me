import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import SceneViewer from "../../viewer/SceneViewer.jsx";
import { inspectAssetFile } from "../../features/asset-workbench/asset-inspector.js";
import {
  applyHarvesterMeshDetail,
  createHarvesterAssemblyScene,
  createHarvesterScene,
  createHarvesterThemeScene,
  HARVESTER_ASSEMBLY_GROUND_OFFSET,
  HARVESTER_ASSEMBLY_MODES,
  HARVESTER_MODEL_PLACEHOLDER,
  listHarvesterParts,
  probeHarvesterPartsAvailable,
  probeHarvesterPartsWebAvailable,
  probeHarvesterPartsWebL2Available,
  summarizeHarvesterParts,
} from "../../scenes/presets/harvester-preset.js";
import {
  HARVESTER_OPERATION_FLOWS,
  HARVESTER_PART_DETAILS,
} from "../../scenes/presets/harvester-showcase-data.js";
import {
  HARVESTER_PARTS_WEB_BASE,
  HARVESTER_PARTS_WEB_L2_BASE,
} from "../../scenes/presets/harvester-parts.js";
import {
  COLOR_GRADE_PRESETS,
  PARTICLE_PRESETS,
  QUALITY_PRESETS,
  VISUAL_PRESETS,
  findPreset,
} from "../../features/asset-workbench/visual-presets.js";
import { usePageTheme } from "../../theme/page-themes.js";
import {
  PRODUCT_STUDIO_SKIN,
  SHOWROOM_SKINS,
  applyShowroomSkin,
} from "../../features/showroom-props/showroom-skins.js";
import {
  STAGE_SURFACE_PRESETS,
  applyStageSurface,
  applyCustomStageSurface,
} from "../../features/showroom-props/stage-surface-presets.js";
import {
  HARVESTER_VISIBILITY_PRESETS,
  applyHarvesterVisibilityPreset,
} from "../../scenes/presets/harvester-visibility.js";
import { downloadShowcasePack } from "../../features/asset-workbench/showcase-pack.js";
import { buildShowroomGuide } from "../../features/showroom-props/showroom-guide.js";
import { resolveShowroomPart } from "../../features/showroom-props/showroom-parts.js";
import { rememberWorkspaceSession } from "../../navigation/workspace-session.js";
import { PRODUCT_ROUTES } from "../../navigation/product-navigation.js";
import {
  clearShowroomPreferences,
  readShowroomPreferences,
  writeShowroomPreferences,
} from "../../navigation/showroom-preferences.js";
import ShowroomGuide from "./ShowroomGuide.jsx";
import ShowroomPartPanel from "./ShowroomPartPanel.jsx";
import "./harvester-page.less";

const DEMO_MODEL_URL = "/model/汽车.glb";
/** 默认整机装配（含割台）；可切「精简整机」跳过 637MB 割台以加快加载 */
const DEFAULT_ASSEMBLY_MODE = "full";
/** 多模型本地加载默认按 CAD 原坐标装配；可选并排对比 */
const LOCAL_LAYOUT_ASSEMBLE = "assemble";
const LOCAL_LAYOUT_SIDE_BY_SIDE = "sideBySide";
const LOCAL_LAYOUT_SPACING = 3.4;

/** 多件装配后的共享构图（CAD 坐标；镜头 Y 由运行时自适应贴地补偿） */
const LOCAL_ASSEMBLY_SHOTS = [
  {
    id: "hero",
    label: "主视觉",
    position: [14, 5, 16],
    target: [2.2, 1.2, -0.4],
    durationMs: 1600,
  },
  {
    id: "front",
    label: "正前",
    position: [-8, 2.5, 10],
    target: [-1.5, 1.2, 0.2],
    durationMs: 1400,
  },
  {
    id: "side",
    label: "侧视",
    position: [3, 3, 18],
    target: [2.2, 1.4, -0.4],
    durationMs: 1400,
  },
  {
    id: "top",
    label: "俯视",
    position: [3, 20, 6],
    target: [2.2, 0.5, -0.5],
    durationMs: 1600,
  },
];

function buildWorkspaceScene(
  assemblyMode,
  partsAvailable,
  showroomSkin = PRODUCT_STUDIO_SKIN,
  partsWebAvailable = false,
  partsL2Available = false
) {
  if (partsAvailable && assemblyMode !== "header") {
    return createHarvesterAssemblyScene({
      mode: assemblyMode,
      machineEnabled: false,
      showroomSkin,
      partsBase: partsWebAvailable ? HARVESTER_PARTS_WEB_BASE : undefined,
      partsL2Base: partsL2Available ? HARVESTER_PARTS_WEB_L2_BASE : undefined,
    });
  }
  const headerScene = createHarvesterScene({
    modelUrl: HARVESTER_MODEL_PLACEHOLDER,
    modelLabel: "谷物割台",
    title: "收获机 · 割台展示",
    machineEnabled: false,
  });
  return applyShowroomSkin({
    ...headerScene,
    partDetails: HARVESTER_PART_DETAILS
      .filter((part) => part.id === "header")
      .map((part) => ({ ...part, modelIds: [headerScene.models[0].id, ...part.modelIds] })),
    operationFlows: HARVESTER_OPERATION_FLOWS,
    defaultVariant: "original",
    shots: headerScene.shots.filter(({ id }) => ["hero", "front", "header-close", "side", "top"].includes(id)),
    hotspots: headerScene.hotspots
      .filter(({ id }) => id === "header")
      .map((spot) => ({ ...spot, modelId: headerScene.models[0].id })),
  }, showroomSkin);
}

function describeAssemblyMode(assemblyMode, partsAvailable) {
  if (!partsAvailable || assemblyMode === "header") {
    return "雷沃收获机 · 仅割台";
  }
  const parts = listHarvesterParts(assemblyMode);
  const summary = summarizeHarvesterParts(parts);
  const modeLabel = HARVESTER_ASSEMBLY_MODES[assemblyMode]?.label || "整机装配";
  return `${modeLabel} · ${summary.count} 件`;
}

function applyVisualPreset(scene, preset) {
  const quality = findPreset(QUALITY_PRESETS, preset.quality);
  const particles = findPreset(PARTICLE_PRESETS, preset.particles);
  const colorGrade = findPreset(COLOR_GRADE_PRESETS, preset.colorGrade);
  const themed = createHarvesterThemeScene(scene, preset.theme);
  const qualityEffects = quality.config.effects || {};
  return {
    ...themed,
    visualPreset: preset.id,
    defaultVariant: preset.variant,
    renderer: { ...themed.renderer, ...quality.config.renderer },
    camera: {
      ...themed.camera,
      defaultShot: themed.shots.some(({ id }) => id === preset.shot) ? preset.shot : themed.camera.defaultShot,
    },
    effects: {
      ...themed.effects,
      ...qualityEffects,
      bloom: { ...themed.effects?.bloom, ...qualityEffects.bloom },
      vignette: { ...themed.effects?.vignette, ...qualityEffects.vignette },
      noise: { ...themed.effects?.noise, ...qualityEffects.noise },
    },
    particles: { ...themed.particles, ...particles.config },
    colorGrade: { ...themed.colorGrade, ...colorGrade.config },
  };
}

function createGenericShowcaseScene(options) {
  const scene = createHarvesterScene({ ...options, machineEnabled: false });
  const overviewShots = ["hero", "front", "side", "top"];
  return {
    ...scene,
    defaultVariant: "original",
    camera: {
      ...scene.camera,
      // 本地 / 示例模型尺寸不固定，首次完成加载后交给 Viewer 自动收入镜头。
      // 后续仍由用户选择镜头或手动拖拽，不重复抢控制权。
      autoFrameOnLoad: true,
    },
    shots: scene.shots.filter(({ id }) => overviewShots.includes(id)),
    hotspots: [],
  };
}

/**
 * 本地多选场景。
 * - assemble（默认）：各件 identity + autoFrame=false，保留 GLB 内嵌 CAD 世界坐标并自动拼装
 * - sideBySide：沿 X 轴并排，便于无关模型对比（会破坏同坐标系装配）
 */
function createLocalShowcaseScene(files, urls, { layout = LOCAL_LAYOUT_ASSEMBLE } = {}) {
  const firstFile = files[0];
  const isMulti = files.length > 1;
  const assembleInPlace = !isMulti || layout === LOCAL_LAYOUT_ASSEMBLE;
  const baseScene = createGenericShowcaseScene({
    modelUrl: urls[0],
    modelLabel: firstFile.name.replace(/\.(glb|gltf)$/i, ""),
    title: isMulti
      ? (assembleInPlace ? `多件装配 · ${files.length} 个模型` : `并排对比 · ${files.length} 个模型`)
      : "模型展台",
  });
  const offset = (files.length - 1) / 2;
  const crispRenderer = {
    ...(baseScene.renderer || {}),
    dpr: [1, 1.25],
    antialias: false,
    textureAnisotropy: 4,
  };
  const crispEffects = {
    ...(baseScene.effects || {}),
    enabled: true,
    smaa: { enabled: true },
  };
  const models = files.map((file, index) => ({
    ...baseScene.models[0],
    id: `showcase-local-${index + 1}`,
    label: file.name.replace(/\.(glb|gltf)$/i, ""),
    url: urls[index],
    // 装配：CAD 重合（Y=0），运行时按轮底自适应贴地；并排：沿 X 散开
    position: assembleInPlace
      ? [0, 0, 0]
      : [(index - offset) * LOCAL_LAYOUT_SPACING, 0, 0],
    rotation: [0, 0, 0],
    scale: 1,
    variantTarget: index === 0,
    assetSource: "local",
    assetFormat: file.name.toLowerCase().endsWith(".gltf") ? "gltf" : "glb",
    // 多件装配必须关闭：autoFrame 会把每个分件独立挪到原点，破坏 CAD 重合；单件仍可落地便于预览
    autoFrame: isMulti ? !assembleInPlace : true,
    reveal: isMulti && assembleInPlace ? false : undefined,
    parentId: null,
    assemblyId: assembleInPlace && isMulti ? "local-assembly" : null,
  }));

  if (assembleInPlace && isMulti) {
    return {
      ...baseScene,
      id: "local-showcase-assembly",
      models,
      renderer: crispRenderer,
      effects: crispEffects,
      localLayout: LOCAL_LAYOUT_ASSEMBLE,
      assemblyMeta: {
        transformSource: "embedded-glb-world",
        adaptiveGround: true,
        groundY: 0,
        showBounds: true,
        groundOffset: [...HARVESTER_ASSEMBLY_GROUND_OFFSET],
        partCount: files.length,
        note: "CAD-coincident parts; runtime adaptive ground lift from wheel bottoms.",
      },
      camera: {
        ...baseScene.camera,
        defaultShot: "hero",
      },
      shots: LOCAL_ASSEMBLY_SHOTS,
    };
  }

  return {
    ...baseScene,
    models,
    renderer: crispRenderer,
    effects: crispEffects,
    localLayout: isMulti ? LOCAL_LAYOUT_SIDE_BY_SIDE : undefined,
  };
}

function withTwinMode(scene, enabled) {
  if (!scene) return scene;
  return {
    ...scene,
    machine: {
      ...(scene.machine || {}),
      enabled: Boolean(enabled),
      label: scene.machine?.label || "收获机状态",
    },
  };
}

function ShowcaseLanding({ inputRef, status, message, onChoose, onFileChange, onDemo }) {
  return (
    <main className="harvester-showcase-landing">
      <input ref={inputRef} hidden type="file" accept=".glb,.gltf" multiple onChange={onFileChange} />
      <div className="harvester-showcase-landing-mark">SY·ME</div>
      <span className="studio-section-kicker">MODEL SHOWROOM / HARVESTER</span>
      <h1>收获机产品展厅</h1>
      <p>
        电影感镜头、热点讲解与一键巡演。可直接进入工作区模型，或选择本地 GLB / 示例资产完成演示。
        一次多选分件时，将按各模型原坐标自动装配。
      </p>
      {status === "checking" && <div className="harvester-showcase-message">正在检查工作区模型…</div>}
      {status !== "checking" && (
        <div className="harvester-showcase-landing-actions">
          <button type="button" className="harvester-showcase-primary" onClick={onChoose}>
            选择本地模型进入展厅
          </button>
          <button type="button" className="harvester-showcase-secondary" onClick={onDemo}>
            打开示例展台
          </button>
        </div>
      )}
      {message && <div className="harvester-showcase-error" role="alert">{message}</div>}
      <div className="harvester-showcase-landing-links">
        <Link to={PRODUCT_ROUTES.portal}>返回门户</Link>
      </div>
      <small>支持单模型与多模型多选（按原坐标自动装配）；文件只在当前浏览器会话中使用，不会上传。</small>
    </main>
  );
}

function formatLoadStatus(loadStatus, assemblyMode) {
  if (!loadStatus?.total) return "";
  const { loaded, total, failed = [], pending = 0 } = loadStatus;
  if (failed.length) {
    const names = failed.map((item) => item.label).join("、");
    return `已加载 ${loaded}/${total}，失败：${names}`;
  }
  if (pending > 0) return loaded > 0
    ? `正在补齐部件 ${loaded}/${total}`
    : `正在准备首批模型 0/${total}`;
  if (assemblyMode === "core") {
    return `已加载 ${loaded}/${total}（精简整机，不含割台；切「整机装配」可加载全部 23 件）`;
  }
  return `已加载 ${loaded}/${total}`;
}

function formatMetric(value) {
  if (!Number.isFinite(value)) return "--";
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return String(Math.round(value));
}

function formatQualityTier(tier) {
  return {
    high: "高质量",
    balanced: "平衡",
    performance: "性能优先",
  }[tier] || "自动";
}

function ShowroomChrome({
  inputRef,
  assetLabel,
  scene,
  guide,
  activePresetId,
  activeShotId,
  autoPlay,
  twinMode,
  message,
  loadStatus,
  performance,
  partsAvailable,
  assemblyMode,
  showroomSkin,
  stageSurface,
  visibilityPreset,
  localMultiSelect,
  localLayout,
  showBounds,
  sideOpen,
  onSideToggle,
  railOpen,
  onRailToggle,
  alignLabel,
  onAssemblyMode,
  onShowroomSkin,
  onStageSurface,
  onCustomStageSurface,
  onVisibilityPreset,
  onMeshDetail,
  onLocalLayout,
  onShowBounds,
  onChoose,
  onDemo,
  onPreset,
  onShot,
  onTour,
  onVariant,
  onTwinMode,
  onResetView,
  hasSavedShowroomPreferences,
  onClearShowroomPreferences,
  onExportPack,
  onFitModels,
  selectedPart,
  onPartFocus,
  onPartClose,
}) {
  const variants = scene?.materialVariants || [];
  const assemblyModes = Object.values(HARVESTER_ASSEMBLY_MODES);
  const loadStatusText = formatLoadStatus(loadStatus, scene?.assemblyMode);
  const meshDetail = scene?.assemblyMeta?.meshDetail || "standard";
  const hasMeshAlternatives = scene?.models?.some((model) => model.lodL1Url && model.lodL2Url);
  const floor = scene?.extensions?.find((item) => item.type === "showroom-floor");

  return (
    <div className="harvester-showroom-chrome">
      <input ref={inputRef} hidden type="file" accept=".glb,.gltf" multiple onChange={onChoose} />

      <button
        type="button"
        className={`harvester-showroom-drawer-toggle${sideOpen ? " is-open" : ""}`}
        title={sideOpen ? "收起控制台" : "展开控制台"}
        aria-expanded={sideOpen}
        onClick={() => onSideToggle?.(!sideOpen)}
      >
        <span className="harvester-showroom-drawer-toggle-icon" aria-hidden="true" />
        <em>{sideOpen ? "收起" : "控制台"}</em>
      </button>

      <header className="harvester-showroom-brand">
        <div>
          <span className="harvester-showroom-brand-mark">SY·ME</span>
          <strong>{scene?.title || "收获机展厅"}</strong>
          <small>{assetLabel}{hasMeshAlternatives ? meshDetail === "light" ? " · 轻量网格" : " · 标准网格" : ""}</small>
          {loadStatusText && (
            <small
              className={`harvester-showroom-load-status${loadStatus?.failed?.length ? " is-error" : ""}`}
              role="status"
            >
              {loadStatusText}
            </small>
          )}
          {loadStatus?.pending > 0 && loadStatus.total > 1 && (
            <progress
              className="harvester-showroom-load-progress"
              aria-label="模型加载进度"
              value={loadStatus.loaded + loadStatus.failed.length}
              max={loadStatus.total}
            />
          )}
        </div>
      </header>

      <aside className={`harvester-showroom-side${sideOpen ? " is-open" : ""}`}>
        <ShowroomPartPanel part={selectedPart} onFocus={onPartFocus} onClose={onPartClose} />
        <div className="harvester-showroom-control-label">常用操作</div>
        <div className="harvester-showroom-panel harvester-showroom-panel-actions">
          <div className="harvester-showroom-panel-body harvester-showroom-quick-actions">
            <button type="button" className="harvester-showroom-primary-action" onClick={onResetView}>
              回到主视觉
            </button>
            <button type="button" className={twinMode ? "is-active" : ""} onClick={() => onTwinMode(!twinMode)}>
              {twinMode ? "退出主体状态" : "主体状态"}
            </button>
            <button type="button" className="harvester-showroom-fit" onClick={onFitModels} disabled={!loadStatus?.loaded}>
              适配模型
            </button>
          </div>
        </div>
        <details className="harvester-showroom-panel harvester-showroom-runtime-panel">
          <summary>运行状态</summary>
          <div className="harvester-showroom-panel-body">
            {performance && (
              <div className="harvester-showroom-runtime-grid" role="status" aria-label="实时渲染状态">
                <span><b>{performance.fps ?? "--"}</b><small>FPS</small></span>
                <span><b>{formatMetric(performance.calls)}</b><small>Draw</small></span>
                <span><b>{formatMetric(performance.triangles)}</b><small>Tri</small></span>
              </div>
            )}
            {performance && (
              <div className="harvester-showroom-runtime-detail" aria-label="渲染资源统计">
                <span>Draw 峰值<b>{formatMetric(performance.callsPeak)}</b></span>
                <span>三角面峰值<b>{formatMetric(performance.trianglesPeak)}</b></span>
                <span>纹理<b>{formatMetric(performance.textures)}</b></span>
                <span>几何体<b>{formatMetric(performance.geometries)}</b></span>
              </div>
            )}
            {performance && (
              <small className="harvester-showroom-performance" role="status">
                {formatQualityTier(performance.qualityTier)} · {performance.renderInfo?.hardwareLabel || "WebGL 渲染"}
              </small>
            )}
            {performance?.renderInfo?.renderer && (
              <small className="harvester-showroom-renderer" title={performance.renderInfo.renderer}>
                {performance.renderInfo.context || "WebGL"} · {performance.renderInfo.renderer}
              </small>
            )}
            {alignLabel && (
              <small className="harvester-showroom-align-status" role="status">
                {alignLabel}
              </small>
            )}
            {!performance && !alignLabel && !loadStatusText && (
              <small className="harvester-showroom-status">等待渲染数据。</small>
            )}
          </div>
        </details>
        {partsAvailable && (
          <details className="harvester-showroom-panel" open>
            <summary>装配模式</summary>
            <div className="harvester-showroom-panel-body">
              {assemblyModes.map((mode) => (
                <button
                  type="button"
                  key={mode.id}
                  className={assemblyMode === mode.id ? "is-active" : ""}
                  title={mode.description}
                  onClick={() => onAssemblyMode(mode.id)}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </details>
        )}
        <div className="harvester-showroom-control-label">展厅外观</div>
        <details className="harvester-showroom-panel">
          <summary>展厅皮肤</summary>
          <div className="harvester-showroom-panel-body">
            {SHOWROOM_SKINS.map((skin) => (
              <button
                type="button"
                key={skin.id}
                className={showroomSkin === skin.id ? "is-active" : ""}
                aria-pressed={showroomSkin === skin.id}
                title={skin.description}
                onClick={() => onShowroomSkin(skin.id)}
              >
                {skin.label}
              </button>
            ))}
          </div>
        </details>
        <details className="harvester-showroom-panel">
          <summary>背景基面</summary>
          <div className="harvester-showroom-panel-body">
            <div className="harvester-stage-swatches">
              {STAGE_SURFACE_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset.id}
                  className={`harvester-stage-swatch${stageSurface === preset.id ? " is-active" : ""}`}
                  title={`${preset.label}：${preset.description}`}
                  style={{ "--swatch": preset.swatch }}
                  onClick={() => onStageSurface?.(preset.id)}
                >
                  <span className="harvester-stage-swatch-chip" aria-hidden="true" />
                  <em>{preset.label}</em>
                </button>
              ))}
            </div>
            <div className="harvester-stage-custom-colors">
              <label title="环境背景色">
                背景
                <input
                  type="color"
                  value={scene?.environment?.background || "#e6e8eb"}
                  onChange={(event) => onCustomStageSurface?.({ background: event.target.value })}
                />
              </label>
              <label title="无限地面色">
                地面
                <input
                  type="color"
                  value={scene?.ground?.color || "#d9dde2"}
                  onChange={(event) => onCustomStageSurface?.({ groundColor: event.target.value })}
                />
              </label>
              {floor && (
                <label title="圆形地台色">
                  地台
                  <input
                    type="color"
                    value={floor.params?.color || "#f2f4f6"}
                    onChange={(event) => onCustomStageSurface?.({ floorColor: event.target.value })}
                  />
                </label>
              )}
            </div>
          </div>
        </details>
        {scene?.assemblyMeta?.adaptiveGround && (
          <details className="harvester-showroom-panel">
            <summary>坐标边界</summary>
            <div className="harvester-showroom-panel-body">
              <button
                type="button"
                className={showBounds ? "is-active" : ""}
                title="显示实测轮底/整机包围盒与贴地参考线"
                onClick={() => onShowBounds?.(!showBounds)}
              >
                {showBounds ? "隐藏包围盒" : "显示包围盒"}
              </button>
            </div>
          </details>
        )}
        {localMultiSelect && (
          <details className="harvester-showroom-panel" open>
            <summary>多选布局</summary>
            <div className="harvester-showroom-panel-body">
              <button
                type="button"
                className={localLayout === LOCAL_LAYOUT_ASSEMBLE ? "is-active" : ""}
                title="按各 GLB 内嵌世界坐标重合拼装"
                onClick={() => onLocalLayout(LOCAL_LAYOUT_ASSEMBLE)}
              >
                按原坐标装配
              </button>
              <button
                type="button"
                className={localLayout === LOCAL_LAYOUT_SIDE_BY_SIDE ? "is-active" : ""}
                title="沿 X 轴并排，适合无关模型对比"
                onClick={() => onLocalLayout(LOCAL_LAYOUT_SIDE_BY_SIDE)}
              >
                并排对比
              </button>
            </div>
          </details>
        )}
        <details className="harvester-showroom-panel" open={!partsAvailable && !localMultiSelect}>
          <summary>视觉方案</summary>
          <div className="harvester-showroom-panel-body">
            {VISUAL_PRESETS.map((preset) => (
              <button
                type="button"
                key={preset.id}
                className={activePresetId === preset.id ? "is-active" : ""}
                title={preset.description}
                onClick={() => onPreset(preset)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </details>
        <details className="harvester-showroom-panel">
          <summary>材质变体</summary>
          <div className="harvester-showroom-panel-body">
            <div className="harvester-stage-swatches harvester-variant-swatches">
              {variants.map((variant) => (
                <button
                  type="button"
                  key={variant.id}
                  className={`harvester-stage-swatch${scene?.defaultVariant === variant.id ? " is-active" : ""}`}
                  title={variant.description || variant.label}
                  style={{ "--swatch": variant.swatch || variant.color || "#8a97a3" }}
                  onClick={() => onVariant(variant.id)}
                >
                  <span className="harvester-stage-swatch-chip" aria-hidden="true" />
                  <em>{variant.label}</em>
                </button>
              ))}
            </div>
          </div>
        </details>
        {partsAvailable && (
          <>
            <div className="harvester-showroom-control-label">性能与显示</div>
          <details className="harvester-showroom-panel">
            <summary>性能档</summary>
            <div className="harvester-showroom-panel-body">
              {hasMeshAlternatives && (
                <div className="harvester-showroom-mesh-options" role="group" aria-label="模型精度">
                  <button
                    type="button"
                    aria-pressed={meshDetail === "standard"}
                    className={meshDetail === "standard" ? "is-active" : ""}
                    title="使用标准展示网格"
                    onClick={() => onMeshDetail("standard")}
                  >
                    标准网格
                  </button>
                  <button
                    type="button"
                    aria-pressed={meshDetail === "light"}
                    className={meshDetail === "light" ? "is-active" : ""}
                    title="用简化网格替换已有轻量版本的大型部件"
                    onClick={() => onMeshDetail("light")}
                  >
                    轻量网格
                  </button>
                </div>
              )}
              {HARVESTER_VISIBILITY_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset.id}
                  className={visibilityPreset === preset.id ? "is-active" : ""}
                  title={preset.description}
                  onClick={() => onVisibilityPreset(preset.id)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </details>
          </>
        )}
        <div className="harvester-showroom-side-tools">
          <button type="button" onClick={() => inputRef.current?.click()}>替换模型</button>
          <button type="button" onClick={onDemo}>示例资产</button>
          <button type="button" onClick={onExportPack}>导出演示包</button>
          {hasSavedShowroomPreferences && (
            <button type="button" className="is-subtle" onClick={onClearShowroomPreferences}>
              清除展厅记忆
            </button>
          )}
        </div>
        {message && <small className="harvester-showroom-status" role="status">{message}</small>}
      </aside>

      <ShowroomGuide
        guide={guide}
        activeShotId={activeShotId}
        autoPlay={autoPlay}
        onShot={onShot}
        onTour={onTour}
        open={railOpen}
        onOpenChange={onRailToggle}
      />
    </div>
  );
}

export default function HarvesterPage() {
  const inputRef = useRef(null);
  const localUrlsRef = useRef([]);
  const localFilesRef = useRef([]);
  const localLoadRequestRef = useRef(0);
  const runtimeRef = useRef(null);
  const sceneApiRef = useRef(null);
  const [savedShowroomPreferences, setSavedShowroomPreferences] = useState(() => readShowroomPreferences());
  const initialShowroomPreferencesRef = useRef(null);
  if (!initialShowroomPreferencesRef.current) {
    initialShowroomPreferencesRef.current = savedShowroomPreferences;
  }
  const { themeId, setThemeId } = usePageTheme();
  const [assetStatus, setAssetStatus] = useState("checking");
  const [scene, setScene] = useState(null);
  const [assetLabel, setAssetLabel] = useState("工作区模型");
  const [message, setMessage] = useState("");
  const [activePresetId, setActivePresetId] = useState(() => (
    VISUAL_PRESETS.some((preset) => preset.id === savedShowroomPreferences.visualPreset)
      ? savedShowroomPreferences.visualPreset
      : "custom"
  ));
  const [twinMode, setTwinMode] = useState(false);
  const [partsAvailable, setPartsAvailable] = useState(false);
  const [partsWebAvailable, setPartsWebAvailable] = useState(false);
  const [partsL2Available, setPartsL2Available] = useState(false);
  const [assemblyMode, setAssemblyMode] = useState(DEFAULT_ASSEMBLY_MODE);
  const [visibilityPreset, setVisibilityPreset] = useState("all");
  const [localLayout, setLocalLayout] = useState(LOCAL_LAYOUT_ASSEMBLE);
  const [localMultiSelect, setLocalMultiSelect] = useState(false);
  const [loadStatus, setLoadStatus] = useState(null);
  const [performance, setPerformance] = useState(null);
  const [selectedPartId, setSelectedPartId] = useState(null);
  const [showBounds, setShowBounds] = useState(false);
  const [sideOpen, setSideOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [alignLabel, setAlignLabel] = useState("");
  const [runtimeVersion, setRuntimeVersion] = useState(0);
  const [runtimeSnapshot, setRuntimeSnapshot] = useState({
    shotId: null,
    autoPlay: false,
    variantId: null,
  });
  const handleModelStatus = useMemo(() => (status) => setLoadStatus(status), []);
  const captureSceneApi = useCallback((api) => {
    sceneApiRef.current = api;
  }, []);
  const preferredShowroomSkin = savedShowroomPreferences.showroomSkin || PRODUCT_STUDIO_SKIN;
  const initialPreferredShowroomSkin = initialShowroomPreferencesRef.current.showroomSkin || PRODUCT_STUDIO_SKIN;
  const initialPreferredStageSurface = initialShowroomPreferencesRef.current.stageSurface;
  const initialPreferredVisualPreset = initialShowroomPreferencesRef.current.visualPreset;
  const initialPreferredShotId = initialShowroomPreferencesRef.current.shotId;
  const showroomSkin = scene?.showroomSkin || preferredShowroomSkin;
  const stageSurface = scene?.stageSurface;
  const hasSavedShowroomPreferences = Boolean(
    savedShowroomPreferences.showroomSkin
      || savedShowroomPreferences.stageSurface
      || savedShowroomPreferences.visualPreset
      || savedShowroomPreferences.shotId
  );

  useEffect(() => {
    if (themeId === "forest") setThemeId("amber");
  }, [themeId, setThemeId]);

  useEffect(() => {
    rememberWorkspaceSession({
      route: "/viewer/harvester",
      label: "收获机展厅",
      detail: "主视觉、热点与镜头巡演",
    });
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const [headerResponse, hasParts, hasPartsWeb, hasPartsL2] = await Promise.all([
        fetch(HARVESTER_MODEL_PLACEHOLDER, { method: "HEAD" }).catch(() => null),
        probeHarvesterPartsAvailable(),
        probeHarvesterPartsWebAvailable(),
        probeHarvesterPartsWebL2Available(),
      ]);
      if (!active) return;

      const contentType = headerResponse?.headers.get("content-type") || "";
      const headerOk = Boolean(headerResponse?.ok && !contentType.includes("text/html"));
      setPartsAvailable(hasParts);
      setPartsWebAvailable(hasPartsWeb);
      setPartsL2Available(hasPartsL2);

      if (!headerOk && !hasParts) {
        setAssetStatus("select");
        return;
      }

      const mode = hasParts ? DEFAULT_ASSEMBLY_MODE : "header";
      setAssemblyMode(mode);
      setVisibilityPreset("all");
      const workspaceScene = buildWorkspaceScene(
        mode,
        hasParts,
        initialPreferredShowroomSkin,
        hasPartsWeb,
        hasPartsL2
      );
      const restoredVisualPreset = VISUAL_PRESETS.find((preset) => preset.id === initialPreferredVisualPreset);
      const themedWorkspaceScene = restoredVisualPreset
        ? applyVisualPreset(workspaceScene, restoredVisualPreset)
        : workspaceScene;
      const restoredWorkspaceScene = initialPreferredStageSurface
        && initialPreferredStageSurface !== "custom"
        ? applyStageSurface(themedWorkspaceScene, initialPreferredStageSurface)
        : themedWorkspaceScene;
      const restoredShotScene = initialPreferredShotId
        && restoredWorkspaceScene.shots?.some((shot) => shot.id === initialPreferredShotId)
        ? {
          ...restoredWorkspaceScene,
          camera: { ...restoredWorkspaceScene.camera, defaultShot: initialPreferredShotId },
        }
        : restoredWorkspaceScene;
      setScene(applyHarvesterVisibilityPreset(
        restoredShotScene,
        "all"
      ));
      setAssetLabel(describeAssemblyMode(mode, hasParts));
      setAssetStatus("ready");
      if (hasParts) {
        const summary = summarizeHarvesterParts(listHarvesterParts(mode));
        setMessage(hasPartsWeb
          ? `使用 ${summary.count} 个网页优化版分件。`
          : `使用 ${summary.count} 个原始分件，约 ${summary.sizeMB} MB。`);
      }
    })();

    return () => {
      localLoadRequestRef.current += 1;
      active = false;
      localUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      localUrlsRef.current = [];
      localFilesRef.current = [];
    };
  }, [initialPreferredShowroomSkin, initialPreferredStageSurface, initialPreferredVisualPreset, initialPreferredShotId]);

  const syncShowroomPreferences = (patch) => {
    writeShowroomPreferences(patch);
    setSavedShowroomPreferences(readShowroomPreferences());
  };

  const clearRememberedVisualPreset = () => {
    syncShowroomPreferences({ visualPreset: null });
  };

  const clearRememberedShot = () => {
    syncShowroomPreferences({ shotId: null });
  };

  const clearLocalSelection = () => {
    localLoadRequestRef.current += 1;
    localUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    localUrlsRef.current = [];
    localFilesRef.current = [];
    setLocalLayout(LOCAL_LAYOUT_ASSEMBLE);
    setLocalMultiSelect(false);
  };

  const applyAssemblyMode = (mode) => {
    clearLocalSelection();
    setSelectedPartId(null);
    setAssemblyMode(mode);
    setLoadStatus(null);
    const skinned = buildWorkspaceScene(mode, partsAvailable, showroomSkin, partsWebAvailable, partsL2Available);
    const withSurface = stageSurface && stageSurface !== "custom"
      ? applyStageSurface(skinned, stageSurface)
      : skinned;
    const next = applyHarvesterVisibilityPreset(
      applyHarvesterMeshDetail(withSurface, scene?.assemblyMeta?.meshDetail),
      visibilityPreset
    );
    setScene(next);
    setAssetLabel(describeAssemblyMode(mode, partsAvailable));
    setTwinMode(false);
    setActivePresetId("custom");
    clearRememberedVisualPreset();
    clearRememberedShot();
    const meta = HARVESTER_ASSEMBLY_MODES[mode];
    setMessage(meta ? `已切换为「${meta.label}」：${meta.description}` : "已切换装配模式。");
  };

  const applyShowroomSkinChoice = (skinId) => {
    const skin = SHOWROOM_SKINS.find((item) => item.id === skinId) || SHOWROOM_SKINS[0];
    setScene((previous) => {
      if (!previous) return previous;
      return applyShowroomSkin({ ...previous, visualPreset: undefined }, skin.id, {
        groundY: previous.ground?.y,
      });
    });
    syncShowroomPreferences({
      showroomSkin: skin.id,
      stageSurface: skin.stageSurface || null,
      visualPreset: null,
    });
    setActivePresetId("custom");
    setMessage(`已应用展厅皮肤「${skin.label}」：${skin.description}`);
  };

  const applyStageSurfaceChoice = (presetId) => {
    setScene((previous) => (previous ? applyStageSurface(previous, presetId) : previous));
    syncShowroomPreferences({ stageSurface: presetId, visualPreset: null });
    setActivePresetId("custom");
    const preset = STAGE_SURFACE_PRESETS.find((item) => item.id === presetId);
    setMessage(preset ? `已切换背景基面「${preset.label}」：${preset.description}` : "已更新背景基面。");
  };

  const applyCustomStageSurfaceChoice = (patch) => {
    setScene((previous) => (previous ? applyCustomStageSurface(previous, patch) : previous));
    syncShowroomPreferences({ stageSurface: null, visualPreset: null });
    setActivePresetId("custom");
    setMessage("已自定义背景 / 地面 / 地台颜色。");
  };

  const applyVisibilityChoice = (presetId) => {
    setVisibilityPreset(presetId);
    setScene((previous) => (previous ? applyHarvesterVisibilityPreset(previous, presetId) : previous));
    const preset = HARVESTER_VISIBILITY_PRESETS.find((item) => item.id === presetId);
    setMessage(preset ? `已切换性能档「${preset.label}」：${preset.description}` : "已更新显隐预设。");
  };

  const applyMeshDetail = (detail) => {
    if (scene?.assemblyMeta?.meshDetail === detail) return;
    setLoadStatus(null);
    setScene((previous) => applyHarvesterMeshDetail(previous, detail));
    setMessage(detail === "light" ? "大型部件正在切换到轻量网格。" : "大型部件正在恢复标准网格。");
  };

  const exportDemoPack = () => {
    if (!scene) return;
    const pack = downloadShowcasePack(scene, {
      title: scene.title || "收获机展厅演示包",
      note: `skin=${showroomSkin}; stage=${stageSurface}; preset=${activePresetId}; shot=${runtimeSnapshot.shotId || scene.camera?.defaultShot}; visibility=${visibilityPreset}; assembly=${assemblyMode}`,
    });
    setMessage(`已下载演示包「${pack.title}」（含场景 JSON 与元信息）。`);
  };

  const clearAppearancePreferences = () => {
    clearShowroomPreferences();
    setSavedShowroomPreferences({});
    setScene((previous) => {
      if (!previous) return previous;
      const productStudioScene = applyShowroomSkin({ ...previous, visualPreset: undefined }, PRODUCT_STUDIO_SKIN, {
        groundY: previous.ground?.y,
      });
      return applyStageSurface(productStudioScene, "soft-grey");
    });
    setActivePresetId("custom");
    setMessage("已清除外观记忆，恢复产品影棚默认。");
  };

  const applyLocalLayout = (layout) => {
    const files = localFilesRef.current;
    const urls = localUrlsRef.current;
    if (files.length < 2 || urls.length < 2) return;
    setLocalLayout(layout);
    const next = createLocalShowcaseScene(files, urls, { layout });
    setScene((previous) => ({
      ...previous,
      id: next.id,
      title: next.title,
      models: next.models,
      shots: next.shots,
      camera: next.camera,
      localLayout: next.localLayout,
      assemblyMeta: next.assemblyMeta,
    }));
    setSelectedPartId(null);
    setTwinMode(false);
    setMessage(
      layout === LOCAL_LAYOUT_ASSEMBLE
        ? `已按原坐标自动装配 ${files.length} 个模型（关闭逐件落地）。`
        : `已切换为并排对比：${files.length} 个模型沿 X 轴展开。`
    );
  };

  const liveScene = useMemo(() => {
    const twin = withTwinMode(scene, twinMode);
    if (!twin?.assemblyMeta) return twin;
    return {
      ...twin,
      assemblyMeta: {
        ...twin.assemblyMeta,
        showBounds,
      },
    };
  }, [scene, twinMode, showBounds]);
  const selectedPart = useMemo(
    () => resolveShowroomPart({ partId: selectedPartId }, liveScene?.partDetails),
    [liveScene, selectedPartId]
  );
  const guide = useMemo(() => buildShowroomGuide(liveScene, loadStatus), [liveScene, loadStatus]);

  const resetShowroomView = () => {
    const defaultShotId = liveScene?.camera?.defaultShot;
    const shotId = guide.playableIds.includes(defaultShotId)
      ? defaultShotId
      : guide.playableIds[0];
    if (!shotId) return;
    syncShowroomPreferences({ shotId });
    runtimeRef.current?.dispatch({ type: "autoplay/set", payload: { value: false } });
    runtimeRef.current?.dispatch({ type: "shot/set", payload: { id: shotId } });
    setSelectedPartId(null);
    setMessage("已回到主视觉。可继续拖拽调整镜头。");
  };

  const chooseLocalModels = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    const requestId = localLoadRequestRef.current + 1;
    localLoadRequestRef.current = requestId;
    setAssetStatus("loading");
    setMessage(`正在检查 ${files.length} 个模型…`);
    const inspected = await Promise.all(files.map(async (file) => ({ file, report: await inspectAssetFile(file) })));
    if (requestId !== localLoadRequestRef.current) return;
    const supported = inspected.filter(({ report }) => report.previewSupported);
    const skipped = inspected.length - supported.length;
    if (!supported.length) {
      setAssetStatus("select");
      setMessage("没有可直接预览的模型，请将外部依赖打包为单文件 GLB。");
      return;
    }
    localUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    const urls = supported.map(({ file }) => URL.createObjectURL(file));
    const localFiles = supported.map(({ file }) => file);
    localUrlsRef.current = urls;
    localFilesRef.current = localFiles;
    const layout = LOCAL_LAYOUT_ASSEMBLE;
    setLocalLayout(layout);
    setLocalMultiSelect(localFiles.length > 1);
    setSelectedPartId(null);
    setLoadStatus(null);
    setScene(applyShowroomSkin(createLocalShowcaseScene(localFiles, urls, { layout }), showroomSkin));
    setActivePresetId("custom");
    clearRememberedVisualPreset();
    clearRememberedShot();
    setAssetLabel(
      localFiles.length > 1
        ? `${localFiles.length} 个本地模型 · 按原坐标装配`
        : localFiles[0].name
    );
    setTwinMode(false);
    setAssetStatus("ready");
    if (skipped) {
      setMessage(`已按原坐标装配 ${localFiles.length} 个模型，跳过 ${skipped} 个需转换文件。`);
    } else if (localFiles.length > 1) {
      setMessage(`已按原坐标自动装配 ${localFiles.length} 个本地模型（identity + 关闭逐件落地）。`);
    } else {
      setMessage(`已加载本地模型「${localFiles[0].name}」。`);
    }
  };

  const openDemo = () => {
    clearLocalSelection();
    setLoadStatus(null);
    setSelectedPartId(null);
    setScene(applyShowroomSkin(createGenericShowcaseScene({
      modelUrl: DEMO_MODEL_URL,
      modelLabel: "示例汽车",
      title: "模型展台 · 示例资产",
    }), showroomSkin));
    setAssetLabel("示例汽车 · 工作区资产");
    setActivePresetId("custom");
    clearRememberedVisualPreset();
    clearRememberedShot();
    setTwinMode(false);
    setAssetStatus("ready");
    setMessage("已打开示例展台，可继续替换为本地模型。");
  };

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      setSideOpen(false);
      setRailOpen(false);
      setSelectedPartId(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const applyPreset = (preset) => {
    setScene((previous) => (previous ? applyVisualPreset(previous, preset) : previous));
    syncShowroomPreferences({ visualPreset: preset.id, shotId: preset.shot });
    setActivePresetId(preset.id);
    setMessage(`已应用“${preset.label}”：${preset.description}`);
  };

  const handleRuntimeReady = useCallback((runtime) => {
    if (runtimeRef.current === runtime) return;
    runtimeRef.current = runtime;
    setRuntimeVersion((value) => value + 1);
  }, []);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return undefined;
    const sync = () => {
      const state = runtime.getState();
      setRuntimeSnapshot((previous) => {
        if (previous.shotId === state.shotId && previous.autoPlay === state.autoPlay
          && previous.variantId === state.variantId) return previous;
        return { shotId: state.shotId, autoPlay: state.autoPlay, variantId: state.variantId };
      });
    };
    sync();
    return runtime.subscribe(sync);
  }, [runtimeVersion]);

  const setShot = (shotId) => {
    if (!guide.playableIds.includes(shotId)) return;
    syncShowroomPreferences({ shotId });
    runtimeRef.current?.dispatch({ type: "autoplay/set", payload: { value: false } });
    runtimeRef.current?.dispatch({ type: "shot/set", payload: { id: shotId } });
  };

  const toggleTour = () => {
    runtimeRef.current?.dispatch({
      type: "autoplay/set",
      payload: { value: !runtimeSnapshot.autoPlay },
    });
  };

  const setVariant = (variantId) => {
    runtimeRef.current?.dispatch({ type: "variant/set", payload: { id: variantId } });
    setScene((previous) => (previous ? { ...previous, defaultVariant: variantId } : previous));
  };

  const toggleSide = (open) => {
    setSideOpen(open);
    if (open && window.matchMedia("(max-width: 780px)").matches) setRailOpen(false);
  };

  const toggleGuide = (open) => {
    setRailOpen(open);
    if (open && window.matchMedia("(max-width: 780px)").matches) setSideOpen(false);
  };

  if (!liveScene) {
    return (
      <ShowcaseLanding
        inputRef={inputRef}
        status={assetStatus}
        message={message}
        onChoose={() => inputRef.current?.click()}
        onFileChange={chooseLocalModels}
        onDemo={openDemo}
      />
    );
  }

  return (
    <div className="harvester-showcase-page">
      <SceneViewer
        scene={liveScene}
        mode="showcase"
        ui={{ header: false, dock: false, models: false, nodes: false, performance: false, loading: false }}
        onRuntimeReady={handleRuntimeReady}
        onModelStatus={handleModelStatus}
        onPerformance={setPerformance}
        onSceneApiReady={captureSceneApi}
        onNodeSelect={(modelId, nodeId) => {
          const part = resolveShowroomPart({ modelId, nodeId }, liveScene?.partDetails);
          if (!part) return;
          setSelectedPartId(part.id);
          toggleSide(true);
        }}
        tourShotIds={guide.playableIds}
        onHotspotSelect={(spot) => {
          const part = resolveShowroomPart(spot, liveScene?.partDetails);
          if (part) {
            setSelectedPartId(part.id);
            toggleSide(true);
          }
          if (guide.playableIds.includes(spot?.shotId)) {
            if (!part) toggleGuide(true);
            setShot(spot.shotId);
          }
        }}
        onAssemblyAligned={(result) => {
          if (!result?.ready) {
            setAlignLabel("");
            return;
          }
          const lift = Number(result.liftY || 0).toFixed(2);
          const source = result.source === "wheels" ? "轮系底面" : "整机包围盒";
          const size = result.bounds?.size;
          const sizeText = Array.isArray(size)
            ? ` · ${size[0].toFixed(1)}×${size[1].toFixed(1)}×${size[2].toFixed(1)} m`
            : "";
          const label = `${source} · 抬升 ${lift} m${sizeText}`;
          setAlignLabel(label);
        }}
      />
      {(!loadStatus || loadStatus.pending > 0) && (
        <div className="harvester-showroom-loading" role="status" aria-live="polite">
          <span className="harvester-showroom-loading-spinner" aria-hidden="true" />
          <span>
            <strong>{loadStatus?.loaded ? "正在补齐模型" : "正在准备模型"}</strong>
            <small>
              {loadStatus?.total
                ? `${loadStatus.loaded}/${loadStatus.total} 个模型已就绪`
                : "正在初始化浏览器渲染器…"}
            </small>
          </span>
        </div>
      )}
      <ShowroomChrome
        inputRef={inputRef}
        assetLabel={assetLabel}
        scene={liveScene}
        guide={guide}
        activePresetId={activePresetId}
        activeShotId={runtimeSnapshot.shotId || liveScene.camera?.defaultShot}
        autoPlay={runtimeSnapshot.autoPlay}
        twinMode={twinMode}
        message={message}
        loadStatus={loadStatus}
        performance={performance}
        partsAvailable={partsAvailable}
        assemblyMode={assemblyMode}
        showroomSkin={showroomSkin}
        stageSurface={stageSurface}
        visibilityPreset={visibilityPreset}
        localMultiSelect={localMultiSelect}
        localLayout={localLayout}
        showBounds={showBounds}
        sideOpen={sideOpen}
        onSideToggle={toggleSide}
        railOpen={railOpen}
        onRailToggle={toggleGuide}
        alignLabel={alignLabel}
        onAssemblyMode={applyAssemblyMode}
        onShowroomSkin={applyShowroomSkinChoice}
        onStageSurface={applyStageSurfaceChoice}
        onCustomStageSurface={applyCustomStageSurfaceChoice}
        onVisibilityPreset={applyVisibilityChoice}
        onMeshDetail={applyMeshDetail}
        onLocalLayout={applyLocalLayout}
        onShowBounds={setShowBounds}
        onChoose={chooseLocalModels}
        onDemo={openDemo}
        onExportPack={exportDemoPack}
        onPreset={applyPreset}
        onShot={setShot}
        onTour={toggleTour}
        onVariant={setVariant}
        onTwinMode={setTwinMode}
        onResetView={resetShowroomView}
        hasSavedShowroomPreferences={hasSavedShowroomPreferences}
        onClearShowroomPreferences={clearAppearancePreferences}
        onFitModels={() => sceneApiRef.current?.focusAllModels()}
        selectedPart={selectedPart}
        onPartFocus={(part) => {
          if (part?.shotId) setShot(part.shotId);
        }}
        onPartClose={() => setSelectedPartId(null)}
      />
    </div>
  );
}
