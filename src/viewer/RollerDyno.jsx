import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const ROLLER_R = 0.24; // 与建模同事「新卸粮筒+4辊.glb」里的辊同尺寸（半径 0.236≈0.24）
const ROLLER_LEN = 2.2; // 比轮宽长，侧面看辊子从轮下露出，读得出"辊台"结构

/**
 * 底盘辊测试台（Maxwell 式相对运动）：车固定，4 根辊摆在前后轮下原地反转，
 * 辊缘线速度=对应轮缘线速度（ω_roller = ω_wheel × R_wheel / r_roller），
 * 接触点无相对滑动，配合轮组 K 帧转速呈现"整车前进"的效果。
 *
 * 轮系实测（装配世界系，part-018）：
 * - 驱动轮 圆心 x≈0.55，R≈1.01 m，K 帧角速 3.125 rad/s → 轮缘线速 3.16 m/s
 * - 转向轮 圆心 x≈4.32，R≈0.81 m，z=±1.71，K 帧角速 -4.167 rad/s → 轮缘线速 3.37 m/s
 */
export default function RollerDyno({ playing = true, y = 0.006 }) {
  const rollers = useMemo(() => {
    const driveOmega = 3.125; // 生产注册 drive-wheels 角速
    const steerOmega = -4.167; // 生产注册 steer-wheels 角速（反向）
    return [
      // 后驱动轮下 2 根：轮缘线速一致（3.16 vs 3.37 差 7%，取驱动轮为准）
      { x: 0.55, z: 1.75, omega: -(driveOmega * 1.01) / ROLLER_R },
      { x: 0.55, z: -1.75, omega: -(driveOmega * 1.01) / ROLLER_R },
      // 前转向轮下 2 根：轮角速本身为负（反向），辊再反 → 与驱动辊同号
      { x: 4.32, z: 1.71, omega: -(steerOmega * 0.81) / ROLLER_R },
      { x: 4.32, z: -1.71, omega: -(steerOmega * 0.81) / ROLLER_R },
    ];
  }, []);
  const refs = useRef([]);
  const playingRef = useRef(playing);
  playingRef.current = playing;

  const geometry = useMemo(() => new THREE.CylinderGeometry(ROLLER_R, ROLLER_R, ROLLER_LEN, 28), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    color: "#3d434b",
    metalness: 0.25,
    roughness: 0.7,
  }), []);

  useFrame((_, delta) => {
    if (!playingRef.current) return;
    const dt = Math.min(Math.max(delta, 0), 0.1);
    refs.current.forEach((mesh, i) => {
      if (mesh) mesh.rotation.y += rollers[i].omega * dt;
    });
  });

  return (
    <group>
      {rollers.map((r, i) => (
        <mesh
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          geometry={geometry}
          material={material}
          position={[r.x, y + ROLLER_R, r.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          castShadow
        />
      ))}
    </group>
  );
}
