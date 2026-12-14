/**
 * 展厅场景工厂：从 harvester-page.jsx 抽出的纯函数层。
 * 只依赖 presets 层，不含 React 状态，便于单独测试与复用。
 */
import {
  createHarvesterAssemblyScene,
  createHarvesterScene,
  createHarvesterThemeScene,
  HARVESTER_ASSEMBLY_GROUND_OFFSET,
  HARVESTER_MODEL_PLACEHOLDER,
  listHarvesterParts,
  summarizeHarvesterParts,
  HARVESTER_ASSEMBLY_MODES,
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
  findPreset,
} from "../../features/asset-workbench/visual-presets.js";
import {
  applyShowroomSkin,
  PRODUCT_STUDIO_SKIN,
} from "../../features/showroom-props/showroom-skins.js";

/** 多模型本地加载默认按 CAD 原坐标装配；可选并排对比 */
export const LOCAL_LAYOUT_ASSEMBLE = "assemble";
export const LOCAL_LAYOUT_SIDE_BY_SIDE = "sideBySide";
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

export function buildWorkspaceScene(
  assemblyMode,
  partsAvailable,
  showroomSkin = PRODUCT_STUDIO_SKIN,
  partsWebAvailable = false,
  partsL2Available = false,
  warehouseBackdrop = false
) {
  if (partsAvailable && assemblyMode !== "header") {
    return createHarvesterAssemblyScene({
      mode: assemblyMode,
      machineEnabled: false,
      showroomSkin,
      partsBase: partsWebAvailable ? HARVESTER_PARTS_WEB_BASE : undefined,
      partsL2Base: partsL2Available ? HARVESTER_PARTS_WEB_L2_BASE : undefined,
      warehouseBackdrop,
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

export function describeAssemblyMode(assemblyMode, partsAvailable) {
  if (!partsAvailable || assemblyMode === "header") {
    return "雷沃收获机 · 仅割台";
  }
  const parts = listHarvesterParts(assemblyMode);
  const summary = summarizeHarvesterParts(parts);
  const modeLabel = HARVESTER_ASSEMBLY_MODES[assemblyMode]?.label || "整机装配";
  return `${modeLabel} · ${summary.count} 件`;
}

export function applyVisualPreset(scene, preset) {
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

export function createGenericShowcaseScene(options) {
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
export function createLocalShowcaseScene(files, urls, { layout = LOCAL_LAYOUT_ASSEMBLE } = {}) {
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

export function withTwinMode(scene, enabled) {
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

export function formatLoadStatus(loadStatus, assemblyMode) {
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

export function formatMetric(value) {
  if (!Number.isFinite(value)) return "--";
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return String(Math.round(value));
}
