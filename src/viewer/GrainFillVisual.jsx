import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

/**
 * 粮仓粮位可视化：在粮箱分件（part-022-grain-tank）内腔放一块随
 * telemetry.grainFill（0..100）升降的粮堆。
 *
 * 几何随粮位变化每次重建太贵——用“固定粮堆几何 + 上下平移”方案：
 * 粮堆上表面始终在腔体内，从腔底缓慢升起，卸粮时下降回腔底隐藏。
 */

// 粮箱内腔（part-022-grain-tank 装配内 CAD 坐标，米）：
// 主箱体 x 0.24..3.29 / 竖直 y -1.57..1.44 / z -2.45..-0.47（已按世界轴换算）
const TANK_CENTER = new THREE.Vector3(1.75, -0.1, -1.5);
const TANK_HALF_WIDTH = 1.35;
const TANK_HALF_DEPTH = 0.85;
const TANK_BOTTOM_Y = -1.45;
const TANK_TOP_Y = 1.3;

// 粮堆总高（粮箱满时露出部分），平移区间 = 内腔高 - 粮堆高
const GRAIN_HEIGHT = TANK_TOP_Y - TANK_BOTTOM_Y;
const TRAVEL = GRAIN_HEIGHT;

export default function GrainFillVisual({ modelRefs, machine }) {
  const grainRef = useRef(null);
  const tankRoot = modelRefs?.current?.get("part-022-grain-tank") || null;

  // 粮堆几何：浅圆台 + 顶部微凸，模拟谷物堆面
  const geometry = useMemo(() => {
    const geo = new THREE.CylinderGeometry(
      Math.min(TANK_HALF_WIDTH, TANK_HALF_DEPTH) * 0.92,
      Math.min(TANK_HALF_WIDTH, TANK_HALF_DEPTH) * 0.98,
      GRAIN_HEIGHT,
      24,
      1,
      false
    );
    geo.translate(0, GRAIN_HEIGHT / 2, 0); // 底在 y=0，向上生长
    return geo;
  }, []);

  // 粮色材质：小麦色，轻微粗糙
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#c8a24a",
        roughness: 0.95,
        metalness: 0,
      }),
    []
  );

  useFrame(() => {
    const node = grainRef.current;
    if (!node) return;
    const fill = Math.max(0, Math.min(100, Number(machine?.telemetry?.grainFill) || 0));
    const target = tankRoot
      ? tankRoot.position.y + TANK_BOTTOM_Y + (fill / 100) * TRAVEL
      : TANK_BOTTOM_Y;
    node.position.y = THREE.MathUtils.damp(node.position.y, target, 4, 1 / 60);
    node.visible = fill > 1;
  });

  if (!tankRoot) return null;

  return (
    <mesh
      ref={grainRef}
      geometry={geometry}
      material={material}
      position={[TANK_CENTER.x, TANK_BOTTOM_Y, TANK_CENTER.z]}
      castShadow={false}
      receiveShadow={false}
      renderOrder={2}
    />
  );
}
