/**
 * 展厅控制台：品牌区、常用操作、运行状态、外观/视觉/性能面板与镜头导览。
 * 从 harvester-page.jsx 抽出，纯展示组件，状态与回调全部由 HarvesterPage 注入。
 */
import { HARVESTER_ASSEMBLY_MODES } from "../../scenes/presets/harvester-preset.js";
import { VISUAL_PRESETS } from "../../features/asset-workbench/visual-presets.js";
import {
  SHOWROOM_SKINS,
} from "../../features/showroom-props/showroom-skins.js";
import {
  STAGE_SURFACE_PRESETS,
} from "../../features/showroom-props/stage-surface-presets.js";
import {
  HARVESTER_VISIBILITY_PRESETS,
} from "../../scenes/presets/harvester-visibility.js";
import ShowroomGuide from "./ShowroomGuide.jsx";
import ShowroomPartPanel from "./ShowroomPartPanel.jsx";
import CameraPresetPanel from "../../features/asset-workbench/CameraPresetPanel.jsx";
import ShowcaseStoryPanel from "../../features/asset-workbench/ShowcaseStoryPanel.jsx";
import MaterialVariantPanel from "../../features/asset-workbench/MaterialVariantPanel.jsx";
import ModelSlotPanel from "../../features/asset-workbench/ModelSlotPanel.jsx";
// 编辑模式复用工作台面板，其样式随面板引入（less 有按 class 的命名空间，不会污染展台）
import "../../features/asset-workbench/asset-workbench.less";
import {
  formatLoadStatus,
  formatMetric,
  LOCAL_LAYOUT_ASSEMBLE,
  LOCAL_LAYOUT_SIDE_BY_SIDE,
} from "./harvester-showcase-factory.js";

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
  explodeLevel,
  onExplodeLevel,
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
  healthReports,
  warehouseBackdrop,
  onWarehouseBackdrop,
  selectedPart,
  onPartFocus,
  onPartClose,
  editMode,
  onEditMode,
  editingShotId,
  selectedHotspotId,
  onSelectEditingShot,
  onUpdateEditingShot,
  onAddEditingShot,
  onRemoveEditingShot,
  onSelectHotspot,
  onUpdateHotspot,
  onAddHotspot,
  onRemoveHotspot,
  onUpdateTour,
  onMoveTourShot,
  onSaveShowroomPlan,
  selectedVariantId,
  onSelectVariant,
  onUpdateVariant,
  onAddVariant,
  onRemoveVariant,
  onSetDefaultVariant,
  selectedModelId,
  onSelectModel,
  onUpdateModel,
  onResetModelTransform,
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
          <span className="harvester-showroom-brand-mark">AGRI·VISTA</span>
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
          {healthReports.length > 0 && (
            <div
              className="harvester-showroom-health"
              title={healthReports.map(({ name, report }) => {
                const tips = (report.recommendations || []).slice(0, 2).join(" ");
                return `${name}：${report.performanceLabel || "待评估"}${tips ? ` · ${tips}` : ""}`;
              }).join("\n")}
            >
              {healthReports.map(({ name, report }) => (
                <span
                  key={name}
                  className={`harvester-showroom-health-badge is-${report.performanceLevel || "unknown"}`}
                >
                  {report.performanceLabel || "待评估"}
                  {(report.triangles || 0) > 0 && (
                    <small>{formatMetric(report.triangles)} 面</small>
                  )}
                </span>
              ))}
            </div>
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
            <button type="button" onClick={() => inputRef.current?.click()}>
              替换模型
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
        <details className="harvester-showroom-panel" open>
          <summary>爆炸视图</summary>
          <div className="harvester-showroom-panel-body">
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round((explodeLevel || 0) * 100)}
              title="拖动滑杆把整机分解为分件爆炸图"
              onChange={(event) => onExplodeLevel?.(Number(event.target.value) / 100)}
            />
            <div className="harvester-showroom-panel-hints">
              <button
                type="button"
                className={explodeLevel >= 0.99 ? "is-active" : ""}
                onClick={() => onExplodeLevel?.(1)}
              >
                全爆炸
              </button>
              <button
                type="button"
                className={explodeLevel === 0 ? "is-active" : ""}
                onClick={() => onExplodeLevel?.(0)}
              >
                装配复位
              </button>
            </div>
          </div>
        </details>
        <details className="harvester-showroom-panel">
          <summary>实景背景</summary>
          <div className="harvester-showroom-panel-body">
            <button
              type="button"
              className={warehouseBackdrop ? "is-active" : ""}
              title="把仓库 GLB 放进展台，收获机位于仓库内部（加载约 91MB）"
              onClick={() => onWarehouseBackdrop?.(!warehouseBackdrop)}
            >
              {warehouseBackdrop ? "关闭仓库实景" : "开启仓库实景"}
            </button>
          </div>
        </details>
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
        <div className="harvester-showroom-control-label">编辑模式</div>
        <details className="harvester-showroom-panel">
          <summary>进入编辑</summary>
          <div className="harvester-showroom-panel-body">
            <button
              type="button"
              className={editMode ? "is-active" : ""}
              aria-pressed={editMode}
              title={editMode ? "退出编辑模式" : "编辑镜头预设、热点讲解与巡演顺序"}
              onClick={() => onEditMode?.(!editMode)}
            >
              {editMode ? "退出编辑模式" : "编辑镜头与故事线"}
            </button>
            <button
              type="button"
              title="把当前镜头、热点与巡演保存为展厅方案，可从场景库再次打开"
              onClick={() => onSaveShowroomPlan?.()}
            >
              保存为展厅方案
            </button>
          </div>
        </details>
        {editMode && (
          <div className="harvester-showroom-edit-body">
            <CameraPresetPanel
              shots={scene?.shots || []}
              selectedShotId={editingShotId}
              onSelect={onSelectEditingShot}
              onUpdate={onUpdateEditingShot}
              onAdd={onAddEditingShot}
              onRemove={onRemoveEditingShot}
            />
            <ShowcaseStoryPanel
              hotspots={scene?.hotspots || []}
              shots={scene?.shots || []}
              tour={scene?.tour || {}}
              selectedHotspotId={selectedHotspotId}
              onSelectHotspot={onSelectHotspot}
              onUpdateHotspot={onUpdateHotspot}
              onAddHotspot={onAddHotspot}
              onRemoveHotspot={onRemoveHotspot}
              onUpdateTour={onUpdateTour}
              onMoveShot={onMoveTourShot}
            />
            <MaterialVariantPanel
              variants={scene?.materialVariants || []}
              defaultVariant={scene?.defaultVariant}
              selectedVariantId={selectedVariantId}
              onSelect={onSelectVariant}
              onUpdate={onUpdateVariant}
              onAdd={onAddVariant}
              onRemove={onRemoveVariant}
              onSetDefault={onSetDefaultVariant}
            />
            <ModelSlotPanel
              models={scene?.models || []}
              selectedModelId={selectedModelId}
              onSelect={onSelectModel}
              onUpdate={onUpdateModel}
              onReset={onResetModelTransform}
            />
          </div>
        )}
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

export default ShowroomChrome;
