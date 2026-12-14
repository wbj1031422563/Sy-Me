import * as THREE from "three";

/**
 * 分件内部节点动作注册表。
 *
 * 节点名来自 GS8239 分件 GLB 的建模命名（CAD 导出保留），匹配用 includes：
 * - match: 节点名包含即命中（GLB 内部子节点）
 * - kind: spin = 持续旋转（作业联动），hinge = 开合（0..1 档位插值）
 * - axis: 本地旋转轴；建模者以“旋转z”等命名标注铰接轴，直接驱动本地轴
 * - range: hinge 的开合角度（弧度）；sign 由实测效果调整
 * - states: spin 生效的机器状态
 *
 * 铰接节点在导出时自带基础 rotation，因此开合用四元数叠加（quaternion 乘法），
 * 不直接覆盖 node.rotation，避免破坏 CAD 姿态。
 */
export const PART_MOTION_DEFS = [
  // —— 持续旋转（作业联动）——
  {
    id: "reel",
    label: "拨禾轮",
    modelId: "part-001-header",
    match: ["0拨禾轮位移"],
    kind: "spin",
    axis: "x",
    rate: 2.4,
    states: ["harvesting"],
  },
  {
    id: "reel-core",
    label: "拨禾轮轴管",
    modelId: "part-001-header",
    match: ["中轴管旋转z"],
    kind: "spin",
    axis: "z",
    rate: 2.4,
    states: ["harvesting"],
  },
  {
    id: "feeder-auger",
    label: "喂入搅龙",
    modelId: "part-001-header",
    match: ["喂入搅龙焊合旋转z"],
    kind: "spin",
    axis: "z",
    rate: 3.2,
    states: ["harvesting"],
  },
  {
    id: "bridge-drive",
    label: "过桥传动",
    modelId: "part-002-feeder-house",
    match: ["0过桥传动+旋转轴z"],
    kind: "spin",
    axis: "z",
    rate: 3.2,
    states: ["harvesting"],
  },
  {
    id: "unloader-vertical",
    label: "卸粮筒搅龙",
    modelId: "part-015-unload",
    match: ["xielaigntong_shuzhijiaolong", "xuanzhaunjiaolong", "shuipingjiaolong"],
    kind: "spin",
    axis: "y",
    rate: 4,
    states: ["unloading"],
  },

  // —— 开合（档位插值）——
  {
    id: "header-tilt",
    label: "割台俯仰",
    modelId: "part-001-header",
    match: ["00托架旋转z（~22）"],
    kind: "hinge",
    axis: "z",
    range: 0.22,
    states: ["harvesting", "driving"],
    // 收割贴地(+) / 行驶抬起(-)；用 telemetry.headerHeight（0..100）插值
    drivenBy: "headerHeight",
  },
  {
    id: "unloader-swing",
    label: "卸粮筒回转",
    modelId: "part-015-unload",
    match: ["ketixuanzhuan", "0huxuanzhuanzhou"],
    kind: "hinge",
    axis: "z",
    range: 1.45,
    states: ["unloading"],
  },
  {
    id: "maintenance-ladder",
    label: "后维修梯",
    modelId: "part-021-covers",
    match: ["00后维修梯旋转轴z"],
    kind: "hinge",
    axis: "z",
    range: 1.1,
    states: ["maintenance"],
    manual: true,
  },
  {
    id: "top-cover",
    label: "上护罩盖",
    modelId: "part-021-covers",
    match: ["00旋转轴z"],
    kind: "hinge",
    axis: "z",
    range: 0.9,
    states: ["maintenance"],
    manual: true,
  },
  {
    id: "grain-lid",
    label: "粮箱盖",
    modelId: "part-022-grain-tank",
    match: ["liangxianggai2-ls", "liangxianggai3"],
    kind: "hinge",
    axis: "x",
    range: 1.2,
    states: ["unloading", "maintenance"],
    manual: true,
  },
  {
    id: "fold-pedal",
    label: "上车折叠踏板",
    modelId: "part-016-chassis",
    match: ["tizataban_dong"],
    kind: "hinge",
    axis: "z",
    range: 1.35,
    states: ["driving"],
    manual: true,
    // 行驶时折叠（0=展开默认姿态），其余状态展开
    invert: true,
  },
];

/** 在模型根里按注册表收集节点引用（带初始姿态快照） */
export function collectPartMotionNodes(root, modelId) {
  const found = [];
  if (!root) return found;
  for (const def of PART_MOTION_DEFS) {
    if (def.modelId && modelId && def.modelId !== modelId) continue;
    root.traverse((node) => {
      const name = node.name || "";
      if (!def.match.some((token) => name === token || name.includes(token))) return;
      found.push({
        def,
        node,
        baseQuaternion: node.quaternion.clone(),
        basePosition: node.position.clone(),
      });
    });
  }
  return found;
}

/** 按模型 id 收集全部动作节点（跨分件一次性建缓存） */
export function collectAllPartMotionNodes(modelRefs, modelIds) {
  const byDefId = new Map();
  for (const id of modelIds) {
    const root = modelRefs?.get(id);
    if (!root) continue;
    for (const entry of collectPartMotionNodes(root, id)) {
      const list = byDefId.get(entry.def.id) || [];
      list.push(entry);
      byDefId.set(entry.def.id, list);
    }
  }
  return byDefId;
}

/** 单条注册项当前的目标档位（0..1）：1 = 动作到位 */
export function resolveMotionTarget(def, machineState, telemetry, manualToggles) {
  if (def.manual) {
    return manualToggles?.[def.id] ? 1 : 0;
  }
  if (def.drivenBy === "headerHeight") {
    // headerHeight: 收割 35（贴地）→ 行驶 70（抬起），插值到俯仰角
    const height = telemetry?.headerHeight ?? 55;
    return THREE.MathUtils.clamp((height - 35) / 35, 0, 1);
  }
  return def.states?.includes(machineState) ? 1 : 0;
}

/** 推进全部动作节点（每帧调用） */
export function tickPartMotions(
  byDefId,
  {
    delta,
    machineState,
    telemetry,
    manualToggles,
    spinRate = 1,
  }
) {
  if (!byDefId) return;
  for (const [defId, entries] of byDefId) {
    const def = entries[0]?.def;
    if (!def) continue;
    if (def.kind === "spin") {
      const active = def.states?.includes(machineState);
      if (!active) continue;
      const rotation = delta * def.rate * Math.max(spinRate, 0.2);
      for (const { node } of entries) {
        node.rotation[def.axis] += rotation;
      }
      continue;
    }
    // hinge：目标档位 → 阻尼插值 → 叠加在初始四元数上
    const target = resolveMotionTarget(def, machineState, telemetry, manualToggles);
    const stateKey = `hinge:${defId}`;
    const previous = tickPartMotions._hinge?.[stateKey] ?? 0;
    const eased = THREE.MathUtils.damp(previous, target, 3.5, delta);
    tickPartMotions._hinge = { ...tickPartMotions._hinge, [stateKey]: eased };
    const angle = def.range * (def.invert ? -eased : eased);
    for (const { node, baseQuaternion } of entries) {
      node.quaternion.copy(baseQuaternion)
        .multiply(new THREE.Quaternion().setFromAxisAngle(AXIS[def.axis], angle));
    }
  }
}

// 模块级 hinge 档位缓存（跨帧阻尼）；模型切换时由调用方 resetPartMotions 清空
tickPartMotions._hinge = {};

const AXIS = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

export function resetPartMotionState() {
  tickPartMotions._hinge = {};
}
