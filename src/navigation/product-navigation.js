/**
 * AGRI·VISTA 机汇数字展厅的产品级入口注册表。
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
  admin: "/studio/admin",
  motionLab: "/studio/motion-lab",
  workbench: "/tools/asset-workbench",
  showroom: "/viewer/harvester",
  warehouse: "/viewer/warehouse",
};

export const STUDIO_NAV_ITEMS = [
  { to: PRODUCT_ROUTES.workspace, label: "工作区总览", icon: "⌂", end: true },
  { to: PRODUCT_ROUTES.scenes, label: "场景库", icon: "▦" },
  { to: PRODUCT_ROUTES.assets, label: "资产目录", icon: "◇" },
  { to: PRODUCT_ROUTES.motionLab, label: "动作实验室", icon: "⟳" },
  { to: PRODUCT_ROUTES.admin, label: "管理中枢", icon: "⚙" },
];

export const PORTAL_NAV_ITEMS = [
  { to: PRODUCT_ROUTES.showroom, label: "收获机展厅" },
  { to: PRODUCT_ROUTES.workspace, label: "统一工作区" },
];


export function isProductRouteActive(pathname, to, end = false) {
  if (end) return pathname === to;
  return pathname === to || pathname.startsWith(`${to}/`);
}
