import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SceneViewer from "../../viewer/SceneViewer.jsx";
import {
  applyHarvesterMeshDetail,
  HARVESTER_MODEL_PLACEHOLDER,
  listHarvesterParts,
  probeHarvesterPartsAvailable,
  probeHarvesterPartsWebAvailable,
  probeHarvesterPartsWebL2Available,
  summarizeHarvesterParts,
} from "../../scenes/presets/harvester-preset.js";
import {
  VISUAL_PRESETS,
} from "../../features/asset-workbench/visual-presets.js";
import {
  PRODUCT_STUDIO_SKIN,
  applyShowroomSkin,
} from "../../features/showroom-props/showroom-skins.js";
import {
  applyStageSurface,
} from "../../features/showroom-props/stage-surface-presets.js";
import {
  applyHarvesterVisibilityPreset,
} from "../../scenes/presets/harvester-visibility.js";
import { downloadShowcasePack } from "../../features/asset-workbench/showcase-pack.js";
import {
  buildShowcaseExportScene,
  saveShowcaseLibraryEntry,
} from "../../features/asset-workbench/showcase-library.js";
import { buildShowroomGuide } from "../../features/showroom-props/showroom-guide.js";
import { resolveShowroomPart } from "../../features/showroom-props/showroom-parts.js";
import { rememberWorkspaceSession } from "../../navigation/workspace-session.js";
import {
  readShowroomPreferences,
  writeShowroomPreferences,
} from "../../navigation/showroom-preferences.js";
import { getInitialQualityTier } from "../../viewer/adaptive-quality.js";
import { readAdminConfig } from "../../navigation/admin-config.js";
import {
  readMyShowroom,
} from "../../navigation/my-showroom.js";
import {
  applyVisualPreset,
  buildWorkspaceScene,
  describeAssemblyMode,
  withTwinMode,
  LOCAL_LAYOUT_ASSEMBLE,
} from "./harvester-showcase-factory.js";
import ShowcaseLanding from "./ShowcaseLanding.jsx";
import ShowroomChrome from "./ShowroomChrome.jsx";
import { useHarvesterEditHandlers } from "./use-harvester-edit-handlers.js";
import { useHarvesterAppearanceHandlers } from "./use-harvester-appearance-handlers.js";
import { useLocalModelLoading } from "./use-local-model-loading.js";
import "./harvester-page.less";

const DEMO_MODEL_URL = "/model/汽车.glb";
/** 默认整机装配（含割台）；可切「精简整机」跳过 637MB 割台以加快加载 */
const DEFAULT_ASSEMBLY_MODE = "full";

