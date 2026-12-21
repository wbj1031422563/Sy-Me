import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SceneViewer from "../../viewer/SceneViewer.jsx";
import { inspectAssetFile } from "../../features/asset-workbench/asset-inspector.js";
import {
  applyHarvesterMeshDetail,
  HARVESTER_ASSEMBLY_MODES,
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
import {
  buildShowcaseExportScene,
  saveShowcaseLibraryEntry,
} from "../../features/asset-workbench/showcase-library.js";
import { buildShowroomGuide } from "../../features/showroom-props/showroom-guide.js";
import { resolveShowroomPart } from "../../features/showroom-props/showroom-parts.js";
import { rememberWorkspaceSession } from "../../navigation/workspace-session.js";
import {
  clearShowroomPreferences,
  readShowroomPreferences,
  writeShowroomPreferences,
} from "../../navigation/showroom-preferences.js";
import { getInitialQualityTier } from "../../viewer/adaptive-quality.js";
import { readAdminConfig } from "../../navigation/admin-config.js";
import {
  preferProductShowroom,
  readMyShowroom,
  rememberMyModels,
} from "../../navigation/my-showroom.js";
import {
  applyVisualPreset,
  buildWorkspaceScene,
  createGenericShowcaseScene,
  createLocalShowcaseScene,
  describeAssemblyMode,
  withTwinMode,
  LOCAL_LAYOUT_ASSEMBLE,
} from "./harvester-showcase-factory.js";
import ShowcaseLanding from "./ShowcaseLanding.jsx";
import ShowroomChrome from "./ShowroomChrome.jsx";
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

  const applyAssemblyMode = (mode) => {
    clearLocalSelection();
    setSelectedPartId(null);
    setAssemblyMode(mode);
    setLoadStatus(null);
    const skinned = buildWorkspaceScene(mode, partsAvailable, showroomSkin, partsWebAvailable, partsL2Available, warehouseBackdrop);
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

  /** 开/关仓库实景背景：重建装配场景并把外观偏好（皮肤/基面/显隐/网格档）原样套回 */
  const applyWarehouseBackdrop = (enabled) => {
    if (warehouseBackdrop === enabled) return;
    setWarehouseBackdrop(enabled);
    if (localFilesRef.current.length) {
      setMessage(enabled
        ? "本地模型模式下暂不支持仓库实景，请先切回产品装配。"
        : "已关闭仓库实景。");
      return;
    }
    setSelectedPartId(null);
    setLoadStatus(null);
    const skinned = buildWorkspaceScene(assemblyMode, partsAvailable, showroomSkin, partsWebAvailable, partsL2Available, enabled);
    const withSurface = stageSurface && stageSurface !== "custom"
      ? applyStageSurface(skinned, stageSurface)
      : skinned;
    const next = applyHarvesterVisibilityPreset(
      applyHarvesterMeshDetail(withSurface, scene?.assemblyMeta?.meshDetail),
      visibilityPreset
    );
    setScene(next);
    setTwinMode(false);
    clearRememberedShot();
    setMessage(enabled
      ? "已开启仓库实景：收获机已放入仓库内部，加载大模型需要片刻。"
      : "已关闭仓库实景，回到产品展台。");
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
    meshDetailTouchedRef.current = true;
    setLoadStatus(null);
    setScene((previous) => applyHarvesterMeshDetail(previous, detail));
    setMessage(detail === "light" ? "大型部件正在切换到轻量网格。" : "大型部件正在恢复标准网格。");
  };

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
    rememberMyModels(localFiles);
    setMyShowroom(readMyShowroom());
    if (skipped) {
      setMessage(`已按原坐标装配 ${localFiles.length} 个模型，跳过 ${skipped} 个需转换文件。`);
    } else if (localFiles.length > 1) {
      setMessage(`已按原坐标自动装配 ${localFiles.length} 个本地模型（identity + 关闭逐件落地）。`);
    } else {
      setMessage(`已加载本地模型「${localFiles[0].name}」。`);
    }
    // 健康检查：把资产检视报告中的性能评级与关键建议附在加载反馈里。
    setHealthReports(inspected.map(({ file, report }) => ({ name: file.name, report })));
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
    preferProductShowroom();
    setMyShowroom(readMyShowroom());
    setMessage("已打开产品展台，可继续替换为本地模型。");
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

  // ---- 编辑模式（融合页第一块：观看/调整双态）----
  // 与 AssetWorkbench 的镜头/故事回调同构：immutable patch scene + dispatch runtime。
  const selectEditingShot = (shotId) => {
    setEditingShotId(shotId);
    if (!guide.playableIds.includes(shotId)) return;
    runtimeRef.current?.dispatch({ type: "autoplay/set", payload: { value: false } });
    runtimeRef.current?.dispatch({ type: "shot/set", payload: { id: shotId } });
  };

  const updateEditingShot = (shotId, patchShot) => {
    setScene((previous) => {
      if (!previous) return previous;
      const shots = (previous.shots || []).map((shot) => (
        shot.id === shotId ? { ...shot, ...patchShot } : shot
      ));
      return { ...previous, shots };
    });
  };

  const addEditingShot = (reference) => {
    const shots = scene?.shots || [];
    const existingIds = new Set(shots.map((shot) => shot.id));
    let index = shots.length + 1;
    let id = `custom-shot-${index}`;
    while (existingIds.has(id)) {
      index += 1;
      id = `custom-shot-${index}`;
    }
    const nextShot = {
      id,
      label: `自定义镜头 ${index}`,
      position: [...(reference?.position || [8, 4, 10])],
      target: [...(reference?.target || [0, 1, 0])],
      durationMs: reference?.durationMs ?? 1200,
    };
    setScene((previous) => (previous ? { ...previous, shots: [...(previous.shots || []), nextShot] } : previous));
    setEditingShotId(id);
    setMessage(`已新增「${nextShot.label}」，可继续编辑位置与观察目标。`);
  };

  const removeEditingShot = (shotId) => {
    const shots = scene?.shots || [];
    if (shots.length <= 1) {
      setMessage("至少保留一个镜头预设。");
      return;
    }
    const remaining = shots.filter((shot) => shot.id !== shotId);
    const nextShotId = remaining[0].id;
    setScene((previous) => (previous ? {
      ...previous,
      shots: remaining,
      camera: { ...previous.camera, defaultShot: previous.camera?.defaultShot === shotId ? nextShotId : previous.camera?.defaultShot },
    } : previous));
    setEditingShotId(nextShotId);
    setMessage("已移除镜头预设。");
  };

  const updateHotspot = (hotspotId, patchHotspot) => {
    setScene((previous) => {
      if (!previous) return previous;
      const hotspots = (previous.hotspots || []).map((spot) => (
        spot.id === hotspotId ? { ...spot, ...patchHotspot } : spot
      ));
      return { ...previous, hotspots };
    });
  };

  const addHotspot = () => {
    const hotspots = scene?.hotspots || [];
    const existingIds = new Set(hotspots.map((spot) => spot.id));
    let index = hotspots.length + 1;
    let id = `hotspot-${index}`;
    while (existingIds.has(id)) {
      index += 1;
      id = `hotspot-${index}`;
    }
    const nextHotspot = {
      id,
      label: `热点 ${index}`,
      anchor: "object",
      offset: [0, 1.6, 0],
      shotId: scene?.camera?.defaultShot || scene?.shots?.[0]?.id,
      panel: {
        title: `热点 ${index}`,
        body: "在此填写产品讲解文案。",
      },
    };
    setScene((previous) => (previous ? { ...previous, hotspots: [...(previous.hotspots || []), nextHotspot] } : previous));
    setSelectedHotspotId(id);
    setMessage(`已新增热点「${nextHotspot.label}」。`);
  };

  const removeHotspot = (hotspotId) => {
    setScene((previous) => (previous ? {
      ...previous,
      hotspots: (previous.hotspots || []).filter((spot) => spot.id !== hotspotId),
    } : previous));
    setSelectedHotspotId((current) => (current === hotspotId ? null : current));
    setMessage("已删除热点。");
  };

  const updateTour = (patchTour) => {
    setScene((previous) => {
      if (!previous) return previous;
      const nextTour = {
        enabled: true,
        loop: true,
        intervalMs: 3800,
        autoStart: false,
        shotIds: (previous.shots || []).map((shot) => shot.id),
        ...(previous.tour || {}),
        ...patchTour,
      };
      return { ...previous, tour: nextTour };
    });
  };

  const moveTourShot = (index, direction) => {
    setScene((previous) => {
      if (!previous) return previous;
      const shotIds = Array.isArray(previous.tour?.shotIds) && previous.tour.shotIds.length
        ? [...previous.tour.shotIds]
        : (previous.shots || []).map((shot) => shot.id);
      const target = index + direction;
      if (target < 0 || target >= shotIds.length) return previous;
      const next = [...shotIds];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return {
        ...previous,
        tour: {
          enabled: true,
          loop: true,
          intervalMs: previous.tour?.intervalMs ?? 3800,
          autoStart: Boolean(previous.tour?.autoStart),
          ...previous.tour,
          shotIds: next,
        },
      };
    });
  };

  const setVariant = (variantId) => {
    runtimeRef.current?.dispatch({ type: "variant/set", payload: { id: variantId } });
    setScene((previous) => (previous ? { ...previous, defaultVariant: variantId } : previous));
  };

  // ---- 编辑模式（融合页第三块：漆面方案编辑）----
  const selectEditingVariant = (variantId) => {
    setSelectedVariantId(variantId);
    runtimeRef.current?.dispatch({ type: "variant/set", payload: { id: variantId } });
  };
  const updateVariant = (variantId, patchVariant) => {
    setScene((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        materialVariants: (previous.materialVariants || []).map((variant) =>
          variant.id === variantId ? { ...variant, ...patchVariant } : variant
        ),
      };
    });
  };
  const addVariant = (variant) => {
    setScene((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        materialVariants: [...(previous.materialVariants || []), variant],
      };
    });
    runtimeRef.current?.dispatch({ type: "variant/set", payload: { id: variant.id } });
  };
  const removeVariant = (variantId) => {
    setScene((previous) => {
      if (!previous) return previous;
      const variants = (previous.materialVariants || []).filter((variant) => variant.id !== variantId);
      if (variants.length === 0) return previous;
      return {
        ...previous,
        materialVariants: variants,
        defaultVariant: previous.defaultVariant === variantId ? variants[0].id : previous.defaultVariant,
      };
    });
  };
  const setDefaultVariant = (variantId) => {
    setScene((previous) => (previous ? { ...previous, defaultVariant: variantId } : previous));
    runtimeRef.current?.dispatch({ type: "variant/set", payload: { id: variantId } });
  };

  // ---- 编辑模式（融合页第四块：模型槽位编辑）----
  const selectEditingModel = (modelId) => {
    setSelectedModelId(modelId);
  };
  const updateModel = (modelId, patchModel) => {
    setScene((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        models: (previous.models || []).map((model) =>
          model.id === modelId ? { ...model, ...patchModel } : model
        ),
      };
    });
  };
  const resetModelTransform = (modelId) => {
    setScene((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        models: (previous.models || []).map((model) =>
          model.id === modelId
            ? { ...model, position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }
            : model
        ),
      };
    });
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
