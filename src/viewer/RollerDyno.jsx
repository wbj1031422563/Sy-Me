import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const ROLLER_R = 0.24; // 与建模同事「新卸粮筒+4辊.glb」里的辊同尺寸（半径 0.236≈0.24）
const ROLLER_LEN = 2.2; // 比轮宽长，侧面看辊子从轮下露出，读得出"辊台"结构
// 轮底世界高度实测（part-018 顶点采样，装配 liftY=1.57 后）：驱动/转向轮一致 ≈0.02
const WHEEL_BOTTOM_Y = 0.02;
// 辊顶与轮底的咬合深度：略高 1.5cm 消除悬缝，压进胎面一点点比"轮子悬浮"自然
const CONTACT_OVERLAP = 0.015;

/**
 * 底盘辊测试台（Maxwell 式相对运动）：车固定，4 根辊摆在前后轮下原地反转，
 * 辊缘线速度=轮缘线速度=遥测车速（ω_roller = v / r_roller，v 为 m/s），
 * 接触点无相对滑动，配合轮组 ω=v/R 呈现"整车前进"的效果。
 *
 * 辊子按真实底盘测功机（地坑式）安装：辊顶咬合轮底、辊身沉入地面以下，
 * 只在地面露出一道浅弧——地面是跑步机纹理，轮/辊/地三者接触关系自洽。
 *
 * 轮系实测（装配世界系，part-018）：
 * - 驱动轮 圆心 x≈0.55，R≈1.01 m
 * - 转向轮 圆心 x≈4.32，R≈0.81 m，z=±1.71
 */
export default function RollerDyno({ playing = true, linearSpeed = 0 }) {
  // 辊轴向沿世界 Z（与轮轴同向），辊顶面向车尾流动=反转（相对地面流向）
  const rollers = useMemo(() => ([
    // 后驱动轮下 2 根
    { x: 0.55, z: 1.75 },
    { x: 0.55, z: -1.75 },
    // 前转向轮下 2 根
    { x: 4.32, z: 1.71 },
    { x: 4.32, z: -1.71 },
  ]), []);
  const refs = useRef([]);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const speedRef = useRef(linearSpeed);
  speedRef.current = linearSpeed;
  // 辊心高度：辊顶(WHEEL_BOTTOM_Y + CONTACT_OVERLAP) 减半径
  const rollerCenterY = WHEEL_BOTTOM_Y + CONTACT_OVERLAP - ROLLER_R;

  const geometry = useMemo(() => new THREE.CylinderGeometry(ROLLER_R, ROLLER_R, ROLLER_LEN, 28), []);
  // 纵向条纹：纯色圆柱绕自身轴转视觉上读不出（无特征），条纹让"反转"可见
  const material = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 8;
    const ctx = canvas.getContext("2d");
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? "#3d434b" : "#565e68";
      ctx.fillRect(i * 6, 0, 6, 8);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(6, 1);
    return new THREE.MeshStandardMaterial({ map: tex, metalness: 0.25, roughness: 0.7 });
  }, []);

  useFrame((_, delta) => {
    if (!playingRef.current) return;
    const dt = Math.min(Math.max(delta, 0), 0.1);
    // ω = v / r：辊缘线速严格=遥测车速（轮缘线速同源），接触点不打滑
    const omega = -(speedRef.current / ROLLER_R);
    refs.current.forEach((mesh) => {
      if (mesh) mesh.rotation.y += omega * dt;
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
          position={[r.x, rollerCenterY, r.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          castShadow
        />
      ))}
    </group>
  );
}
