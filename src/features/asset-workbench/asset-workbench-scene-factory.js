/**
 * 工作台场景工厂：从 AssetWorkbench.jsx 抽出的常量与纯函数层。
 * 默认场景、仓库场景、相机/选中态解析与下载工具，不含 React 状态。
 */
import { normalizeScene, serializeScene } from "../../core/scene/scene-normalize.js";
import { createHarvesterScene } from "../../scenes/presets/harvester-preset.js";
import { createWarehouseScene } from "../../scenes/presets/warehouse-preset.js";
import {
  WORKSPACE_HEADER_MOTION,
  WORKSPACE_KNIFE_SHOT,
} from "../../scenes/presets/header-motion.js";

export const DEMO_MODEL_URL = "/model/汽车.glb";
// 原 /model/text_model001.glb 已不在仓库（工作区迭代后移除），改指向
// 分件库的 L2 版割台（meshopt 压缩，节点名与 WORKSPACE_HEADER_MOTION 兼容）。
export const WORKSPACE_HEADER_MODEL_URL = "/model/harvester-web-l2/001text_model（guwugetai）.glb";
export const LOCAL_SCENE_STORAGE_KEY = "sy-me.asset-workbench.scene.v1";
export const VISUAL_LIBRARY_STORAGE_KEY = "sy-me.asset-workbench.visual-library.v1";
export const TOOLBOX_STATE_STORAGE_KEY = "sy-me.asset-workbench.toolbox-state.v2";
export const TOOLBOX_COMPACT_STORAGE_KEY = "sy-me.asset-workbench.toolbox-compact.v1";
export const TOOLBOX_VISIBILITY_STORAGE_KEY = "sy-me.asset-workbench.toolbox-visibility.v1";
export const WORKBENCH_PANEL_STORAGE_KEY = "sy-me.asset-workbench.panel-open.v1";
export const VISUAL_LIBRARY_FILE_VERSION = 1;
export const DEFAULT_TOOLBOX_OPEN_STATE = {
  workflow: true,
  motion: false,
  visual: false,
};
export const DEFAULT_TOOLBOX_VISIBILITY = {
  workflow: true,
  motion: true,
  visual: true,
};

export const LOCAL_MODEL_PRESETS = [
  {
    id: "workspace-header",
    label: "工作区割台 · 谷物割台",
    url: WORKSPACE_HEADER_MODEL_URL,
    fileName: "001text_model（guwugetai）.glb",
    description: "工作区割台（网页优化版，含拨禾轮/割刀节点动作）",
    motionTracks: WORKSPACE_HEADER_MOTION,
  },
];

export const MODEL_FORMAT_BUTTONS = [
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

export const BACKGROUND_PRESETS = [
  { id: "studio", label: "展厅 HDR", files: "/envMap/apartment.hdr" },
  { id: "field", label: "夕阳 HDR", files: "/envMap/venice_sunset_1k.hdr" },
  { id: "night", label: "夜间 HDR", files: "/envMap/夜晚.hdr" },
  {
    id: "technical",
    label: "技术 EXR",
    files: "/envMap/abstract-lighting-ray-room-style-01_2K_f478fdd1-243a-4cc8-b454-0f522f1afb6b.exr",
  },
];

export const THEME_LABELS = {
  studio: "高级展厅",
  field: "白天田间",
  night: "夜间灯光",
  technical: "技术演示",
};

export const MOTION_PRESETS = [
  { id: "idle", label: "待机", playing: false, rotationRate: 0, parallelRate: 0, direction: 1 },
  { id: "harvest", label: "收割作业", playing: true, rotationRate: 24, parallelRate: 2, direction: 1 },
  { id: "inspection", label: "低速检查", playing: false, rotationRate: 6, parallelRate: 0.5, direction: 1 },
  { id: "reverse", label: "反向演示", playing: true, rotationRate: 18, parallelRate: 1.5, direction: -1 },
];

export function normalizeAssetManifest(manifest = {}) {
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

export function resolveCameraShotId(scene, preferredId) {
  const shots = Array.isArray(scene?.shots) ? scene.shots : [];
  if (preferredId && shots.some((shot) => shot.id === preferredId)) return preferredId;
  return scene?.camera?.defaultShot || shots[0]?.id || "hero";
}

export function resolveSelectedModelId(scene, preferredId) {
  const models = Array.isArray(scene?.models) ? scene.models : [];
  if (preferredId && models.some((model) => model.id === preferredId)) return preferredId;
  return models[0]?.id || null;
}

export function setKnifeView(scene, enabled) {
  const shots = scene.shots.filter((shot) => shot.id !== WORKSPACE_KNIFE_SHOT.id);
  return {
    ...scene,
    shots: enabled ? [...shots, WORKSPACE_KNIFE_SHOT] : shots,
    controls: { ...scene.controls, minDistance: enabled ? 0.75 : 4 },
  };
}

export function createDefaultScene() {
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

export function createWarehouseWorkbenchScene() {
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

export function downloadScene(scene, assetManifest) {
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