export default function HarvesterPage() {
  const inputRef = useRef(null);
  const localUrlsRef = useRef([]);
  const localFilesRef = useRef([]);
  const localLoadRequestRef = useRef(0);
  const runtimeRef = useRef(null);
  const sceneApiRef = useRef(null);
  /** 首载网格档：L2 轻量起步（23 件 CAD 分件主线程解析极重），探测为高端设备且未禁用 L2 时，
   * 全部就绪后自动升级标准网格；用户手动切换后不再自动干预。 */
  const initialMeshDetailRef = useRef(null);
  const meshDetailTouchedRef = useRef(false);
  const [savedShowroomPreferences, setSavedShowroomPreferences] = useState(() => readShowroomPreferences());
  const [myShowroom, setMyShowroom] = useState(() => readMyShowroom());
  const initialShowroomPreferencesRef = useRef(null);
  if (!initialShowroomPreferencesRef.current) {
    initialShowroomPreferencesRef.current = savedShowroomPreferences;
  }
  const [assetStatus, setAssetStatus] = useState("checking");
  const [scene, setScene] = useState(null);
  const [assetLabel, setAssetLabel] = useState("工作区模型");
  const [message, setMessage] = useState("");
  const [healthReports, setHealthReports] = useState([]);
  const [activePresetId, setActivePresetId] = useState(() => (
    VISUAL_PRESETS.some((preset) => preset.id === savedShowroomPreferences.visualPreset)
      ? savedShowroomPreferences.visualPreset
      : "custom"
  ));
  const [twinMode, setTwinMode] = useState(false);
  /** 实景仓库背景：开启后把压缩版仓库 GLB 放进展台，收获机位于仓库内部 */
  const [warehouseBackdrop, setWarehouseBackdrop] = useState(false);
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
  /** 爆炸视图档位 0..1：装配分件沿注册方向散开 */
  const [explodeLevel, setExplodeLevel] = useState(0);
  const [sideOpen, setSideOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  /** 编辑模式：展开后侧栏追加镜头预设/故事线编辑器，直接改当前展台场景 */
  const [editMode, setEditMode] = useState(false);
  const [editingShotId, setEditingShotId] = useState(null);
  const [selectedHotspotId, setSelectedHotspotId] = useState(null);
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [selectedModelId, setSelectedModelId] = useState(null);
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
        hasPartsL2,
        false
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
      // 首载网格档决策：L2 轻量起步把可交互时间从 ~2.5 分钟压到 ~40 秒
      //（23 件 CAD 分件的 GLB 解析全在主线程，L1 单件 150 万三角）。
      // 管理中枢禁用 L2 时保持标准网格；探测档位供"就绪后自动升级"参考。
      const adminDisableLod = (() => {
        try { return readAdminConfig().disableAdaptiveLod; } catch { return false; }
      })();
      const startDetail = hasPartsL2 && !adminDisableLod ? "light" : "standard";
      initialMeshDetailRef.current = startDetail;
      const detailedScene = hasParts ? applyHarvesterMeshDetail(restoredShotScene, startDetail) : restoredShotScene;
      setScene(applyHarvesterVisibilityPreset(
        detailedScene,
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

  // 外观/装配回调抽到 use-harvester-appearance-handlers.js
  const {
    applyAssemblyMode,
    applyWarehouseBackdrop,
    applyShowroomSkinChoice,
    applyStageSurfaceChoice,
    applyCustomStageSurfaceChoice,
    applyVisibilityChoice,
    applyMeshDetail,
    applyPreset,
    clearAppearancePreferences,
  } = useHarvesterAppearanceHandlers({
    setScene,
    setMessage,
    setActivePresetId,
    setAssemblyMode,
    setVisibilityPreset,
    setLoadStatus,
    setAssetLabel,
    setTwinMode,
    setSavedShowroomPreferences,
    setWarehouseBackdrop,
    scene,
    showroomSkin,
    stageSurface,
    visibilityPreset,
    assemblyMode,
    warehouseBackdrop,
    partsAvailable,
    partsWebAvailable,
    partsL2Available,
    meshDetailTouchedRef,
    localFilesRef,
    syncShowroomPreferences,
    clearRememberedVisualPreset,
    clearRememberedShot,
    clearLocalSelection,
    setSelectedPartId,
  });

  // 高端设备：全部就绪后自动把轻量网格升级为标准网格（视觉细节拉满）。
  // 用户手动切过网格档、或管理中枢禁用 L2 时不干预；升级前留 2.5 秒让用户先看。
  const loadedCount = loadStatus?.loaded ?? 0;
  const totalCount = loadStatus?.total ?? 0;
  const allModelsReady = totalCount > 0 && loadedCount >= totalCount;
  const upgradePendingRef = useRef(false);
  useEffect(() => {
    if (!allModelsReady || upgradePendingRef.current) return undefined;
    if (meshDetailTouchedRef.current) return undefined;
    if (initialMeshDetailRef.current !== "light") return undefined;
    if (scene?.assemblyMeta?.meshDetail !== "light") return undefined;
    let tier = "high";
    try { tier = getInitialQualityTier({ modelCount: totalCount }); } catch { /* 探测失败按 high */ }
    if (tier === "performance" || tier === "balanced") return undefined;
    upgradePendingRef.current = true;
    const timer = setTimeout(() => {
      setScene((previous) => applyHarvesterMeshDetail(previous, "standard"));
      setMessage("轻量网格加载完成，已自动切换到标准网格以呈现完整细节。");
    }, 2500);
    return () => clearTimeout(timer);
  }, [allModelsReady, scene?.assemblyMeta?.meshDetail, totalCount]);

  const exportDemoPack = () => {
    if (!scene) return;
    const pack = downloadShowcasePack(scene, {
      title: scene.title || "收获机展厅演示包",
      note: `skin=${showroomSkin}; stage=${stageSurface}; preset=${activePresetId}; shot=${runtimeSnapshot.shotId || scene.camera?.defaultShot}; visibility=${visibilityPreset}; assembly=${assemblyMode}`,
    });
    setMessage(`已下载演示包「${pack.title}」（含场景 JSON 与元信息）。`);
  };

  /** 编辑成果保存为展厅方案：覆盖同 id 方案（钉选状态保留），可从目录/场景库直达。 */
  const saveShowroomPlan = () => {
    if (!liveScene) return;
    const planScene = buildShowcaseExportScene({
      ...liveScene,
      // 展厅方案不需要机器诊断面板与编辑态标记
      machine: { ...(liveScene.machine || {}), enabled: false },
    }, {
      id: "harvester-showcase",
      title: `${liveScene.title || "收获机展厅"} · 定制方案`,
    });
    saveShowcaseLibraryEntry({
      id: planScene.id,
      title: planScene.title,
      detail: `${planScene.hotspots?.length || 0} 热点 · ${planScene.shots?.length || 0} 镜头 · 展台编辑`,
      scene: planScene,
      to: `/viewer/${planScene.id}`,
    });
    setMessage(`已保存展厅方案「${planScene.title}」，可在场景库或 /viewer/${planScene.id} 打开。`);
  };

  // 本地模型加载/示例兜底/布局切换回调抽到 use-local-model-loading.js
  const { chooseLocalModels, openDemo, applyLocalLayout } = useLocalModelLoading({
    setAssetStatus,
    setMessage,
    setScene,
    setAssetLabel,
    setActivePresetId,
    setTwinMode,
    setMyShowroom,
    setHealthReports,
    setLoadStatus,
    setSelectedPartId,
    setLocalLayout,
    setLocalMultiSelect,
    clearRememberedVisualPreset,
    clearRememberedShot,
    clearLocalSelection,
    localFilesRef,
    localUrlsRef,
    localLoadRequestRef,
    showroomSkin,
    demoModelUrl: DEMO_MODEL_URL,
  });

  const liveScene = useMemo(() => {
    const twin = withTwinMode(scene, twinMode);
    if (!twin?.assemblyMeta) return twin;
    return {
      ...twin,
      assemblyMeta: {
        ...twin.assemblyMeta,
        showBounds,
        explodeLevel,
      },
    };
  }, [scene, twinMode, showBounds, explodeLevel]);
  // 首屏核心件（loadPriority 已标定外观主件）：这些就绪即收起加载横幅，
  // 剩余内部件在后台分批补齐，不再让用户等满 23 件。
  const corePartIds = useMemo(() => {
    const models = liveScene?.models || [];
    const prioritized = models.filter((model) => Number.isFinite(model.loadPriority) && model.loadPriority < 100);
    if (!prioritized.length) return null;
    return new Set(prioritized.map((model) => model.id));
  }, [liveScene]);
  const corePartsReady = useMemo(() => {
    if (!corePartIds || !loadStatus) return true;
    if (corePartIds.size > (loadStatus.total || 0)) return true; // 非整机装配，退回全量判定
    const loadedSet = new Set(loadStatus.loadedIds || []);
    for (const id of corePartIds) {
      if (!loadedSet.has(id)) return false;
    }
    return true;
  }, [corePartIds, loadStatus]);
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

  // ---- 编辑模式（融合页四块：镜头/热点/巡演/漆面/槽位的编辑回调）----
  // 与 AssetWorkbench 的编辑面板回调同构：immutable patch scene + dispatch runtime。
  const {
    selectEditingShot,
    updateEditingShot,
    addEditingShot,
    removeEditingShot,
    updateHotspot,
    addHotspot,
    removeHotspot,
    updateTour,
    moveTourShot,
    setVariant,
    selectEditingVariant,
    updateVariant,
    addVariant,
    removeVariant,
    setDefaultVariant,
    selectEditingModel,
    updateModel,
    resetModelTransform,
  } = useHarvesterEditHandlers({
    scene,
    setScene,
    runtimeRef,
    setMessage,
    guide,
    setEditingShotId,
    setSelectedHotspotId,
    setSelectedVariantId,
    setSelectedModelId,
  });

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
        myShowroom={myShowroom}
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
        /* 巡演顺序跟随 tour.shotIds：guide.playableIds 已按巡演序输出，
           同时保留未就绪/隐藏镜头的过滤语义 */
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
      {(!loadStatus || (loadStatus.pending > 0 && !corePartsReady)) && (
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
        explodeLevel={explodeLevel}
        onExplodeLevel={setExplodeLevel}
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
        warehouseBackdrop={warehouseBackdrop}
        onWarehouseBackdrop={applyWarehouseBackdrop}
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
        healthReports={healthReports}
        selectedPart={selectedPart}
        onPartFocus={(part) => {
          if (part?.shotId) setShot(part.shotId);
        }}
        onPartClose={() => setSelectedPartId(null)}
        editMode={editMode}
        onEditMode={setEditMode}
        editingShotId={editingShotId || runtimeSnapshot.shotId || liveScene.camera?.defaultShot}
        selectedHotspotId={selectedHotspotId}
        onSelectEditingShot={selectEditingShot}
        onUpdateEditingShot={updateEditingShot}
        onAddEditingShot={addEditingShot}
        onRemoveEditingShot={removeEditingShot}
        onSelectHotspot={setSelectedHotspotId}
        onUpdateHotspot={updateHotspot}
        onAddHotspot={addHotspot}
        onRemoveHotspot={removeHotspot}
        onUpdateTour={updateTour}
        onMoveTourShot={moveTourShot}
        onSaveShowroomPlan={saveShowroomPlan}
        selectedVariantId={selectedVariantId}
        onSelectVariant={selectEditingVariant}
        onUpdateVariant={updateVariant}
        onAddVariant={addVariant}
        onRemoveVariant={removeVariant}
        onSetDefaultVariant={setDefaultVariant}
        selectedModelId={selectedModelId}
        onSelectModel={selectEditingModel}
        onUpdateModel={updateModel}
        onResetModelTransform={resetModelTransform}
      />
    </div>
  );
}
