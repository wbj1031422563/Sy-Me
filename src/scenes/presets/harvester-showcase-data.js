/**
 * 收获机展厅的可扩展内容数据。
 *
 * 这里先放“展示层”参数，不把真实控制器或仿真逻辑塞进 SceneViewer。
 * 后续鼠标拾取、工况动画和割台仿形都可以复用同一套 id / modelIds。
 */
export const HARVESTER_PART_DETAILS = Object.freeze([
  {
    id: "cab",
    label: "驾驶室",
    system: "人机与视野",
    description: "操控与视野中心，后续可在此挂接座舱参数、仪表状态和驾驶员视角。",
    hotspotIds: ["cab"],
    shotId: "cab-close",
    modelIds: ["part-003-cab"],
    status: "展示数据",
    specs: [
      { label: "功能", value: "操控 / 视野" },
      { label: "交互", value: "座舱视角" },
      { label: "后续", value: "仪表与工况" },
    ],
  },
  {
    id: "header",
    label: "割台",
    system: "喂入与切割",
    description: "收获流程的入口部件，后续可接入作物喂入、割台高度和仿形状态。",
    hotspotIds: ["header"],
    shotId: "header-close",
    modelIds: ["part-001-header", "part-002-bridge", "part-004-feeder"],
    status: "展示数据",
    specs: [
      { label: "流程", value: "切割 → 喂入" },
      { label: "关键量", value: "高度 / 速度" },
      { label: "后续", value: "割台仿形" },
    ],
  },
  {
    id: "engine",
    label: "动力舱",
    system: "动力与散热",
    description: "进排气、燃油和散热系统的展示入口，后续可接入转速、温度和负载状态。",
    hotspotIds: ["engine"],
    shotId: "side",
    modelIds: ["part-011-intake", "part-012-exhaust", "part-013-fuel", "part-014-cooling", "part-023-engine-cover"],
    status: "展示数据",
    specs: [
      { label: "系统", value: "动力 / 散热" },
      { label: "关键量", value: "转速 / 温度" },
      { label: "后续", value: "负载状态" },
    ],
  },
  {
    id: "grain-tank",
    label: "粮仓",
    system: "籽粒暂存",
    description: "籽粒暂存与升运的展示入口，后续可显示粮仓填充、损失率和卸粮准备状态。",
    hotspotIds: ["grain"],
    shotId: "grain-close",
    modelIds: ["part-022-grain-tank", "part-008-grain-elevator"],
    status: "展示数据",
    specs: [
      { label: "流程", value: "升运 → 暂存" },
      { label: "关键量", value: "填充率" },
      { label: "后续", value: "籽粒流" },
    ],
  },
  {
    id: "unloading",
    label: "卸粮筒",
    system: "出粮系统",
    description: "高位卸粮机构的展示入口，后续可接入卸粮角度、流量和对车状态。",
    hotspotIds: ["unload"],
    shotId: "unload-close",
    modelIds: ["part-015-unload"],
    status: "展示数据",
    specs: [
      { label: "流程", value: "暂存 → 出粮" },
      { label: "关键量", value: "角度 / 流量" },
      { label: "后续", value: "对车联动" },
    ],
  },
  {
    id: "wheel",
    label: "行走系统",
    system: "行走与传动",
    description: "轮系、桥和传动的展示入口，后续可接入速度、转向和田间工况。",
    hotspotIds: ["wheels"],
    shotId: "wheels-close",
    modelIds: ["part-018-wheels", "part-019-axle", "part-017-gearbox", "part-020-driveline"],
    status: "展示数据",
    specs: [
      { label: "系统", value: "轮系 / 传动" },
      { label: "关键量", value: "速度 / 转向" },
      { label: "后续", value: "田间工况" },
    ],
  },
]);

export const HARVESTER_OPERATION_FLOWS = Object.freeze([
  {
    id: "wheat-harvest",
    label: "小麦收获流程",
    status: "planned",
    steps: ["crop-entry", "header-cut", "feed-convey", "separate-clean", "grain-store", "unload"],
    description: "预留从割台进入、喂入、清选、粮仓暂存到卸粮的可视化流程。",
  },
  {
    id: "header-contour",
    label: "割台仿形",
    status: "planned",
    steps: ["terrain-sense", "header-follow", "height-adjust", "stability-check"],
    description: "预留地形采样、割台高度调整和仿形稳定性展示。",
  },
]);

export function getHarvesterPartDetail(partId) {
  return HARVESTER_PART_DETAILS.find((part) => part.id === partId) || null;
}

