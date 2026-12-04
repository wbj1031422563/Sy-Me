import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SceneViewer from "../../viewer/SceneViewer.jsx";
import { normalizeScene, serializeScene } from "../../core/scene/scene-normalize.js";
import { hasRenderableModelUrl, normalizeModelCollection } from "../../core/scene/scene-safety.js";
import { migrateSceneDocument } from "../../core/scene/scene-schema.js";
import {
  createHarvesterScene,
  createHarvesterThemeScene,
  HARVESTER_THEMES,
} from "../../scenes/presets/harvester-preset.js";
import { createWarehouseScene } from "../../scenes/presets/warehouse-preset.js";
import { WORKSPACE_HEADER_MOTION, WORKSPACE_KNIFE_SHOT } from "../../scenes/presets/header-motion.js";
import ClipMotionPanel from "./ClipMotionPanel.jsx";
import MotionCapabilityPanel from "./MotionCapabilityPanel.jsx";
import MaterialOverridePanel from "./MaterialOverridePanel.jsx";
import PartMotionPanel from "./PartMotionPanel.jsx";
import RenderTuningPanel from "./RenderTuningPanel.jsx";
import ScenePerformancePanel from "./ScenePerformancePanel.jsx";
import VisualPresetPanel from "./VisualPresetPanel.jsx";
import VisualPresetLibraryPanel from "./VisualPresetLibraryPanel.jsx";
import CameraPresetPanel from "./CameraPresetPanel.jsx";
import ShowcaseStoryPanel from "./ShowcaseStoryPanel.jsx";
import ShowroomPropsPanel from "./ShowroomPropsPanel.jsx";
import {
  buildShowcaseExportScene,
  getShowcaseLibraryEntry,
  saveShowcaseLibraryEntry,
} from "./showcase-library.js";
import { downloadShowcasePack } from "./showcase-pack.js";
import ModelTransformPanel from "./ModelTransformPanel.jsx";
import ModelNodeTransformPanel from "./ModelNodeTransformPanel.jsx";
import ModelAssemblyPanel from "./ModelAssemblyPanel.jsx";
import AssemblyPresetPanel from "./AssemblyPresetPanel.jsx";
import ModelHierarchyPanel from "./ModelHierarchyPanel.jsx";
import BatchModelLoadPanel from "./BatchModelLoadPanel.jsx";
import VehicleMotionPanel from "./VehicleMotionPanel.jsx";
import WarehouseAssetPanel from "./WarehouseAssetPanel.jsx";
import ToolboxSettingsPanel from "./ToolboxSettingsPanel.jsx";
import { consumeLocalAsset } from "./local-asset-session.js";
import { ProductRouteTrail } from "../../components/ProductNavigation.jsx";
import { rememberWorkspaceSession } from "../../navigation/workspace-session.js";
import useSceneHistory from "./useSceneHistory.js";
import useModelLoader from "./useModelLoader.js";
import { applyOptimizationPlan, getOptimizationPlan } from "./scene-optimization.js";
import PageThemeControl from "../page-theme/PageThemeControl.jsx";
import {
  COLOR_GRADE_PRESETS,
  PARTICLE_PRESETS,
  QUALITY_PRESETS,
  VISUAL_PRESETS,
  findPreset,
} from "./visual-presets.js";
import "./asset-workbench.less";

const DEMO_MODEL_URL = "/model/汽车.glb";
const WORKSPACE_HEADER_MODEL_URL = "/model/text_model001.glb";
const LOCAL_SCENE_STORAGE_KEY = "sy-me.asset-workbench.scene.v1";
const VISUAL_LIBRARY_STORAGE_KEY = "sy-me.asset-workbench.visual-library.v1";
const TOOLBOX_STATE_STORAGE_KEY = "sy-me.asset-workbench.toolbox-state.v2";
const TOOLBOX_COMPACT_STORAGE_KEY = "sy-me.asset-workbench.toolbox-compact.v1";
const TOOLBOX_VISIBILITY_STORAGE_KEY = "sy-me.asset-workbench.toolbox-visibility.v1";
const WORKBENCH_PANEL_STORAGE_KEY = "sy-me.asset-workbench.panel-open.v1";
const VISUAL_LIBRARY_FILE_VERSION = 1;
const DEFAULT_TOOLBOX_OPEN_STATE = {
  workflow: true,
  motion: false,
  visual: false,
};
const DEFAULT_TOOLBOX_VISIBILITY = {
  workflow: true,
  motion: true,
  visual: true,
};

const LOCAL_MODEL_PRESETS = [
  {
    id: "workspace-header",
    label: "工作区割台 · text_model001.glb",
    url: WORKSPACE_HEADER_MODEL_URL,
    fileName: "text_model001.glb",
    description: "当前工作区导出的割台模型",
    motionTracks: WORKSPACE_HEADER_MOTION,
  },
];

const MODEL_FORMAT_BUTTONS = [
  {
    id: "all",
    label: "全部格式",
    accept: ".glb,.gltf,.fbx,.obj,.stl,.ply,.dae",
  },
  { id: "glb", label: "GLB", accept: ".glb" },
  { id: "gltf", label: "GLTF", accept: ".gltf" },
  { id: "fbx", label: "FBX", accept: ".fbx" },
  { id: "obj", label: "OBJ", accept: ".obj" },
  { id: "stl", label: "STL", accept: ".stl" },
  { id: "other", label: "PLY / DAE", accept: ".ply,.dae" },
];

const BACKGROUND_PRESETS = [
  { id: "studio", label: "展厅 HDR", files: "/envMap/apartment.hdr" },
  { id: "field", label: "夕阳 HDR", files: "/envMap/venice_sunset_1k.hdr" },
  { id: "night", label: "夜间 HDR", files: "/envMap/夜晚.hdr" },
  {
    id: "technical",
    label: "技术 EXR",
    files: "/envMap/abstract-lighting-ray-room-style-01_2K_f478fdd1-243a-4cc8-b454-0f522f1afb6b.exr",
  },
];

const THEME_LABELS = {
  studio: "高级展厅",
  field: "白天田间",
  night: "夜间灯光",
  technical: "技术演示",
};

const MOTION_PRESETS = [
  { id: "idle", label: "待机", playing: false, rotationRate: 0, parallelRate: 0, direction: 1 },
  { id: "harvest", label: "收割作业", playing: true, rotationRate: 24, parallelRate: 2, direction: 1 },
  { id: "inspection", label: "低速检查", playing: false, rotationRate: 6, parallelRate: 0.5, direction: 1 },
  { id: "reverse", label: "反向演示", playing: true, rotationRate: 18, parallelRate: 1.5, direction: -1 },
];

function normalizeAssetManifest(manifest = {}) {
  const legacyModel = manifest.model;
  const models = manifest.models || (legacyModel?.slotId
    ? { [legacyModel.slotId]: legacyModel }
    : {});
  return {
    model: legacyModel || null,
    models,
    background: manifest.background || null,
  };
}

function resolveCameraShotId(scene, preferredId) {
  const shots = Array.isArray(scene?.shots) ? scene.shots : [];
  if (preferredId && shots.some((shot) => shot.id === preferredId)) return preferredId;
  return scene?.camera?.defaultShot || shots[0]?.id || "hero";
}

function resolveSelectedModelId(scene, preferredId) {
  const models = Array.isArray(scene?.models) ? scene.models : [];
  if (preferredId && models.some((model) => model.id === preferredId)) return preferredId;
  return models[0]?.id || null;
}

function setKnifeView(scene, enabled) {
  const shots = scene.shots.filter((shot) => shot.id !== WORKSPACE_KNIFE_SHOT.id);
  return {
    ...scene,
    shots: enabled ? [...shots, WORKSPACE_KNIFE_SHOT] : shots,
    controls: { ...scene.controls, minDistance: enabled ? 0.75 : 4 },
  };
}

function createDefaultScene() {
  const scene = createHarvesterScene({
    modelUrl: DEMO_MODEL_URL,
    modelLabel: "示例模型（可替换）",
    title: "收获机视觉工作台",
    // 工作台保留 machine 编辑能力；展厅入口另传 machineEnabled: false
    machineEnabled: true,
    cinematic: false,
  });
  return normalizeScene({
    ...scene,
    // 工作台先以中性的白色展台作为稳定基线；高级主题仍可在视觉工具组中切换。
    environment: {
      ...scene.environment,
      background: "#f6f8fa",
      ambientIntensity: 0.42,
      keyLight: { ...scene.environment?.keyLight, color: "#ffffff", intensity: 2.5 },
      fillLight: { ...scene.environment?.fillLight, color: "#dcecff", intensity: 1.65 },
      rimLight: { ...scene.environment?.rimLight, color: "#ffffff", intensity: 2.1 },
    },
    ground: {
      ...scene.ground,
      color: "#e6ebf0",
      metalness: 0.08,
      roughness: 0.68,
    },
    controls: {
      ...scene.controls,
      enablePan: true,
      enableRotate: true,
      enableZoom: true,
      minDistance: 3,
      maxDistance: 65,
      minPolarAngle: 0.16,
      maxPolarAngleDeg: 94,
    },
    camera: {
      ...scene.camera,
      defaultShot: "hero",
    },
    visualPreset: "custom",
    models: scene.models.map((model) => ({
      ...model,
      assetId: model.id,
      parentId: null,
      assemblyId: null,
      assetFormat: "glb",
      assetSource: "demo",
    })),
  });
}

function createWarehouseWorkbenchScene() {
  const scene = createWarehouseScene({
    title: "农机仓库 · 资产工作台",
  });
  return normalizeScene({
    ...scene,
    visualPreset: "custom",
    models: [
      {
        id: "warehouse-structure",
        assetId: "warehouse-structure",
        label: "仓库结构（待加载）",
        url: "",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: 1,
        visible: true,
        variantTarget: false,
        parentId: null,
        assemblyId: "warehouse-structure",
        assetFormat: "glb",
        assetSource: "pending",
        autoFrame: false,
        warehouseRole: "structure",
        warehouseZoneId: null,
        loadPriority: 0,
      },
    ],
  });
}

