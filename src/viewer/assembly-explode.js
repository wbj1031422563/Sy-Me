import * as THREE from "three";

/**
 * 爆炸视图（装配分解）：每个分件沿自己的爆炸方向从原位散开，档位 0..1。
 *
 * 方向注册表按 GS8239 分件的实际安装方位手工标定（CAD 坐标，米）：
 * - 前后 = ±Z（割台在前 -Z…实际 CAD 里割台在 -Z 侧，卸粮/切碎在 +Z 侧）
 * - 左右 = ±X，上下 = ±Y
 * 没有注册的分件用（质心 - 整机中心）径向方向兜底。
 */
export const ASSEMBLY_EXPLODE_DIRECTIONS = {
  "part-001-header": [0, 0.1, -1], // 割台：前下方抽出
  "part-002-bridge": [0, 0.05, -0.5], // 过桥：割台与机身之间
  "part-003-cab": [-0.35, 1, 0.15], // 驾驶台：上方偏左
  "part-004-feeder": [0, -0.15, -0.55], // 喂入辊：前下
  "part-005-separator": [0.2, 0.3, 0.4], // 分离室：机身上段
  "part-006-threshing": [0, 0.35, 0.55], // 脱粒机体：机身中段
  "part-007-tailings": [-0.9, 0.45, 0.2], // 杂余升运器：左侧上
  "part-008-grain-elevator": [0.9, 0.5, 0.35], // 籽粒升运器：右侧上
  "part-009-chopper": [0, 0.15, 1], // 切碎器：尾部
  "part-010-air": [0.6, 0.85, 0.5], // 储气：右上
  "part-011-intake": [-0.7, 0.8, 0.4], // 进气：左上
  "part-012-exhaust": [0.75, 1, 0.3], // 排气后处理：右上高
  "part-013-fuel": [-0.8, 0.7, 0.45], // 燃油：左上
  "part-014-cooling": [0.15, 0.95, 0.75], // 散热除尘：上偏后
  "part-015-unload": [0.5, 0.6, -0.9], // 卸粮筒：上前
  "part-016-ladder": [-1, 0.1, 0.3], // 上车梯：左侧
  "part-017-gearbox": [0, -0.55, 0.15], // 变速箱：下方
  "part-018-wheels": [0.4, -0.35, -0.2], // 行走轮：略下外
  "part-019-axle": [-0.3, -0.5, 0], // 转向桥：下偏左
  "part-020-driveline": [0.45, -0.3, 0.45], // 中间轴传动：右下
  "part-021-covers": [0, 1, 0.2], // 护罩：正上方
  "part-022-grain-tank": [-0.15, 1, -0.35], // 粮箱：上偏前
  "part-023-engine-cover": [0.85, 0.6, -0.4], // 发动机护罩：右上
};

// 整机中心（CAD 坐标）：23 分件联合包围盒的近似中心
const ASSEMBLY_CENTER = new THREE.Vector3(3.2, 1.0, 0);

/** 单个分件的爆炸位移向量（米，档位 1 时） */
export function getExplodeOffset(modelId, center = ASSEMBLY_CENTER, partCenter = null) {
  const registered = ASSEMBLY_EXPLODE_DIRECTIONS[modelId];
  if (registered) {
    return new THREE.Vector3(...registered).normalize();
  }
  if (partCenter) {
    return new THREE.Vector3().subVectors(partCenter, center).normalize();
  }
  return null;
}

/** 爆炸距离（档位 1 时的散开半径，米） */
export const EXPLODE_DISTANCE = 4.2;

/**
 * 应用爆炸档位：把每个分件 group.position 从 CAD 原位向爆炸方向插值。
 * positions 记录各分件初始 position（CAD 原位），供回位使用。
 */
export function applyExplodeLevel(
  modelRefs,
  modelIds,
  level,
  basePositions,
  dampStates,
  delta
) {
  const clamped = THREE.MathUtils.clamp(level, 0, 1);
  const eased = THREE.MathUtils.smoothstep(clamped, 0, 1);
  for (const id of modelIds) {
    const group = modelRefs?.get(id);
    const base = basePositions.get(id);
    if (!group || !base) continue;
    const partCenter = new THREE.Vector3();
    new THREE.Box3().setFromObject(group).getCenter(partCenter);
    const direction = getExplodeOffset(id, ASSEMBLY_CENTER, partCenter);
    if (!direction) continue;
    const stateKey = id;
    const previous = dampStates.get(stateKey) ?? 0;
    const current = THREE.MathUtils.damp(previous, eased, 4, delta);
    dampStates.set(stateKey, current);
    group.position.set(
      base[0] + direction.x * EXPLODE_DISTANCE * current,
      base[1] + direction.y * EXPLODE_DISTANCE * current,
      base[2] + direction.z * EXPLODE_DISTANCE * current
    );
  }
}

/** 恢复全部 CAD 原位 */
export function resetExplodePositions(modelRefs, modelIds, basePositions) {
  for (const id of modelIds) {
    const group = modelRefs?.get(id);
    const base = basePositions.get(id);
    if (group && base) group.position.set(base[0], base[1], base[2]);
  }
}
