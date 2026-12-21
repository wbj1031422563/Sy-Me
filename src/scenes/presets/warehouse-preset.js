/**
 * 农机仓库 / 设备库空间预设。
 *
 * 设计目标：先用轻量程序化壳体验证空间、分区和导览，拿到真实仓库 GLB
 * 后通过 structureUrl 替换结构模型；设备模型继续复用当前的多模型加载器。
 */
import { VISUAL_LIMITS, clampNumber } from "../../core/scene/scene-visual-limits.js";

export const WAREHOUSE_ZONE_TYPES = Object.freeze({
  RECEIVING: "receiving",
  DISPLAY: "display",
  SERVICE: "service",
  PARTS: "parts",
  SHIPPING: "shipping",
});

export const WAREHOUSE_ZONES = Object.freeze([
  {
    id: WAREHOUSE_ZONE_TYPES.RECEIVING,
    label: "入库接待区",
    position: [-16, 1.8, -11],
    shotId: "receiving",
    description: "设备入库、清点和批次登记。适合放置门头、地磅或接待台模型。",
    assetRole: "inbound",
  },
  {
    id: WAREHOUSE_ZONE_TYPES.DISPLAY,
    label: "整机展示区",
    position: [0, 1.4, 0],
    shotId: "display",
    description: "仓库中的主展位，适合放置收获机、拖拉机和属具的完整组合。",
    assetRole: "machine",
  },
  {
    id: WAREHOUSE_ZONE_TYPES.SERVICE,
    label: "维修服务区",
    position: [15, 1.4, -2],
    shotId: "service",
    description: "维修工位、工具墙和拆解部件的集中展示区。",
    assetRole: "service",
  },
  {
    id: WAREHOUSE_ZONE_TYPES.PARTS,
    label: "配件货架区",
    position: [-9, 3.6, 6],
    shotId: "parts",
    description: "以货架、箱体和可点击配件为主，后续可接入库存状态。",
    assetRole: "parts",
  },
  {
    id: WAREHOUSE_ZONE_TYPES.SHIPPING,
    label: "出库装运区",
    position: [14, 1.6, 11],
    shotId: "shipping",
    description: "展示装车、发运和运输准备流程。",
    assetRole: "outbound",
  },
]);

const WAREHOUSE_SHOTS = [
  // 主视觉贴近整机展示区（display zone 在原点），机高 3.6 与整机特写同级构图，
  // 保持在真实仓库 GLB 顶棚（y≈12.4）之下，避免穿顶俯视。
  { id: "hero", label: "整机主视觉", position: [11, 3.6, 13], target: [0, 1.6, 0], durationMs: 1600 },
  { id: "receiving", label: "入库区", position: [-18, 5.2, -23], target: [-16, 1.5, -11], durationMs: 1300 },
  { id: "display", label: "整机展示", position: [15, 5.2, 16], target: [0, 1.4, 0], durationMs: 1300 },
  { id: "service", label: "维修区", position: [24, 5.4, -8], target: [15, 1.5, -2], durationMs: 1300 },
  { id: "parts", label: "配件货架", position: [-17, 7.8, 9], target: [-9, 3.3, 6], durationMs: 1300 },
  { id: "shipping", label: "装运区", position: [23, 4.8, 22], target: [14, 1.5, 11], durationMs: 1300 },
];

function normalizeModel(model, index, role = "machine") {
  if (!model || typeof model !== "object" || typeof model.url !== "string" || !model.url.trim()) {
    return null;
  }
  return {
    id: model.id || `warehouse-asset-${index + 1}`,
    assetId: model.assetId || model.id || `warehouse-asset-${index + 1}`,
    label: model.label || `仓库资产 ${index + 1}`,
    url: model.url,
    position: Array.isArray(model.position) ? model.position : [0, 0, 0],
    rotation: Array.isArray(model.rotation) ? model.rotation : [0, 0, 0],
    scale: Number(model.scale) > 0 ? model.scale : 1,
    visible: model.visible !== false,
    // reveal 未显式给出时一律关闭入场缩放动画：仓库资产常是巨型 GLB，
    // demand 渲染下该动画无帧驱动会卡在 1% 尺寸（表现为模型永不出现）。
    reveal: model.reveal ?? false,
    variantTarget: Boolean(model.variantTarget),
    autoFrame: model.autoFrame ?? true,
    assetSource: model.assetSource || "local",
    assetFormat: model.assetFormat || "glb",
    assemblyId: model.assemblyId || `warehouse-${role}`,
    warehouseRole: model.warehouseRole || role,
    warehouseZoneId: model.warehouseZoneId || null,
    lodL1Url: model.lodL1Url,
    lodL2Url: model.lodL2Url,
    loadPriority: Number.isFinite(model.loadPriority) ? model.loadPriority : index,
  };
}

function createZoneHotspots() {
  return WAREHOUSE_ZONES.map((zone) => ({
    id: `warehouse-zone-${zone.id}`,
    label: zone.label,
    anchor: "world",
    position: zone.position,
    shotId: zone.shotId,
    panel: {
      title: zone.label,
      body: zone.description,
    },
  }));
}

/**
 * 创建仓库场景。
 * @param {object} options
 * @param {string} [options.structureUrl] 真实仓库结构 GLB / GLTF 地址
 * @param {Array<object>} [options.machineModels] 已准备好的设备模型槽位
 * @param {boolean} [options.showShell=true] 没有真实结构模型时显示程序化仓库壳体
 */