function downloadScene(scene, assetManifest) {
  const normalizedScene = serializeScene(scene);
  const exportScene = {
    ...normalizedScene,
    models: normalizedScene.models?.map((model) => ({ ...model })),
  };
  const localModels = assetManifest.models || (assetManifest.model?.slotId
    ? { [assetManifest.model.slotId]: assetManifest.model }
    : {});
  const localBackground = assetManifest.background;
  exportScene.models = exportScene.models.map((model) => {
    const localModel = localModels[model.id];
    if (!localModel) return model;
    const modelUrl = localModel.source === "workspace"
      ? `/model/${localModel.fileName}`
      : `./assets/${localModel.fileName}`;
    return { ...model, url: modelUrl };
  });
  if (localBackground) {
    exportScene.environment = {
      ...exportScene.environment,
      files: `./assets/${localBackground.fileName}`,
    };
  }
  exportScene.assetManifest = assetManifest;
  const blob = new Blob([JSON.stringify(exportScene, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${normalizedScene.id || "harvester-scene"}.scene.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function AssetWorkbench() {
  const {
    scene,
    sceneRef,
    commitScene,
    replaceScene,
    undo: undoSceneHistory,
    redo: redoSceneHistory,
    canUndo,
    canRedo,
  } = useSceneHistory(createDefaultScene);
  const [theme, setTheme] = useState("studio");
  const [backgroundPreset, setBackgroundPreset] = useState("studio");
  const [visualPresetId, setVisualPresetId] = useState("custom");
  const [cameraShotId, setCameraShotId] = useState("hero");
  const [selectedHotspotId, setSelectedHotspotId] = useState(null);
  const [modelAccept, setModelAccept] = useState(
    ".glb,.gltf,.fbx,.obj,.stl,.ply,.dae"
  );
  const [selectedModelId, setSelectedModelId] = useState("harvester");
  const [assetManifest, setAssetManifest] = useState({
    model: null,
    models: {},
    background: null,
  });
  const [reports, setReports] = useState({});
  const [modelHierarchies, setModelHierarchies] = useState({});
  const [modelSockets, setModelSockets] = useState({});
  const [selectedNodeIds, setSelectedNodeIds] = useState({});
  const [batchQueue, setBatchQueue] = useState([]);
  const [loadProgress, setLoadProgress] = useState(null);
  /** 批量加载布局：assemble=按原坐标装配（默认）；sideBySide=并排对比 */
  const [batchLayout, setBatchLayout] = useState("assemble");
  const [motionPreview, setMotionPreview] = useState({
    playing: false,
    clipPlaying: false,
    clipRate: 1,
    clipId: null,
    diagnostics: false,
    rates: {},
    directions: {},
    resetVersion: 0,
  });
  const [motionInspection, setMotionInspection] = useState(null);
  const [vehicleMotionResetVersion, setVehicleMotionResetVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [performance, setPerformance] = useState(null);
  const [modelStatus, setModelStatus] = useState(null);
  const [localSceneSavedAt, setLocalSceneSavedAt] = useState(null);
  const [visualLibrary, setVisualLibrary] = useState([]);
  const [message, setMessage] = useState("请选择模型文件开始预处理。");
  const [toolboxOpenState, setToolboxOpenState] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(TOOLBOX_STATE_STORAGE_KEY) || "null");
      return { ...DEFAULT_TOOLBOX_OPEN_STATE, ...(saved || {}) };
    } catch {
      return DEFAULT_TOOLBOX_OPEN_STATE;
    }
  });
  const [compactToolbox, setCompactToolbox] = useState(() => {
    try {
      return localStorage.getItem(TOOLBOX_COMPACT_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [toolboxVisibility, setToolboxVisibility] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(TOOLBOX_VISIBILITY_STORAGE_KEY) || "null");
      return { ...DEFAULT_TOOLBOX_VISIBILITY, ...(saved || {}) };
    } catch {
      return DEFAULT_TOOLBOX_VISIBILITY;
    }
  });
  const [toolboxSettingsOpen, setToolboxSettingsOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(() => {
    try {
      return localStorage.getItem(WORKBENCH_PANEL_STORAGE_KEY) !== "false";
    } catch {
      return true;
    }
  });
  const modelInputRef = useRef(null);
  const modelInputTargetRef = useRef(null);
  const batchModelInputRef = useRef(null);
  const backgroundInputRef = useRef(null);
  const sceneInputRef = useRef(null);
  const backgroundUrlRef = useRef(null);
  const captureRef = useRef(null);
  const runtimeRef = useRef(null);
  const sceneApiRef = useRef(null);
  const handedOffAssetRef = useRef(null);
  const handedOffShowcaseRef = useRef(null);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_SCENE_STORAGE_KEY) || "null");
      setLocalSceneSavedAt(saved?.savedAt || null);
    } catch {
      setLocalSceneSavedAt(null);
    }
  }, []);
  useEffect(() => {
    rememberWorkspaceSession({
      route: "/tools/asset-workbench",
      label: scene.kind === "warehouse" ? "仓库资产工作台" : "资产工作台",
      detail: scene.kind === "warehouse" ? "仓库结构与设备配置" : "模型加载与视觉配置",
    });
  }, [scene.kind]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(VISUAL_LIBRARY_STORAGE_KEY) || "[]");
      setVisualLibrary(Array.isArray(saved) ? saved : []);
    } catch {
      setVisualLibrary([]);
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(TOOLBOX_STATE_STORAGE_KEY, JSON.stringify(toolboxOpenState));
    } catch {
      // 工具箱状态只是偏好，存储失败不应影响工作台使用。
    }
  }, [toolboxOpenState]);
  useEffect(() => {
    try {
      localStorage.setItem(TOOLBOX_COMPACT_STORAGE_KEY, String(compactToolbox));
    } catch {
      // 工具箱紧凑模式只是偏好，存储失败不应影响工作台使用。
    }
  }, [compactToolbox]);
  useEffect(() => {
    try {
      localStorage.setItem(TOOLBOX_VISIBILITY_STORAGE_KEY, JSON.stringify(toolboxVisibility));
    } catch {
      // 工具组显示偏好保存失败时，继续使用当前内存状态。
    }
  }, [toolboxVisibility]);
  useEffect(() => {
    try {
      localStorage.setItem(WORKBENCH_PANEL_STORAGE_KEY, String(panelOpen));
    } catch {
      // 面板显示偏好保存失败时，继续使用当前内存状态。
    }
  }, [panelOpen]);
  const handleRuntimeReady = useCallback((runtime) => {
    runtimeRef.current = runtime;
  }, []);
  const handleCaptureReady = useCallback((capture) => {
    captureRef.current = capture;
  }, []);
  const handleSceneApiReady = useCallback((api) => {
    sceneApiRef.current = api;
  }, []);
  const handleModelInspect = useCallback((id, info, url) => {
    setMotionInspection({ id, url, trackIds: info.motionTrackIds });
    setModelHierarchies((previous) => ({
      ...previous,
      [id]: info.nodeHierarchy || [],
    }));
    setModelSockets((previous) => ({
      ...previous,
      [id]: info.sockets || [],
    }));
    setReports((previous) => {
      const report = previous[id];
      if (!report) return previous;
      return {
        ...previous,
        [id]: {
          ...report,
          nodeNames: info.nodeNames?.length ? info.nodeNames : report.nodeNames,
          materialNames: info.materialNames?.length ? info.materialNames : report.materialNames,
          nodeHierarchy: info.nodeHierarchy?.length ? info.nodeHierarchy : report.nodeHierarchy,
          sockets: info.sockets?.length ? info.sockets : report.sockets,
          clipNames: info.animationNames?.length ? info.animationNames : report.clipNames,
          animations: info.animationNames?.length ?? report.animations,
        },
      };
    });
  }, []);
  const activeModel = scene.models.find((model) => model.id === selectedModelId) || scene.models[0];
  const report = reports[selectedModelId] || null;
  const activeMotionModel = activeModel?.motionTracks?.length > 0 ? activeModel : null;
  const boundTrackIds =
    motionInspection?.id === activeMotionModel?.id && motionInspection?.url === activeMotionModel?.url
      ? motionInspection?.trackIds
      : null;

  const resetPreviewForModel = useCallback(() => {
    setMotionPreview((previous) => ({
      playing: false,
      clipPlaying: false,
      clipRate: 1,
      clipId: null,
      diagnostics: false,
      rates: {},
      directions: {},
      resetVersion: previous.resetVersion + 1,
    }));
    setMotionInspection(null);
  }, []);

  const undoScene = () => {
    if (!undoSceneHistory()) return;
    setMessage("已撤销上一项场景修改。");
  };

  const redoScene = () => {
    if (!redoSceneHistory()) return;
    setMessage("已重做上一项场景修改。");
  };

  const handleSceneFile = async (file) => {
    if (!file) return;
    cancelModelLoads({ silent: true });
    setLoadProgress(null);
    setBatchQueue([]);
    setBusy(true);
    try {
      const imported = JSON.parse(await file.text());
      const migration = migrateSceneDocument(imported);
      const importedScene = normalizeScene(migration.scene);
      const allowsPendingWarehouse = importedScene.kind === "warehouse"
        && importedScene.models?.length > 0;
      if (!hasRenderableModelUrl(importedScene.models) && !allowsPendingWarehouse) {
        throw new Error("场景配置缺少可预览的 models URL");
      }
      const nextTheme = THEME_LABELS[importedScene.theme] ? importedScene.theme : "studio";
      const nextBackground = BACKGROUND_PRESETS.find((preset) => preset.files === importedScene.environment?.files);
      replaceScene(importedScene);
      setTheme(nextTheme);
      setBackgroundPreset(nextBackground?.id || (importedScene.environment?.files ? "custom" : "studio"));
      setVisualPresetId(VISUAL_PRESETS.some((preset) => preset.id === importedScene.visualPreset)
        ? importedScene.visualPreset
        : "custom");
      setCameraShotId(resolveCameraShotId(importedScene, importedScene.camera?.defaultShot));
      setSelectedModelId(resolveSelectedModelId(importedScene));
      setAssetManifest(normalizeAssetManifest(importedScene.assetManifest));
      setReports({});
      setModelHierarchies({});
      setModelSockets({});
      setSelectedNodeIds({});
      resetPreviewForModel();
      setMessage(migration.migrated
        ? `${file.name} 已导入，并已从 v${migration.fromVersion} 迁移到 v${migration.toVersion}。`
        : `${file.name} 已导入，场景参数与动作绑定已恢复。`);
    } catch (error) {
      setMessage(`场景配置导入失败：${error.message}`);
    } finally {
      setBusy(false);
    }
  };

  const resetWorkspace = () => {
    cancelModelLoads();
    releaseAllModelUrls();
    if (backgroundUrlRef.current) URL.revokeObjectURL(backgroundUrlRef.current);
    backgroundUrlRef.current = null;
    replaceScene(createDefaultScene());
    setTheme("studio");
    setBackgroundPreset("studio");
    setVisualPresetId("custom");
    setCameraShotId("hero");
    setSelectedModelId("harvester");
    setAssetManifest({ model: null, models: {}, background: null });
    setBatchQueue([]);
    setLoadProgress(null);
    setReports({});
    setModelHierarchies({});
    setModelSockets({});
    setSelectedNodeIds({});
    resetPreviewForModel();
    setMessage("已恢复完整工作台默认配置。");
  };

  const hasBoundMotion = Boolean(boundTrackIds?.length);
  const hasClipMotion = Boolean(report?.animations || motionPreview.clipId);
  const hasMotionControls = hasBoundMotion || hasClipMotion;
  const playAllMotion = () => {
    setMotionPreview((state) => ({
      ...state,
      playing: hasBoundMotion,
      clipPlaying: Boolean(report?.animations || state.clipId),
    }));
    setMessage("已播放当前模型的全部可用动作。");
  };

  const pauseAllMotion = () => {
    setMotionPreview((state) => ({ ...state, playing: false, clipPlaying: false }));
    setMessage("已暂停全部动作。");
  };

  const resetAllMotion = () => {
    setMotionPreview((state) => ({
      ...state,
      playing: false,
      clipPlaying: false,
      resetVersion: state.resetVersion + 1,
    }));
    setMessage("全部动作已复位。");
  };

  const updateVehicleMotion = (patch) => {
    updateVisualScene((previous) => ({
      ...previous,
      vehicleMotion: {
        ...(previous.vehicleMotion || {}),
        ...patch,
      },
    }));
  };

  const resetVehicleMotion = () => {
    setVehicleMotionResetVersion((value) => value + 1);
    updateVehicleMotion({ playing: false });
    setMessage("整车运动已暂停并复位。 ");
  };

  const captureScene = async () => {
    const dataUrl = await captureRef.current?.();
    if (!dataUrl) {
      setMessage("渲染器还未准备好，暂时无法导出画面。");
      return;
    }
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${scene.id || "harvester-scene"}-view.png`;
    link.click();
    setMessage("已导出当前渲染画面 PNG。");
  };

  const optimizePerformance = () => {
    setVisualPresetId("custom");
    updateVisualScene((previous) => ({
      ...previous,
      renderer: {
        ...previous.renderer,
        dpr: [1, 1],
        shadows: false,
      },
      effects: {
        ...previous.effects,
        enabled: false,
        multisampling: 0,
        bloom: { ...previous.effects?.bloom, enabled: false },
        vignette: { ...previous.effects?.vignette, enabled: false },
        noise: { ...previous.effects?.noise, enabled: false },
      },
      particles: { ...previous.particles, enabled: false },
    }));
    setMessage("已应用性能优先配置：关闭阴影、后期和粒子，并降低 DPR。");
  };

  const restoreQuality = () => {
    setVisualPresetId("custom");
    updateVisualScene((previous) => ({
      ...previous,
      renderer: {
        ...previous.renderer,
        dpr: [1, 1.5],
        shadows: true,
        toneMapping: previous.renderer?.toneMapping || "ACESFilmic",
      },
      effects: {
        ...previous.effects,
        enabled: true,
        multisampling: previous.effects?.multisampling ?? 2,
        bloom: { ...previous.effects?.bloom, enabled: true },
        vignette: { ...previous.effects?.vignette, enabled: true },
        noise: { ...previous.effects?.noise, enabled: true },
      },
    }));
    setMessage("已恢复高质量渲染配置。");
  };

  const autoOptimizeScene = () => {
    const plan = getOptimizationPlan(performance, scene);
    if (plan.id === "none") {
      setMessage("当前场景负载正常，暂不需要自动降级。");
      return;
    }
    updateVisualScene((previous) => applyOptimizationPlan(previous, plan));
    setMessage(`已应用“${plan.label}”：${plan.description}`);
  };

  const saveLocalScene = () => {
    const savedAt = new Date().toISOString();
    try {
      localStorage.setItem(LOCAL_SCENE_STORAGE_KEY, JSON.stringify({
        scene,
        assetManifest,
        theme,
        backgroundPreset,
        visualPresetId,
        cameraShotId,
        savedAt,
      }));
      setLocalSceneSavedAt(savedAt);
      setMessage("当前视觉方案已保存到浏览器本地。");
    } catch (error) {
      setMessage(`本地方案保存失败：${error.message}`);
    }
  };

  const restoreLocalScene = () => {
    cancelModelLoads({ silent: true });
    setLoadProgress(null);
    setBatchQueue([]);
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_SCENE_STORAGE_KEY) || "null");
      if (!saved?.scene || !Array.isArray(saved.scene.models) || saved.scene.models.length === 0) {
        throw new Error("没有可恢复的有效场景");
      }
      const restoredScene = normalizeScene(saved.scene);
      const allowsPendingWarehouse = restoredScene.kind === "warehouse"
        && restoredScene.models?.length > 0;
      if (!hasRenderableModelUrl(restoredScene.models) && !allowsPendingWarehouse) {
        throw new Error("本地方案缺少可预览的模型 URL");
      }
      setTheme(saved.theme || "studio");
      setBackgroundPreset(saved.backgroundPreset || "studio");
      setVisualPresetId(saved.visualPresetId || restoredScene.visualPreset || "custom");
      const nextShotId = resolveCameraShotId(restoredScene, saved.cameraShotId);
      replaceScene({
        ...restoredScene,
        camera: { ...restoredScene.camera, defaultShot: nextShotId },
      });
      setCameraShotId(nextShotId);
      setSelectedModelId(resolveSelectedModelId(restoredScene));
      setAssetManifest(normalizeAssetManifest(saved.assetManifest));
      setReports({});
      setModelHierarchies({});
      setModelSockets({});
      setSelectedNodeIds({});
      resetPreviewForModel();
      setMessage("已恢复浏览器本地视觉方案。");
    } catch (error) {
      setMessage(`本地方案恢复失败：${error.message}`);
    }
  };

  const clearLocalScene = () => {
    localStorage.removeItem(LOCAL_SCENE_STORAGE_KEY);
    setLocalSceneSavedAt(null);
    setMessage("已清除浏览器本地视觉方案。");
  };

  const saveVisualLibraryPreset = (name) => {
    const savedAt = new Date().toISOString();
    const entry = {
      id: `visual-${Date.now()}`,
      name,
      savedAt,
      scene: JSON.parse(JSON.stringify({ ...scene, visualPreset: visualPresetId })),
      assetManifest: JSON.parse(JSON.stringify(assetManifest)),
      theme,
      backgroundPreset,
      visualPresetId,
      cameraShotId,
      selectedModelId,
    };
    const nextLibrary = [entry, ...visualLibrary].slice(0, 20);
    try {
      localStorage.setItem(VISUAL_LIBRARY_STORAGE_KEY, JSON.stringify(nextLibrary));
      setVisualLibrary(nextLibrary);
      setMessage(`已将当前方案保存为“${name}”。`);
    } catch (error) {
      setMessage(`视觉方案保存失败：${error.message}`);
    }
  };

  const exportVisualLibrary = () => {
    if (visualLibrary.length === 0) {
      setMessage("视觉方案库为空，先保存至少一套方案再导出。");
      return;
    }
    const payload = {
      version: VISUAL_LIBRARY_FILE_VERSION,
      exportedAt: new Date().toISOString(),
      entries: visualLibrary,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sy-me-visual-library.json";
    link.click();
    URL.revokeObjectURL(url);
    setMessage(`已导出 ${visualLibrary.length} 套视觉方案。`);
  };

  const importVisualLibrary = async (file) => {
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      const candidates = Array.isArray(payload) ? payload : payload?.entries;
      if (!Array.isArray(candidates)) throw new Error("文件缺少 entries 方案列表");
      const importedAt = new Date().toISOString();
      const imported = candidates
        .filter((entry) => entry
          && typeof entry.name === "string"
          && entry.name.trim()
          && entry.scene
          && Array.isArray(entry.scene.models)
          && entry.scene.models.length > 0)
        .slice(0, 20)
        .map((entry, index) => ({
          ...entry,
          id: `visual-import-${Date.now()}-${index}`,
          name: entry.name.trim().slice(0, 80),
          savedAt: entry.savedAt || importedAt,
          scene: normalizeScene(entry.scene),
        }))
        .filter((entry) => hasRenderableModelUrl(entry.scene.models));
      if (imported.length === 0) throw new Error("没有包含有效模型的视觉方案");
      const nextLibrary = [...imported, ...visualLibrary].slice(0, 20);
      localStorage.setItem(VISUAL_LIBRARY_STORAGE_KEY, JSON.stringify(nextLibrary));
      setVisualLibrary(nextLibrary);
      setMessage(`已导入 ${imported.length} 套视觉方案，已合并到当前方案库。`);
    } catch (error) {
      setMessage(`视觉方案导入失败：${error.message}`);
    }
  };

  const applyVisualLibraryPreset = (entry) => {
    if (!entry?.scene || !Array.isArray(entry.scene.models) || entry.scene.models.length === 0) {
      setMessage("该方案缺少有效场景模型，无法应用。");
      return;
    }
    const normalizedEntryScene = normalizeScene(entry.scene);
    if (!hasRenderableModelUrl(normalizedEntryScene.models)) {
      setMessage("该方案缺少可预览的模型 URL，无法应用。");
      return;
    }
    const nextShotId = resolveCameraShotId(normalizedEntryScene, entry.cameraShotId);
    const nextScene = {
      ...normalizedEntryScene,
      camera: { ...normalizedEntryScene.camera, defaultShot: nextShotId },
    };
    replaceScene(nextScene);
    setTheme(entry.theme || entry.scene.theme || "studio");
    setBackgroundPreset(entry.backgroundPreset || "studio");
    setVisualPresetId(entry.visualPresetId || entry.scene.visualPreset || "custom");
    setCameraShotId(nextShotId);
    setSelectedModelId(resolveSelectedModelId(nextScene, entry.selectedModelId));
    setAssetManifest(normalizeAssetManifest(entry.assetManifest));
    setReports({});
    setModelHierarchies({});
    setModelSockets({});
    setSelectedNodeIds({});
    resetPreviewForModel();
    runtimeRef.current?.dispatch({
      type: "variant/set",
      payload: { id: nextScene.defaultVariant || "original" },
    });
    runtimeRef.current?.dispatch({
      type: "shot/set",
      payload: { id: nextShotId },
    });
    setMessage(`已应用视觉方案“${entry.name}”。`);
  };

  const deleteVisualLibraryPreset = (entryId) => {
    const nextLibrary = visualLibrary.filter((entry) => entry.id !== entryId);
    try {
      localStorage.setItem(VISUAL_LIBRARY_STORAGE_KEY, JSON.stringify(nextLibrary));
      setVisualLibrary(nextLibrary);
      setMessage("已删除视觉方案库中的方案。");
    } catch (error) {
      setMessage(`视觉方案删除失败：${error.message}`);
    }
  };

  const updateScene = (update) => {
    const selectedVariant = runtimeRef.current?.getState().variantId;
    commitScene((previous) => ({
      ...update(previous),
      defaultVariant: selectedVariant ?? previous.defaultVariant,
    }));
  };

  const updateVisualScene = (update) => {
    setVisualPresetId("custom");
    updateScene((previous) => ({
      ...update(previous),
      visualPreset: "custom",
    }));
  };

  const {
    handleModelFile,
    handleStagedModelAsset,
    handleBatchModelFiles,
    loadLocalModel,
    releaseModelUrl,
    releaseAllModelUrls,
    cancelModelLoads,
  } = useModelLoader({
    selectedModelId,
    sceneRef,
    updateScene,
    setBusy,
    setLoadProgress,
    setReports,
    setAssetManifest,
    setSelectedModelId,
    setSelectedNodeIds,
    setBatchQueue,
    setMessage,
    resetPreviewForModel,
    setKnifeView,
    localModelPresets: LOCAL_MODEL_PRESETS,
    workspaceMotion: WORKSPACE_HEADER_MOTION,
  });

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("assetToken");
    if (!token || handedOffAssetRef.current === token) return;
    const handoffTimer = window.setTimeout(() => {
      handedOffAssetRef.current = token;
      const session = consumeLocalAsset(token);
      if (!session?.file) {
        setMessage("资产目录中的本地文件会话已失效，请重新选择文件加载。");
        return;
      }
      const targetModelId = sceneRef.current.models.some((model) => model.id === selectedModelId)
        ? selectedModelId
        : sceneRef.current.models[0]?.id;
      if (!targetModelId) {
        setMessage("当前场景没有可用的模型槽位，请先新增模型槽位。");
        return;
      }
      setSelectedModelId(targetModelId);
      setMessage(`正在从资产目录加载“${session.file.name}”…`);
      handleStagedModelAsset(session, targetModelId);
    }, 0);
    return () => window.clearTimeout(handoffTimer);
  }, [handleStagedModelAsset, sceneRef, selectedModelId]);

  useEffect(() => {
    const showcaseId = new URLSearchParams(window.location.search).get("showcaseId");
    if (!showcaseId || handedOffShowcaseRef.current === showcaseId) return;
    const loadTimer = window.setTimeout(() => {
      handedOffShowcaseRef.current = showcaseId;
      const entry = getShowcaseLibraryEntry(showcaseId);
      if (!entry?.scene) {
        setMessage("没有找到对应的本地展厅方案，请先从场景库重新打开。 ");
        return;
      }

      const savedScene = normalizeScene(entry.scene);
      const staleLocalModels = savedScene.models.filter((model) => model.url?.startsWith("blob:"));
      const nextScene = {
        ...savedScene,
        models: savedScene.models.map((model) => model.url?.startsWith("blob:")
          ? { ...model, url: "", assetSource: "pending" }
          : model),
      };
      replaceScene(nextScene);
      setTheme(THEME_LABELS[nextScene.theme] ? nextScene.theme : "studio");
      setBackgroundPreset(nextScene.environment?.files ? "custom" : "studio");
      setVisualPresetId(VISUAL_PRESETS.some((preset) => preset.id === nextScene.visualPreset)
        ? nextScene.visualPreset
        : "custom");
      setCameraShotId(resolveCameraShotId(nextScene, nextScene.camera?.defaultShot));
      setSelectedModelId(resolveSelectedModelId(nextScene));
      setAssetManifest(normalizeAssetManifest(entry.assetManifest));
      setReports({});
      setModelHierarchies({});
      setModelSockets({});
      setSelectedNodeIds({});
      resetPreviewForModel();
      setMessage(staleLocalModels.length
        ? `已载入本地展厅方案“${entry.title || nextScene.title}”，${staleLocalModels.length} 个本地模型需要重新选择文件。`
        : `已载入本地展厅方案“${entry.title || nextScene.title}”。`);
    }, 0);
    return () => window.clearTimeout(loadTimer);
  }, [replaceScene, resetPreviewForModel, sceneRef]);

  const applyVisualPreset = (preset) => {
    const quality = findPreset(QUALITY_PRESETS, preset.quality);
    const particles = findPreset(PARTICLE_PRESETS, preset.particles);
    const colorGrade = findPreset(COLOR_GRADE_PRESETS, preset.colorGrade);
    const background = BACKGROUND_PRESETS.find((item) => item.id === preset.background);

    commitScene((previous) => {
      const themed = createHarvesterThemeScene(previous, preset.theme);
      const qualityEffects = quality.config.effects || {};
      return {
        ...themed,
        visualPreset: preset.id,
        defaultVariant: preset.variant,
        renderer: { ...themed.renderer, ...quality.config.renderer },
        environment: {
          ...themed.environment,
          ...(background ? { files: background.files } : {}),
        },
        camera: { ...themed.camera, defaultShot: preset.shot },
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
    });
    setTheme(preset.theme);
    setBackgroundPreset(preset.background);
    setVisualPresetId(preset.id);
    setCameraShotId(preset.shot);
    runtimeRef.current?.dispatch({ type: "variant/set", payload: { id: preset.variant } });
    runtimeRef.current?.dispatch({ type: "shot/set", payload: { id: preset.shot } });
    setMessage(`已应用“${preset.label}”视觉方案：${preset.description}`);
  };

  const selectCameraShot = (shotId) => {
    setCameraShotId(shotId);
    updateVisualScene((previous) => ({
      ...previous,
      camera: { ...previous.camera, defaultShot: shotId },
    }));
    runtimeRef.current?.dispatch({ type: "shot/set", payload: { id: shotId } });
  };

  const updateCameraShot = (shotId, patch) => {
    setCameraShotId(shotId);
    updateVisualScene((previous) => ({
      ...previous,
      camera: { ...previous.camera, defaultShot: shotId },
      shots: previous.shots.map((shot) => shot.id === shotId ? { ...shot, ...patch } : shot),
    }));
    runtimeRef.current?.dispatch({ type: "shot/set", payload: { id: shotId } });
  };

  const addCameraShot = (reference) => {
    const existingIds = new Set(scene.shots.map((shot) => shot.id));
    let index = scene.shots.length + 1;
    let id = `custom-shot-${index}`;
    while (existingIds.has(id)) {
      index += 1;
      id = `custom-shot-${index}`;
    }
    const nextShot = {
      id,
      label: `自定义镜头 ${index}`,
      position: [...(reference.position || [8, 4, 10])],
      target: [...(reference.target || [0, 1, 0])],
      durationMs: reference.durationMs ?? 1200,
    };
    updateVisualScene((previous) => ({
      ...previous,
      camera: { ...previous.camera, defaultShot: id },
      shots: [...previous.shots, nextShot],
    }));
    setCameraShotId(id);
    runtimeRef.current?.dispatch({ type: "shot/set", payload: { id } });
    setMessage(`已新增“${nextShot.label}”，可以继续编辑位置和观察目标。`);
  };

  const removeCameraShot = (shotId) => {
    if (scene.shots.length <= 1) {
      setMessage("至少保留一个镜头预设。");
      return;
    }
    const remaining = scene.shots.filter((shot) => shot.id !== shotId);
    const nextShotId = remaining[0].id;
    updateVisualScene((previous) => ({
      ...previous,
      camera: { ...previous.camera, defaultShot: nextShotId },
      shots: previous.shots.filter((shot) => shot.id !== shotId),
    }));
    setCameraShotId(nextShotId);
    runtimeRef.current?.dispatch({ type: "shot/set", payload: { id: nextShotId } });
    setMessage("已移除镜头预设。");
  };

  const updateActiveModelTransform = (patch) => {
    updateVisualScene((previous) => ({
      ...previous,
      models: previous.models.map((model) => model.id === activeModel?.id
        ? { ...model, ...patch }
        : model),
    }));
  };

  const updateActiveWarehouseModel = (patch) => {
    if (!scene.warehouse || !activeModel) return;
    updateVisualScene((previous) => ({
      ...previous,
      models: previous.models.map((model) => model.id === activeModel.id
        ? { ...model, ...patch }
        : model),
    }));
    setMessage(`已更新仓库资产“${activeModel.label || activeModel.id}”的空间配置。`);
  };

  const toggleWarehouseShell = (visible) => {
    if (!scene.warehouse) return;
    const defaultShell = createWarehouseScene().extensions.find((extension) => extension.type === "warehouse-shell");
    updateVisualScene((previous) => ({
      ...previous,
      extensions: visible
        ? [
          ...(previous.extensions || []).filter((extension) => extension.type !== "warehouse-shell"),
          defaultShell,
        ]
        : (previous.extensions || []).filter((extension) => extension.type !== "warehouse-shell"),
    }));
    setMessage(visible ? "已显示程序化仓库结构。" : "已隐藏程序化仓库结构。 ");
  };

  const focusWarehouseZone = (zone) => {
    if (!zone?.shotId) return;
    runtimeRef.current?.dispatch({ type: "autoplay/set", payload: { value: false } });
    runtimeRef.current?.dispatch({ type: "shot/set", payload: { id: zone.shotId } });
    setCameraShotId(zone.shotId);
    setMessage(`已切换到仓库分区“${zone.label}”。`);
  };

  const loadWarehouseTemplate = () => {
    cancelModelLoads();
    releaseAllModelUrls();
    if (backgroundUrlRef.current) URL.revokeObjectURL(backgroundUrlRef.current);
    backgroundUrlRef.current = null;
    replaceScene(createWarehouseWorkbenchScene());
    setTheme("studio");
    setBackgroundPreset("studio");
    setVisualPresetId("custom");
    setCameraShotId("hero");
    setSelectedModelId("warehouse-structure");
    setAssetManifest({ model: null, models: {}, background: null });
    setBatchQueue([]);
    setReports({});
    setModelHierarchies({});
    setModelSockets({});
    setSelectedNodeIds({});
    resetPreviewForModel();
    setMessage("已载入仓库资产工作台模板，请先加载仓库结构或批量加入设备。 ");
  };

  const resetActiveModelTransform = () => {
    updateActiveModelTransform({
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: 1,
      autoFrame: false,
    });
    setMessage("已重置当前模型变换。");
  };

  const applyMotionPreset = (preset) => {
    const tracks = activeMotionModel?.motionTracks || [];
    const rates = Object.fromEntries(tracks.map((track) => [
      track.id,
      track.kind === "rotation" ? preset.rotationRate : preset.parallelRate,
    ]));
    const directions = Object.fromEntries(
      tracks
        .filter((track) => track.kind === "rotation")
        .map((track) => [track.id, preset.direction])
    );
    setMotionPreview((state) => ({
      ...state,
      playing: preset.playing && hasBoundMotion,
      clipPlaying: preset.playing && hasClipMotion,
      rates: { ...state.rates, ...rates },
      directions: { ...state.directions, ...directions },
      resetVersion: state.resetVersion + 1,
    }));
    if (activeMotionModel) {
      updateScene((previous) => ({
        ...previous,
        models: previous.models.map((model) => model.id === activeMotionModel.id
          ? {
            ...model,
            motionTracks: model.motionTracks.map((track) => ({
              ...track,
              rate: rates[track.id] ?? track.rate,
              ...(track.kind === "rotation" && { direction: preset.direction }),
            })),
          }
          : model),
      }));
    }
    setMessage(`已应用“${preset.label}”动作方案。`);
  };

  const setMaterialOverrides = (nextOverrides) => {
    updateScene((previous) => {
      const currentModel = previous.models.find((model) => model.id === activeModel?.id);
      const resolved = typeof nextOverrides === "function"
        ? nextOverrides(currentModel?.materialOverrides || [])
        : nextOverrides;
      return {
        ...previous,
        models: previous.models.map((model) => model.id === activeModel?.id
          ? { ...model, materialOverrides: resolved.length > 0 ? resolved : undefined }
          : model),
      };
    });
    setMessage("已更新局部材质覆盖配置。");
  };

  const setMotionDefinitions = (definitions) => {
    resetPreviewForModel();
    updateScene((previous) => ({
      ...setKnifeView(previous, definitions.length > 0),
      models: previous.models.map((model) => model.id === activeModel?.id
        ? { ...model, motionTracks: definitions.length > 0 ? definitions : undefined }
        : model),
    }));
    setMessage(definitions.length > 0 ? `已配置 ${definitions.length} 个可选动作。` : "已清空当前模型的动作绑定。");
  };

  const exportScene = () => {
    const defaultVariant = runtimeRef.current?.getState().variantId ?? scene.defaultVariant;
    const models = scene.models.map((model) => {
      let nextModel = model.motionTracks?.length > 0
        ? {
          ...model,
          motionTracks: model.motionTracks.map((track) => ({
            ...track,
            rate: motionPreview.rates[track.id] ?? track.rate,
            ...(track.kind === "rotation" && {
              direction: motionPreview.directions[track.id] ?? track.direction ?? 1,
            }),
          })),
        }
        : model;
      if (model.id === activeModel?.id && motionPreview.clipId) {
        nextModel = {
          ...nextModel,
          clipAnimation: {
            clipId: motionPreview.clipId,
            rate: motionPreview.clipRate ?? 1,
            playing: false,
          },
        };
      }
      return nextModel;
    });
    downloadScene({ ...scene, models, defaultVariant }, assetManifest);
  };

  const exportAsShowcase = () => {
    const defaultVariant = runtimeRef.current?.getState().variantId ?? scene.defaultVariant;
    const showcaseScene = buildShowcaseExportScene({
      ...scene,
      defaultVariant,
      kind: "showcase",
      machine: { ...(scene.machine || {}), enabled: false },
    }, {
      id: scene.id || `showcase-${Date.now()}`,
      title: scene.title || "展厅场景",
    });
    saveShowcaseLibraryEntry({
      id: showcaseScene.id,
      title: showcaseScene.title,
      detail: `${showcaseScene.hotspots?.length || 0} 热点 · ${showcaseScene.shots?.length || 0} 镜头`,
      scene: showcaseScene,
      to: `/viewer/${showcaseScene.id}`,
    });
    downloadScene(showcaseScene, assetManifest);
    downloadShowcasePack(showcaseScene, {
      title: showcaseScene.title,
      note: "asset-workbench showcase export",
    });
    setMessage(`已导出展厅方案与演示包「${showcaseScene.title}」，可在场景库或 /viewer/${showcaseScene.id} 打开。`);
  };

  const updateHotspot = (hotspotId, patch) => {
    updateVisualScene((previous) => ({
      ...previous,
      hotspots: (previous.hotspots || []).map((spot) => (
        spot.id === hotspotId ? { ...spot, ...patch } : spot
      )),
    }));
  };

  const addHotspot = () => {
    const existingIds = new Set((scene.hotspots || []).map((spot) => spot.id));
    let index = (scene.hotspots || []).length + 1;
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
      shotId: scene.camera?.defaultShot || scene.shots?.[0]?.id,
      panel: {
        title: `热点 ${index}`,
        body: "在此填写产品讲解文案。",
      },
    };
    updateVisualScene((previous) => ({
      ...previous,
      hotspots: [...(previous.hotspots || []), nextHotspot],
    }));
    setSelectedHotspotId(id);
    setMessage(`已新增热点「${nextHotspot.label}」。`);
  };

  const removeHotspot = (hotspotId) => {
    updateVisualScene((previous) => ({
      ...previous,
      hotspots: (previous.hotspots || []).filter((spot) => spot.id !== hotspotId),
    }));
    setSelectedHotspotId((current) => (current === hotspotId ? null : current));
    setMessage("已删除热点。");
  };

  const updateTour = (patch) => {
    updateVisualScene((previous) => {
      const currentTour = previous.tour || {};
      const nextTour = {
        enabled: true,
        loop: true,
        intervalMs: 3800,
        autoStart: false,
        shotIds: (previous.shots || []).map((shot) => shot.id),
        ...currentTour,
        ...patch,
      };
      return { ...previous, tour: nextTour };
    });
  };

  const moveTourShot = (index, direction) => {
    updateVisualScene((previous) => {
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

  const themeOptions = useMemo(() => Object.keys(HARVESTER_THEMES), []);

  const handleBackgroundFile = (file) => {
    if (!file) return;
    const format = file.name.toLowerCase().split(".").pop();
    if (!['hdr', 'exr'].includes(format)) {
      setMessage("背景文件建议使用 HDR 或 EXR 格式。\n");
      return;
    }
    if (backgroundUrlRef.current) URL.revokeObjectURL(backgroundUrlRef.current);
    const objectUrl = URL.createObjectURL(file);
    backgroundUrlRef.current = objectUrl;
    setBackgroundPreset("custom");
    setVisualPresetId("custom");
    setAssetManifest((previous) => ({
      ...previous,
      background: { fileName: file.name, format },
    }));
    updateVisualScene((previous) => ({
      ...previous,
      environment: { ...previous.environment, files: objectUrl },
    }));
    setMessage(`${file.name} 已作为环境背景替换。`);
  };

  const handleThemeChange = (nextTheme) => {
    setTheme(nextTheme);
    setBackgroundPreset(nextTheme);
    updateVisualScene((previous) => createHarvesterThemeScene(previous, nextTheme));
    setMessage(`已切换到“${THEME_LABELS[nextTheme]}”视觉主题。`);
  };

  const handleBackgroundPreset = (preset) => {
    if (backgroundUrlRef.current) URL.revokeObjectURL(backgroundUrlRef.current);
    backgroundUrlRef.current = null;
    setBackgroundPreset(preset.id);
    setVisualPresetId("custom");
    setAssetManifest((previous) => ({ ...previous, background: null }));
    updateVisualScene((previous) => ({
      ...previous,
      environment: { ...previous.environment, files: preset.files },
    }));
    setMessage(`已选择“${preset.label}”作为环境背景。`);
  };

  const selectModelSlot = (modelId) => {
    if (modelId === selectedModelId) return;
    setSelectedModelId(modelId);
    setSelectedNodeIds({});
    resetPreviewForModel();
    const model = scene.models.find((entry) => entry.id === modelId);
    setMessage(`已选中模型槽位“${model?.label || modelId}”，后续加载会替换该槽位。`);
  };

  const openLocalModelPicker = (modelId = selectedModelId, accept = ".glb,.gltf,.fbx,.obj,.stl,.ply,.dae") => {
    if (!modelId || busy) return;
    modelInputTargetRef.current = modelId;
    setSelectedModelId(modelId);
    setModelAccept(accept);
    modelInputRef.current?.click();
  };

  const addModelSlot = () => {
    const existingIds = new Set(scene.models.map((model) => model.id));
    let index = scene.models.length + 1;
    let id = `model-${index}`;
    while (existingIds.has(id)) {
      index += 1;
      id = `model-${index}`;
    }
    const nextModel = {
      id,
      assetId: id,
      label: `待加载模型 ${index}`,
      url: "",
      position: [scene.models.length * 1.8, 0, 0],
      rotation: [0, 0, 0],
      scale: 1,
      visible: true,
      variantTarget: false,
      parentId: null,
      assemblyId: null,
      assetFormat: "",
      assetSource: "pending",
      ...(scene.kind === "warehouse"
        ? { warehouseRole: "machine", warehouseZoneId: "display" }
        : {}),
    };
    updateScene((previous) => ({ ...previous, models: [...previous.models, nextModel] }));
    setSelectedModelId(id);
    setMessage(`已新增“${nextModel.label}”，请选择本地 GLB / GLTF 文件。`);
    openLocalModelPicker(id, ".glb,.gltf");
  };

  const removeModelSlot = (modelId) => {
    if (scene.models.length <= 1) {
      setMessage("至少保留一个模型槽位。可先新增槽位，再移除当前模型。");
      return;
    }
    const remaining = scene.models.filter((model) => model.id !== modelId);
    const nextSelectedId = selectedModelId === modelId ? remaining[0].id : selectedModelId;
    releaseModelUrl(modelId);
    updateScene((previous) => ({
      ...previous,
      models: previous.models
        .filter((model) => model.id !== modelId)
        .map((model) => model.parentId === modelId
          ? { ...model, parentId: null, assemblyId: null }
          : model),
    }));
    setReports((previous) => {
      const next = { ...previous };
      delete next[modelId];
      return next;
    });
    setModelHierarchies((previous) => {
      const next = { ...previous };
      delete next[modelId];
      return next;
    });
    setModelSockets((previous) => {
      const next = { ...previous };
      delete next[modelId];
      return next;
    });
    setSelectedNodeIds((previous) => {
      const next = { ...previous };
      delete next[modelId];
      return next;
    });
    setAssetManifest((previous) => {
      const models = { ...(previous.models || {}) };
      delete models[modelId];
      return {
        ...previous,
        model: models[nextSelectedId] || null,
        models,
      };
    });
    setSelectedModelId(nextSelectedId);
    resetPreviewForModel();
    setMessage("已移除模型槽位。导出场景时将不再包含该模型。");
  };

  const toggleModelSlotVisibility = (modelId) => {
    updateScene((previous) => ({
      ...previous,
      models: previous.models.map((model) => model.id === modelId
        ? { ...model, visible: model.visible === false }
        : model),
    }));
  };

  const setModelParent = (modelId, parentId) => {
    if (modelId === parentId) {
      setMessage("模型不能将自己设置为父模型。");
      return;
    }
    const modelsById = new Map(sceneRef.current.models.map((model) => [model.id, model]));
    let cursor = parentId;
    while (cursor) {
      if (cursor === modelId) {
        setMessage("不能将当前模型挂到自己的子模型下。");
        return;
      }
      cursor = modelsById.get(cursor)?.parentId || null;
    }
    const parent = parentId ? modelsById.get(parentId) : null;
    const assemblyId = parentId ? (parent?.assemblyId || parent?.id || null) : null;
    updateScene((previous) => ({
      ...previous,
      models: previous.models.map((model) => model.id === modelId
        ? { ...model, parentId: parentId || null, assemblyId }
        : model),
    }));
    setMessage(parentId ? "已建立模型父子装配关系。" : "已解除当前模型的父级关系。");
  };

  const applyAssemblyPreset = (entry) => {
    if (!entry?.models?.length) {
      setMessage("该装配方案没有有效的部件配置，无法应用。");
      return;
    }
    const presetModels = normalizeModelCollection(entry.models);
    if (presetModels.length === 0) {
      setMessage("该装配方案没有可用的部件配置，无法应用。");
      return;
    }
    const currentModels = sceneRef.current.models;
    const usedCurrentIds = new Set();
    const targetIds = new Map();
    const findMatch = (snapshot) => {
      const exact = currentModels.find((model) => model.id === snapshot.id && !usedCurrentIds.has(model.id));
      if (exact) return exact;
      const byAssetId = currentModels.find((model) =>
        (model.assetId || model.id) === snapshot.assetId && !usedCurrentIds.has(model.id)
      );
      if (byAssetId) return byAssetId;
      return currentModels.find((model) =>
        (model.label || model.id) === snapshot.label && !usedCurrentIds.has(model.id)
      );
    };

    presetModels.forEach((snapshot) => {
      const target = findMatch(snapshot);
      if (target) {
        usedCurrentIds.add(target.id);
        targetIds.set(snapshot.id, target.id);
      }
    });

    if (targetIds.size === 0) {
      setMessage("当前模型槽位与该装配方案没有可匹配的部件。");
      return;
    }

    updateVisualScene((previous) => ({
      ...previous,
      models: previous.models.map((model) => {
        const snapshot = presetModels.find((item) => targetIds.get(item.id) === model.id);
        if (!snapshot) return model;
        const parentId = snapshot.parentId ? targetIds.get(snapshot.parentId) || null : null;
        const assemblyId = snapshot.assemblyId ? targetIds.get(snapshot.assemblyId) || null : null;
        return {
          ...model,
          parentId,
          assemblyId,
          position: [...(snapshot.position || [0, 0, 0])],
          rotation: [...(snapshot.rotation || [0, 0, 0])],
          scale: snapshot.scale ?? 1,
          visible: snapshot.visible !== false,
        };
      }),
    }));
    setSelectedNodeIds({});
    setMessage(`已应用装配方案“${entry.name}”，匹配 ${targetIds.size}/${presetModels.length} 个部件。`);
  };

  const alignModelSockets = (request) => {
    const transform = sceneApiRef.current?.alignSocket?.(request);
    if (!transform) {
      setMessage("当前模型尚未完成加载，或找不到对应挂载点。");
      return;
    }
    updateVisualScene((previous) => ({
      ...previous,
      models: previous.models.map((model) => model.id === request.childId
        ? { ...model, ...transform, autoFrame: false }
        : model),
    }));
    setMessage("已按挂载点自动对齐当前部件，并关闭自动落地偏移。");
  };

  const updateActiveNodeVisibility = (modelId, nodeId, nextHidden) => {
    if (!modelId || !nodeId || !sceneRef.current.models.some((model) => model.id === modelId)) return;
    updateVisualScene((previous) => ({
      ...previous,
      models: previous.models.map((model) => model.id === modelId
        ? {
          ...model,
          nodeVisibility: {
            ...(model.nodeVisibility || {}),
            [nodeId]: !nextHidden,
          },
        }
        : model),
    }));
    setMessage(nextHidden ? "已隐藏当前节点。" : "已显示当前节点。");
  };

  const selectModelNode = (modelId, nodeId, { multi = false } = {}) => {
    setSelectedModelId(modelId);
    setSelectedNodeIds((previous) => {
      const current = previous[modelId] || [];
      const next = multi
        ? current.includes(nodeId)
          ? current.filter((id) => id !== nodeId)
          : [...current, nodeId]
        : [nodeId];
      return multi ? { ...previous, [modelId]: next } : { [modelId]: next };
    });
    const node = modelHierarchies[modelId]?.find((item) => item.id === nodeId);
    setMessage(`${multi ? "已更新多选" : "已选择"}节点“${node?.name || nodeId}”。`);
  };

  const isolateActiveNode = (modelId, nodeId) => {
    if (!modelId || !nodeId) return;
    const nodes = modelHierarchies[modelId] || [];
    const nextVisibility = Object.fromEntries(nodes.map((node) => [
      node.id,
      node.id === nodeId
        || node.id.startsWith(`${nodeId}/`)
        || nodeId.startsWith(`${node.id}/`),
    ]));
    updateVisualScene((previous) => ({
      ...previous,
      models: previous.models.map((model) => model.id === modelId
        ? { ...model, nodeVisibility: nextVisibility }
        : model),
    }));
    setMessage("已隔离当前节点及其父子链。点击“恢复全部节点”可撤销。");
  };

  const resetActiveNodeVisibility = (modelId) => {
    if (!modelId) return;
    updateVisualScene((previous) => ({
      ...previous,
      models: previous.models.map((model) => model.id === modelId
        ? { ...model, nodeVisibility: undefined }
        : model),
    }));
    setMessage("已恢复当前模型的全部节点显示。");
  };

  const applyActiveNodeTransformDelta = (delta) => {
    const modelId = activeModel?.id;
    const selected = selectedNodeIds[modelId] || [];
    if (!modelId || selected.length === 0) return;
    updateVisualScene((previous) => ({
      ...previous,
      models: previous.models.map((model) => {
        if (model.id !== modelId) return model;
        const nextDeltas = { ...(model.nodeTransformDeltas || {}) };
        selected.forEach((nodeId) => {
          const current = nextDeltas[nodeId] || {
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: 1,
          };
          nextDeltas[nodeId] = {
            position: [0, 1, 2].map((index) =>
              (current.position?.[index] || 0) + (delta.position?.[index] || 0)),
            rotation: [0, 1, 2].map((index) =>
              (current.rotation?.[index] || 0) + (delta.rotation?.[index] || 0)),
            scale: Math.max(0.01, (current.scale ?? 1) * (delta.scale ?? 1)),
          };
        });
        return { ...model, nodeTransformDeltas: nextDeltas };
      }),
    }));
    setMessage(`已对 ${selected.length} 个节点应用批量变换。`);
  };

  const resetActiveNodeTransforms = () => {
    const modelId = activeModel?.id;
    const selected = selectedNodeIds[modelId] || [];
    if (!modelId || selected.length === 0) return;
    updateVisualScene((previous) => ({
      ...previous,
      models: previous.models.map((model) => {
        if (model.id !== modelId) return model;
        const nextDeltas = { ...(model.nodeTransformDeltas || {}) };
        selected.forEach((nodeId) => delete nextDeltas[nodeId]);
        return {
          ...model,
          nodeTransformDeltas: Object.keys(nextDeltas).length > 0 ? nextDeltas : undefined,
        };
      }),
    }));
    setMessage(`已恢复 ${selected.length} 个选中节点的局部变换。`);
  };

  const resetModel = () => {
    releaseModelUrl(selectedModelId);
    resetPreviewForModel();
    updateScene((previous) => {
      const models = previous.models.map((model) => model.id === selectedModelId
        ? {
          ...model,
          url: DEMO_MODEL_URL,
          label: "示例模型（可替换）",
          assetFormat: "glb",
          assetSource: "demo",
          autoFrame: false,
          nodeVisibility: undefined,
          nodeTransformDeltas: undefined,
          motionTracks: undefined,
        }
        : model);
      return setKnifeView({ ...previous, models }, models.some((model) => model.motionTracks?.length > 0));
    });
    setAssetManifest((previous) => {
      const models = { ...(previous.models || {}) };
      delete models[selectedModelId];
      return {
        ...previous,
        model: Object.values(models)[0] || null,
        models,
      };
    });
    setReports((previous) => {
      const next = { ...previous };
      delete next[selectedModelId];
      return next;
    });
    setModelHierarchies((previous) => {
      const next = { ...previous };
      delete next[selectedModelId];
      return next;
    });
    setModelSockets((previous) => {
      const next = { ...previous };
      delete next[selectedModelId];
      return next;
    });
    setSelectedNodeIds((previous) => {
      const next = { ...previous };
      delete next[selectedModelId];
      return next;
    });
    setMessage(`已将当前槽位“${activeModel?.label || selectedModelId}”恢复为示例模型。`);
  };

  const focusToolGroup = (groupId) => {
    const groupKey = groupId.replace("asset-tool-", "");
    setToolboxOpenState(() => ({ workflow: false, motion: false, visual: false, [groupKey]: true }));
    const group = document.getElementById(groupId);
    if (!group) return;
    group.open = true;
    group.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleToolboxToggle = (groupKey, event) => {
    const isOpen = event.currentTarget.open;
    setToolboxOpenState((previous) => ({ ...previous, [groupKey]: isOpen }));
  };

  const updateToolboxVisibility = (groupKey, visible) => {
    if (!visible && toolboxVisibility[groupKey]
      && Object.values(toolboxVisibility).filter(Boolean).length === 1) {
      setMessage("至少保留一个工具组显示。");
      return;
    }
    setToolboxVisibility((previous) => ({ ...previous, [groupKey]: visible }));
  };

  const resetToolboxPreferences = () => {
    setToolboxVisibility(DEFAULT_TOOLBOX_VISIBILITY);
    setToolboxOpenState(DEFAULT_TOOLBOX_OPEN_STATE);
    setCompactToolbox(false);
    setMessage("已恢复工具箱默认显示和展开状态。");
  };

  return (
    <div className="asset-workbench">
      <SceneViewer
        scene={scene}
        ui={{
          header: false,
          dock: false,
          models: false,
          nodes: false,
          performance: false,
          machine: false,
          themeControl: false,
          utility: false,
          gestureHint: true,
        }}
        onRuntimeReady={handleRuntimeReady}
        onModelInspect={handleModelInspect}
        onModelStatus={setModelStatus}
        onPerformance={setPerformance}
        onCaptureReady={handleCaptureReady}
        onSceneApiReady={handleSceneApiReady}
        selectedNodeIds={selectedNodeIds}
        onNodeSelect={selectModelNode}
        motionPreview={(() => {
          const previewModel = activeMotionModel || activeModel;
          return previewModel ? { ...motionPreview, modelId: previewModel.id } : null;
        })()}
        vehicleMotion={{ ...(scene.vehicleMotion || {}), resetVersion: vehicleMotionResetVersion }}
        onVehicleMotionStop={() => updateVehicleMotion({ playing: false })}
      />

      <aside className={`asset-workbench-panel ${compactToolbox ? "is-compact" : ""} ${panelOpen ? "" : "is-collapsed"}`}>
        <div className="asset-workbench-title">
          <div className="asset-workbench-title-copy">
            <ProductRouteTrail current={scene.kind === "warehouse" ? "仓库资产工作台" : "资产工作台"} />
            <span>{scene.kind === "warehouse" ? "农机仓库资产工作台" : "收获机视觉工作台"}</span>
          </div>
          <PageThemeControl className="asset-page-theme-control" label="主题" />
          <small>Asset Lab</small>
          <button
            type="button"
            className="asset-workbench-panel-toggle"
            aria-expanded={panelOpen}
            aria-label={panelOpen ? "收起工作台控制面板" : "展开工作台控制面板"}
            title={panelOpen ? "收起工作台控制面板，专注查看模型" : "展开工作台控制面板"}
            onClick={() => setPanelOpen((value) => !value)}
          >
            {panelOpen ? "收起" : "展开工作台"}
          </button>
        </div>

        <nav className="asset-toolbox-nav" aria-label="工作台工具箱">
          <span>工具箱</span>
          <button
            type="button"
            aria-controls="asset-tool-workflow"
            aria-expanded={toolboxOpenState.workflow}
            onClick={() => focusToolGroup("asset-tool-workflow")}
          >工作流</button>
          <button
            type="button"
            aria-controls="asset-tool-motion"
            aria-expanded={toolboxOpenState.motion}
            onClick={() => focusToolGroup("asset-tool-motion")}
          >动作检查</button>
          <button
            type="button"
            aria-controls="asset-tool-visual"
            aria-expanded={toolboxOpenState.visual}
            onClick={() => focusToolGroup("asset-tool-visual")}
          >视觉镜头</button>
          <button
            type="button"
            className={compactToolbox ? "is-active" : ""}
            onClick={() => setCompactToolbox((value) => !value)}
          >
            {compactToolbox ? "标准模式" : "紧凑模式"}
          </button>
          <button
            type="button"
            className={toolboxSettingsOpen ? "is-active" : ""}
            onClick={() => setToolboxSettingsOpen((value) => !value)}
          >
            工具设置
          </button>
        </nav>

        {toolboxSettingsOpen && (
          <ToolboxSettingsPanel
            visibility={toolboxVisibility}
            onChange={updateToolboxVisibility}
            onReset={resetToolboxPreferences}
          />
        )}

        {busy && loadProgress && (
          <div className="asset-load-progress" role="status" aria-live="polite">
            <div className="asset-load-progress-heading">
              <strong>{loadProgress.kind === "batch" ? "批量加载" : "模型加载"}</strong>
              <span>{loadProgress.completed}/{loadProgress.total}</span>
            </div>
            <progress value={loadProgress.completed} max={loadProgress.total} />
            <div className="asset-load-progress-footer">
              <small>{loadProgress.phase === "inspect" ? "正在检查文件" : loadProgress.phase === "finishing" ? "正在整理场景" : "正在读取模型"} · {loadProgress.label}</small>
              <button type="button" onClick={() => cancelModelLoads()}>取消</button>
            </div>
          </div>
        )}

        {toolboxVisibility.workflow && (
        <details
          id="asset-tool-workflow"
          className="asset-tool-group"
          open={toolboxOpenState.workflow}
          onToggle={(event) => handleToolboxToggle("workflow", event)}
        >
          <summary>
            <span>工作流工具</span>
            <small>快捷操作 · 模型 · 装配 · 节点 · 加载</small>
          </summary>
          <div className="asset-tool-group-content">
        <section className="asset-action-center" aria-label="工作台快捷操作">
          <h3>快捷操作</h3>
          <p className="asset-workbench-hint">部件动作与整车行驶分开控制：这里播放的是轮组、割台等已绑定的部件动作。</p>
          <div className="asset-action-grid">
            <button
              type="button"
              className="asset-primary-button"
              disabled={!hasMotionControls}
              onClick={playAllMotion}
            >
              ▶ 播放部件动作
            </button>
            <button
              type="button"
              className="asset-secondary-button"
              disabled={!hasMotionControls}
              onClick={pauseAllMotion}
            >
              ❚❚ 暂停部件动作
            </button>
            <button
              type="button"
              className="asset-secondary-button"
              disabled={!hasMotionControls}
              onClick={resetAllMotion}
            >
              ↺ 复位部件动作
            </button>
            <button
              type="button"
              className={`asset-secondary-button ${motionPreview.diagnostics ? "is-active" : ""}`}
              disabled={!activeMotionModel}
              onClick={() => setMotionPreview((state) => ({ ...state, diagnostics: !state.diagnostics }))}
            >
              {motionPreview.diagnostics ? "隐藏诊断轴" : "显示诊断轴"}
            </button>
          </div>
          <input
            ref={sceneInputRef}
            type="file"
            accept=".scene.json,application/json"
            hidden
            onChange={(event) => {
              handleSceneFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <div className="asset-action-grid asset-config-actions">
            <button type="button" className="asset-secondary-button" disabled={busy} onClick={() => sceneInputRef.current?.click()}>
              导入场景配置
            </button>
            <button type="button" className="asset-secondary-button" disabled={busy} onClick={exportScene}>
              导出场景配置
            </button>
            <button type="button" className="asset-secondary-button" disabled={busy} onClick={exportAsShowcase}>
              导出为展厅场景
            </button>
            <button type="button" className="asset-secondary-button" disabled={busy} onClick={resetWorkspace}>
              恢复完整默认
            </button>
            <button type="button" className="asset-secondary-button" disabled={busy} onClick={loadWarehouseTemplate}>
              载入仓库模板
            </button>
            <button type="button" className="asset-secondary-button" disabled={busy} onClick={captureScene}>
              导出当前画面
            </button>
          </div>
          <div className="asset-action-grid asset-history-actions">
            <button type="button" className="asset-secondary-button" disabled={!canUndo} onClick={undoScene}>
              ↶ 撤销
            </button>
            <button type="button" className="asset-secondary-button" disabled={!canRedo} onClick={redoScene}>
              ↷ 重做
            </button>
          </div>
          <div className="asset-action-subgroup">
            <span className="asset-tuning-label">本地视觉方案</span>
            <div className="asset-action-grid">
              <button type="button" className="asset-secondary-button" onClick={saveLocalScene}>
                保存方案
              </button>
              <button type="button" className="asset-secondary-button" disabled={!localSceneSavedAt} onClick={restoreLocalScene}>
                恢复方案
              </button>
              <button type="button" className="asset-secondary-button" disabled={!localSceneSavedAt} onClick={clearLocalScene}>
                清除方案
              </button>
            </div>
            <p className="asset-workbench-hint">
              {localSceneSavedAt
                ? `最近保存：${new Date(localSceneSavedAt).toLocaleString("zh-CN")}`
                : "尚未保存本地方案；模型文件本身仍需单独保留。"}
            </p>
          </div>
          <div className="asset-workbench-status" role="status">
            <span>模型<strong>{activeModel?.label || "未加载"}</strong></span>
            <span>动作<strong>{hasBoundMotion ? `${boundTrackIds.length} 个已绑定` : "未绑定"}</strong></span>
            <span>片段<strong>{report?.animations || 0}</strong></span>
          </div>
          <div className="asset-action-subgroup">
            <span className="asset-tuning-label">动作方案</span>
            <div className="asset-theme-list">
              {MOTION_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={!hasMotionControls}
                  onClick={() => applyMotionPreset(preset)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <ScenePerformancePanel
          stats={performance}
          scene={scene}
          modelStatus={modelStatus}
          onOptimize={optimizePerformance}
          onRestoreQuality={restoreQuality}
          onAutoOptimize={autoOptimizeScene}
        />

        <section className="asset-model-slots">
          <h3>模型资产管理</h3>
          <p className="asset-workbench-hint">先选择模型槽位，再加载或替换文件；支持单模型、多模型和不同格式混合。</p>
          <div className="asset-model-slot-list">
            {scene.models.map((model) => {
              const format = model.assetFormat || model.url?.split(".").pop() || "";
              const hasModel = Boolean(model.url);
              const isSelected = model.id === selectedModelId;
              return (
                <div key={model.id} className={`asset-model-slot ${isSelected ? "is-selected" : ""}`}>
                  <button
                    type="button"
                    className="asset-model-slot-select"
                    onClick={() => selectModelSlot(model.id)}
                  >
                    <strong>{model.label || model.id}</strong>
                    <small>{hasModel ? format.toUpperCase() : "未加载"} · {model.visible === false ? "已隐藏" : "可见"}{isSelected ? " · 当前" : ""}</small>
                  </button>
                  <div className="asset-model-slot-actions">
                    <button
                      type="button"
                      className="asset-model-slot-load"
                      disabled={busy}
                      onClick={() => openLocalModelPicker(model.id, ".glb,.gltf")}
                    >
                      {hasModel ? "替换" : "加载"}
                    </button>
                    <button
                      type="button"
                      title={model.visible === false ? "显示模型" : "隐藏模型"}
                      aria-label={`${model.visible === false ? "显示" : "隐藏"}${model.label || model.id}`}
                      onClick={() => toggleModelSlotVisibility(model.id)}
                    >
                      {model.visible === false ? "显示" : "隐藏"}
                    </button>
                    <button
                      type="button"
                      title="移除模型槽位"
                      aria-label={`移除${model.label || model.id}`}
                      disabled={scene.models.length <= 1}
                      onClick={() => removeModelSlot(model.id)}
                    >
                      移除
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <button type="button" className="asset-secondary-button" onClick={addModelSlot} disabled={busy}>
            ＋ 新增模型槽位
          </button>
        </section>

        <VehicleMotionPanel
          config={scene.vehicleMotion}
          onChange={updateVehicleMotion}
          onReset={resetVehicleMotion}
        />

        <WarehouseAssetPanel
          scene={scene}
          model={activeModel}
          onUpdateModel={updateActiveWarehouseModel}
          onToggleShell={toggleWarehouseShell}
          onFocusZone={focusWarehouseZone}
          onLoadTemplate={loadWarehouseTemplate}
        />

        <ModelAssemblyPanel
          models={scene.models}
          selectedModelId={selectedModelId}
          modelSockets={modelSockets}
          onSelectModel={selectModelSlot}
          onParentChange={setModelParent}
          onAlignSockets={alignModelSockets}
        />

        <AssemblyPresetPanel
          models={scene.models}
          onApply={applyAssemblyPreset}
          onMessage={setMessage}
        />

        <ModelTransformPanel
          model={activeModel}
          onUpdate={updateActiveModelTransform}
          onReset={resetActiveModelTransform}
        />

        <ModelHierarchyPanel
          model={activeModel}
          nodes={modelHierarchies[activeModel?.id] || report?.nodeHierarchy || []}
          selectedNodeIds={selectedNodeIds[activeModel?.id] || []}
          onSelectNode={(nodeId, options) => selectModelNode(activeModel.id, nodeId, options)}
          onToggleVisibility={(nodeId, nextHidden) => updateActiveNodeVisibility(activeModel?.id, nodeId, nextHidden)}
          onIsolate={(nodeId) => isolateActiveNode(activeModel?.id, nodeId)}
          onReset={() => resetActiveNodeVisibility(activeModel?.id)}
        />

        <ModelNodeTransformPanel
          selectedCount={selectedNodeIds[activeModel?.id]?.length || 0}
          onApplyDelta={applyActiveNodeTransformDelta}
          onReset={resetActiveNodeTransforms}
        />

        <section>
          <h3>文件预处理与加载</h3>
          <p className="asset-workbench-hint">当前加载目标：{activeModel?.label || "未选择模型槽位"}。先按格式选择入口，再检查网格、材质、动画和可预览性。</p>
          <input
            ref={modelInputRef}
            type="file"
            accept={modelAccept}
            hidden
            onChange={(event) => {
              handleModelFile(event.target.files?.[0], modelInputTargetRef.current || selectedModelId);
              modelInputTargetRef.current = null;
              event.target.value = "";
            }}
          />
          <input
            ref={batchModelInputRef}
            type="file"
            accept=".glb,.gltf"
            multiple
            hidden
            onChange={(event) => {
              handleBatchModelFiles(event.target.files, { layout: batchLayout });
              event.target.value = "";
            }}
          />
          <div className="asset-format-list">
            {MODEL_FORMAT_BUTTONS.map((item) => (
              <button
                key={item.id}
                className={item.id === "all" ? "is-wide" : ""}
                onClick={() => {
                  openLocalModelPicker(selectedModelId, item.accept);
                }}
                disabled={busy}
              >
                {item.id === "all" && busy ? "正在检查…" : item.label}
              </button>
            ))}
          </div>
          <div className="asset-file-load-primary">
            <button
              type="button"
              className="asset-primary-button"
              disabled={busy || !selectedModelId}
              onClick={() => openLocalModelPicker(selectedModelId, ".glb,.gltf")}
            >
              选择本地 GLB / GLTF
            </button>
            <span>当前目标：{activeModel?.label || "未选择模型槽位"}</span>
          </div>
          <div className="asset-batch-layout-toggle" role="group" aria-label="批量加载布局">
            <button
              type="button"
              className={batchLayout === "assemble" ? "is-active" : ""}
              disabled={busy}
              title="各模型 identity + 关闭逐件落地，按 GLB 内嵌世界坐标拼装"
              onClick={() => setBatchLayout("assemble")}
            >
              按原坐标装配
            </button>
            <button
              type="button"
              className={batchLayout === "sideBySide" ? "is-active" : ""}
              disabled={busy}
              title="沿 X 轴并排展开，适合无关模型对比"
              onClick={() => setBatchLayout("sideBySide")}
            >
              并排对比
            </button>
          </div>
          <button
            type="button"
            className="asset-secondary-button"
            disabled={busy}
            onClick={() => batchModelInputRef.current?.click()}
          >
            批量选择 GLB / GLTF
          </button>
          <p className="asset-workbench-hint">
            {batchLayout === "assemble"
              ? "多选默认按原坐标自动装配（不偏移、不逐件落地）。"
              : "并排对比会沿 X 轴展开各模型，会破坏同坐标系装配。"}
          </p>
          <div className="asset-local-model-list">
            {LOCAL_MODEL_PRESETS.map((preset) => (
              <button key={preset.id} className="asset-local-model-button" disabled={busy} onClick={() => loadLocalModel(preset)}>
                <strong>{preset.label}</strong>
                <small>{preset.description}</small>
              </button>
            ))}
          </div>
          <BatchModelLoadPanel
            items={batchQueue}
            busy={busy}
            onClear={() => setBatchQueue([])}
          />
          <button className="asset-secondary-button" disabled={busy} onClick={resetModel}>
            恢复示例模型
          </button>
        </section>
          </div>
        </details>
        )}

        {toolboxVisibility.motion && (
        <details
          id="asset-tool-motion"
          className="asset-tool-group"
          open={toolboxOpenState.motion}
          onToggle={(event) => handleToolboxToggle("motion", event)}
        >
          <summary>
            <span>动作与检查</span>
            <small>动作能力 · 动画片段 · 材质 · 体检报告</small>
          </summary>
          <div className="asset-tool-group-content">
        {(report || activeMotionModel) && (
          <MotionCapabilityPanel
            report={report}
            definitions={activeModel?.motionTracks || []}
            boundTrackIds={boundTrackIds}
            onSetDefinitions={setMotionDefinitions}
            diagnostics={motionPreview.diagnostics}
            onToggleDiagnostics={() => setMotionPreview((state) => ({ ...state, diagnostics: !state.diagnostics }))}
          />
        )}

        {report && (report.animations > 0 || report.clipNames?.length > 0) && (
          <ClipMotionPanel
            clips={report.clipNames}
            clipCount={report.animations}
            preview={motionPreview}
            onChange={setMotionPreview}
          />
        )}

        {activeMotionModel && (
          <PartMotionPanel
            definitions={activeMotionModel.motionTracks}
            boundTrackIds={boundTrackIds}
            preview={motionPreview}
            onChange={setMotionPreview}
          />
        )}

        {report?.materialNames?.length > 0 && (
          <MaterialOverridePanel
            materials={report.materialNames}
            overrides={activeModel?.materialOverrides || []}
            onChange={setMaterialOverrides}
          />
        )}

        {report && (
          <section className="asset-report">
            <h3>检查结果</h3>
            <div className="asset-report-grid">
              <span>文件</span><strong>{report.fileName}</strong>
              <span>格式</span><strong>{report.format.toUpperCase()}</strong>
              <span>大小</span><strong>{report.size}</strong>
              {report.meshes != null && <><span>网格</span><strong>{report.meshes}</strong></>}
              {report.materials != null && <><span>材质</span><strong>{report.materials}</strong></>}
              {report.nodes != null && <><span>节点</span><strong>{report.nodes}</strong></>}
              {report.animations != null && <><span>动画</span><strong>{report.animations}</strong></>}
              {report.vertices != null && <><span>顶点</span><strong>{report.vertices}</strong></>}
              {report.faces != null && <><span>面</span><strong>{report.faces}</strong></>}
            </div>
            <div className={`asset-preprocess-summary is-${report.performanceLevel || "unknown"}`}>
              <span>展示负载评估</span>
              <strong>{report.performanceLabel || "待评估"}</strong>
            </div>
            {report.recommendations?.length > 0 && (
              <ul className="asset-preprocess-recommendations">
                {report.recommendations.map((recommendation) => <li key={recommendation}>{recommendation}</li>)}
              </ul>
            )}
            {report.performanceLevel && report.performanceLevel !== "low" && (
              <button type="button" className="asset-secondary-button asset-preprocess-action" onClick={optimizePerformance}>
                应用性能优先预览
              </button>
            )}
            <p className={report.previewSupported ? "asset-status-ok" : "asset-status-warn"}>
              {report.previewSupported ? "可直接替换到当前场景" : "已完成预处理检查，需先转换为 GLB"}
            </p>
            {report.notes.map((note, index) => <p key={index}>{note}</p>)}
          </section>
        )}
          </div>
        </details>
        )}

        {toolboxVisibility.visual && (
        <details
          id="asset-tool-visual"
          className="asset-tool-group"
          open={toolboxOpenState.visual}
          onToggle={(event) => handleToolboxToggle("visual", event)}
        >
          <summary>
            <span>视觉与镜头</span>
            <small>主题 · 背景 · 视觉方案 · 镜头 · 渲染</small>
          </summary>
          <div className="asset-tool-group-content">
        <section>
          <h3>视觉主题</h3>
          <div className="asset-theme-list">
            {themeOptions.map((item) => (
              <button
                key={item}
                className={theme === item ? "is-active" : ""}
                onClick={() => handleThemeChange(item)}
              >
                {THEME_LABELS[item]}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h3>环境背景</h3>
          <div className="asset-theme-list asset-background-list">
            {BACKGROUND_PRESETS.map((preset) => (
              <button
                key={preset.id}
                className={backgroundPreset === preset.id ? "is-active" : ""}
                onClick={() => handleBackgroundPreset(preset)}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <input
            ref={backgroundInputRef}
            type="file"
            accept=".hdr,.exr"
            hidden
            onChange={(event) => {
              handleBackgroundFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <button className="asset-secondary-button" onClick={() => backgroundInputRef.current?.click()}>
            选择 HDR / EXR
          </button>
        </section>

        <VisualPresetPanel
          presets={VISUAL_PRESETS}
          activePresetId={visualPresetId}
          onApply={applyVisualPreset}
        />

        <VisualPresetLibraryPanel
          entries={visualLibrary}
          onSave={saveVisualLibraryPreset}
          onApply={applyVisualLibraryPreset}
          onDelete={deleteVisualLibraryPreset}
          onExport={exportVisualLibrary}
          onImport={importVisualLibrary}
        />

        <CameraPresetPanel
          shots={scene.shots}
          selectedShotId={cameraShotId}
          onSelect={selectCameraShot}
          onUpdate={updateCameraShot}
          onAdd={addCameraShot}
          onRemove={removeCameraShot}
        />

        <ShowcaseStoryPanel
          hotspots={scene.hotspots || []}
          shots={scene.shots || []}
          tour={scene.tour || {}}
          selectedHotspotId={selectedHotspotId || scene.hotspots?.[0]?.id}
          onSelectHotspot={setSelectedHotspotId}
          onUpdateHotspot={updateHotspot}
          onAddHotspot={addHotspot}
          onRemoveHotspot={removeHotspot}
          onUpdateTour={updateTour}
          onMoveShot={moveTourShot}
        />

        <ShowroomPropsPanel
          scene={scene}
          onChange={(nextScene) => updateVisualScene(() => nextScene)}
        />

        <RenderTuningPanel scene={scene} onChange={updateVisualScene} />
          </div>
        </details>
        )}

        <div className="asset-toolbox-footer">
          <button className="asset-export-button" onClick={exportScene}>
            导出当前场景配置
          </button>
          <button className="asset-export-button" type="button" onClick={exportAsShowcase}>
            导出为展厅场景
          </button>
        </div>
        <div className="asset-workbench-message">{message}</div>
      </aside>
    </div>
  );
}

