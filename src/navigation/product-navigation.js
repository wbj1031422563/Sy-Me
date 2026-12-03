/**
 * SY·ME 的产品级入口注册表。
 *
 * 页面可以拥有自己的控制台，但跨页面的导航、短路径和推荐工作流只从这里读取，
 * 避免首页、Studio、展厅和工作台各自维护一套不一致的入口。
 */
export const PRODUCT_ROUTES = {
  portal: "/",
  workspace: "/studio",
  scenes: "/studio/scenes",
  assets: "/studio/assets",
  diagnostics: "/studio/diagnostics",
  workbench: "/tools/asset-workbench",
  showroom: "/viewer/harvester",
  warehouse: "/viewer/warehouse",
};

export const STUDIO_NAV_ITEMS = [
  { to: PRODUCT_ROUTES.workspace, label: "工作区总览", icon: "⌂", end: true },
  { to: PRODUCT_ROUTES.scenes, label: "场景库", icon: "▦" },
  { to: PRODUCT_ROUTES.assets, label: "资产目录", icon: "◇" },
  { to: PRODUCT_ROUTES.diagnostics, label: "诊断中心", icon: "⌁" },
];

export const PORTAL_NAV_ITEMS = [
  { to: PRODUCT_ROUTES.portal, label: "门户", end: true },
  { to: PRODUCT_ROUTES.workspace, label: "统一工作区" },
  { to: PRODUCT_ROUTES.scenes, label: "场景库" },
  { to: PRODUCT_ROUTES.warehouse, label: "农机仓库" },
];

export const WORKFLOW_STEPS = [
  {
    id: "scene",
    index: "01",
    label: "先选场景",
    detail: "从主推展厅、仓库或本地方案开始。",
    to: PRODUCT_ROUTES.scenes,
  },
  {
    id: "asset",
    index: "02",
    label: "准备资产",
    detail: "登记并检查本地 GLB / GLTF 模型。",
    to: PRODUCT_ROUTES.assets,
  },
  {
    id: "edit",
    index: "03",
    label: "进入工作台",
    detail: "完成加载、装配、节点和视觉方案。",
    to: PRODUCT_ROUTES.workbench,
  },
  {
    id: "publish",
    index: "04",
    label: "打开展厅",
    detail: "用镜头、热点和巡演完成展示交付。",
    to: PRODUCT_ROUTES.showroom,
  },
];

export function isProductRouteActive(pathname, to, end = false) {
  if (end) return pathname === to;
  return pathname === to || pathname.startsWith(`${to}/`);
}