export function createWarehouseScene({
  structureUrl = "",
  machineModels = [],
  showShell = true,
  title = "农机仓库 · 设备库展示",
} = {}) {
  const structure = normalizeModel(
    structureUrl
      ? {
        id: "warehouse-structure",
        label: "仓库结构",
        url: structureUrl,
        assetSource: "workspace",
        warehouseRole: "structure",
        autoFrame: false,
        // 巨型结构 GLB 的入场缩放动画在 frameloop=demand 下无帧驱动会卡在 1% 尺寸，
        // 与收割机页 backdrop 同理必须显式关闭。
        reveal: false,
        variantTarget: false,
        loadPriority: 0,
      }
      : null,
    0,
    "structure"
  );
  const assets = machineModels
    .map((model, index) => normalizeModel(model, index, model?.warehouseRole || "machine"))
    .filter(Boolean);

  return {
    version: 2,
    schemaVersion: 2,
    schema: { id: "sy-me.scene", version: 2 },
    id: "farm-machinery-warehouse",
    title,
    kind: "warehouse",
    dracoDecoderPath: "/draco/",
    warehouse: {
      version: 1,
      label: "农机仓库",
      structureSource: structureUrl ? "model" : "procedural",
      zones: WAREHOUSE_ZONES,
      assetRules: {
        structure: "单独的 warehouse-structure 槽位，允许后续替换建筑 GLB。",
        machine: "设备按 zoneId 放入分区，可单独隐藏、替换和导览。",
        parts: "配件与维修件可作为独立模型槽位，不要求和整机同坐标系。",
      },
    },
    renderer: {
      dpr: [1, 1.25],
      antialias: false,
      toneMapping: "ACESFilmic",
      exposure: 1.08,
      shadows: false,
      adaptiveQuality: true,
      adaptiveModelLod: true,
      progressiveModelLoading: true,
      progressiveModelBatchSize: 1,
      textureAnisotropy: 4,
    },
    models: [
      ...(structure ? [structure] : []),
      ...assets,
    ],
    environment: {
      background: "#0b1116",
      files: "/envMap/apartment.hdr",
      ambientIntensity: 0.38,
      keyLight: { position: [9, 13, 7], intensity: 2.8, color: "#fff1d3" },
      fillLight: { position: [-12, 7, 8], intensity: 1.8, color: "#86b7d9", distance: 48 },
      rimLight: { position: [5, 10, -18], intensity: 2.2, color: "#d8aa42" },
      contactShadow: true,
      contactShadowFrames: 1,
      contactShadowPosition: [0, 0.02, 0],
      contactShadowScale: 42,
    },
    ground: {
      enabled: true,
      y: 0,
      size: 78,
      color: "#1a2228",
      metalness: 0.42,
      roughness: 0.68,
      grid: null,
    },
    extensions: [
      ...(showShell ? [{
        id: "warehouse-shell",
        type: "warehouse-shell",
        kind: "node",
        params: { width: 44, depth: 30, height: 9, rackHeight: 6.2 },
      }] : []),
      {
        id: "warehouse-display-floor",
        type: "showroom-floor",
        kind: "node",
        params: {
          radius: 7.5,
          innerRadius: 0,
          color: "#202a31",
          metalness: 0.52,
          roughness: 0.28,
          ringColor: "#d8aa42",
          emissive: "#d8aa42",
          emissiveIntensity: 0.65,
          center: [0, 0, 0],
        },
      },
      {
        id: "warehouse-spot-rig",
        type: "showroom-spot-rig",
        kind: "node",
        params: {
          count: 6,
          radius: 18,
          height: 8.3,
          intensity: 14,
          color: "#fff1d3",
          center: [0, 0, 0],
          targetY: 1.2,
          showFixtures: true,
        },
      },
    ],
    camera: {
      fov: 42,
      defaultShot: "hero",
      near: 0.1,
      far: clampNumber(220, VISUAL_LIMITS.camera.far.min, VISUAL_LIMITS.camera.far.max, 300),
      // 模型源从程序化壳体热替换为真实结构后不要自动“适配全部”：
      // 结构 GLB 自带一块放大 2361 倍的基面平面，框住它相机会飞到
      // 一万单位外（far 只有 220），画面变成纯背景色黑屏。
      autoFrameOnLoad: false,
    },
    controls: {
      autoRotate: false,
      minDistance: 4,
      maxDistance: 90,
      enablePan: true,
      minTargetHeight: 0.1,
    },
    shots: WAREHOUSE_SHOTS,
    hotspots: createZoneHotspots(),
    tour: {
      enabled: true,
      loop: true,
      intervalMs: 4200,
      shotIds: WAREHOUSE_SHOTS.map((shot) => shot.id),
      autoStart: false,
    },
    materialVariants: [
      { id: "original", label: "原始材质", useOriginal: true, description: "保留仓库和设备模型自带的材质。", swatch: "#8b969d" },
      { id: "warehouse-gold", label: "仓储金", color: "#d8aa42", metalness: 0.68, roughness: 0.3, physical: true, clearcoat: 0.3, swatch: "#d8aa42" },
    ],
    defaultVariant: "original",
    effects: {
      enabled: true,
      multisampling: 0,
      bloom: { enabled: true, threshold: 0.9, intensity: 0.52, radius: 0.55 },
      vignette: { enabled: true, offset: 0.2, darkness: 0.42 },
      noise: { enabled: false, opacity: 0 },
      smaa: { enabled: true },
    },
    particles: { enabled: false },
    colorGrade: {
      enabled: true,
      hue: 4,
      saturation: 0.04,
      brightness: 0.01,
      contrast: 0.05,
      rgbGain: [1.03, 1, 0.94],
      rgbLift: [0, 0, 0],
      rgbGamma: [0.99, 1, 1.02],
    },
  };
}
