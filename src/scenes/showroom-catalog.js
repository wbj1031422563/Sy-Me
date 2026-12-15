/**
 * 展厅条目注册表 —— 多主体通用展厅的目录层。
 * 收获机走 SceneViewer；精品 Demo 可 deep-link 到既有独立路由。
 */
import {
  createHarvesterAssemblyScene,
} from "./presets/harvester-preset.js";
import { createWarehouseScene } from "./presets/warehouse-preset.js";
import { getShowcaseLibraryEntry, listShowcaseLibrary } from "../features/asset-workbench/showcase-library.js";

export const SHOWROOM_CATALOG = [
  {
    id: "harvester",
    title: "收获机展厅",
    subtitle: "产品主视觉 · 分件整机装配 · 镜头巡演",
    category: "农机",
    tags: ["showcase", "harvester", "featured", "assembly"],
    featured: true,
    viewer: "scene",
    route: "/viewer/harvester",
    cover: "/img/banner2.jpg",
    // 页面层会探测 junction 并默认整机装配（含割台）；此处工厂供目录/预览使用
    createScene: () => createHarvesterAssemblyScene({
      mode: "full",
      machineEnabled: false,
    }),
  },
  {
    id: "maxwell-car",
    title: "汽车展厅",
    subtitle: "精品 Demo · 氛围与后期",
    category: "汽车",
    tags: ["demo", "car"],
    featured: false,
    viewer: "legacy",
    route: "/maxwell-car",
    cover: "/img/banner1.jpg",
    createScene: null,
  },
  {
    id: "warehouse",
    title: "农机仓库",
    subtitle: "设备库空间 · 分区导览 · 后续接入仓库 GLB",
    category: "仓储空间",
    tags: ["showcase", "warehouse", "agriculture", "zones"],
    featured: false,
    viewer: "scene",
    route: "/viewer/warehouse",
    cover: "/img/banner2.jpg",
    createScene: () => createWarehouseScene(),
  },
  {
    id: "sbpk-map",
    title: "赛博地图",
    subtitle: "精品 Demo · 城市可视化",
    category: "城市",
    tags: ["demo", "map"],
    featured: false,
    viewer: "legacy",
    route: "/sbpk-map",
    cover: "/img/banner1.jpg",
    createScene: null,
  },
];

/**
 * 展厅路由分发：把 /viewer/:sceneId 的所有形态统一解析成一种结果。
 *
 * 返回 { kind, entry, scene }，kind 取值：
 * - "harvester"：沉浸式收获机展台（专用页面，不走 SceneViewer）
 * - "warehouse"：农机仓库展台（专用页面，不走 SceneViewer）
 * - "legacy"   ：旧 Demo，重定向到 entry.route
 * - "scene"    ：SceneViewer 渲染 localScene（catalog 工厂或工作台导出）
 * - "stale"    ：本地方案引用了 blob: 模型，刷新后句柄失效，需回工作台重选
 * - "missing"  ：注册表与本地方案里都没有这个 id
 */
export function resolveShowroomEntry(sceneId) {
  if (!sceneId) {
    return { kind: "missing", entry: null, scene: null };
  }
  if (sceneId === "harvester") {
    return { kind: "harvester", entry: getShowroomEntry("harvester"), scene: null };
  }
  if (sceneId === "warehouse") {
    return { kind: "warehouse", entry: getShowroomEntry("warehouse"), scene: null };
  }
  const entry = getShowroomEntry(sceneId);
  if (entry?.viewer === "legacy" && entry.route) {
    return { kind: "legacy", entry, scene: null };
  }
  if (entry?.viewer === "scene" && entry.createScene) {
    return { kind: "scene", entry, scene: entry.createScene() };
  }
  const saved = getShowcaseLibraryEntry(sceneId);
  if (saved?.scene) {
    const hasStaleLocalModel = saved.scene.models?.some((model) => model.url?.startsWith("blob:"));
    const scene = hasStaleLocalModel
      ? {
        ...saved.scene,
        models: saved.scene.models.map((model) => model.url?.startsWith("blob:")
          ? { ...model, url: "", assetSource: "pending" }
          : model),
      }
      : saved.scene;
    return { kind: hasStaleLocalModel ? "stale" : "scene", entry, scene };
  }
  return { kind: "missing", entry: null, scene: null };
}

/**
 * 展厅目录 = 内置条目 + 已钉选的本地方案（工作台导出）。
 * 钉选状态存 showcase-library 条目上（pinned: true），管理中枢可切换。
 */
export function listShowroomEntries() {
  const pinned = listShowcaseLibrary()
    .filter((item) => item.pinned && item.scene)
    .map((item) => ({
      id: item.id,
      title: item.title,
      subtitle: item.detail || "本地方案 · 工作台导出",
      category: "本地方案",
      tags: ["showcase", "local-plan"],
      featured: false,
      viewer: "scene",
      route: item.to || `/viewer/${item.id}`,
      cover: "/img/banner2.jpg",
      createScene: null, // 由 resolveShowroomEntry 走 saved 分支
      localPlan: true,
    }));
  return [...SHOWROOM_CATALOG, ...pinned];
}

export function getShowroomEntry(sceneId) {
  return SHOWROOM_CATALOG.find((entry) => entry.id === sceneId) || null;
}

export function getFeaturedShowroomEntry() {
  return SHOWROOM_CATALOG.find((entry) => entry.featured) || SHOWROOM_CATALOG[0] || null;
}
