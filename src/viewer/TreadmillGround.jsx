import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const CANVAS = 512;
const TILE_WORLD = 6; // 一张纹理对应的地面尺寸（米）

function createFieldTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS;
  canvas.height = CANVAS;
  const ctx = canvas.getContext("2d");
  // 麦茬地底色（与展厅地面同族色）
  ctx.fillStyle = "#4f4a37";
  ctx.fillRect(0, 0, CANVAS, CANVAS);
  // 垄向条痕（沿纹理 v 方向的浅条纹，行驶方向的平行参照）
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * CANVAS;
    ctx.fillStyle = `rgba(${30 + Math.random() * 40}, ${28 + Math.random() * 36}, ${18 + Math.random() * 24}, 0.25)`;
    ctx.fillRect(x, 0, 1.5 + Math.random() * 3, CANVAS);
  }
  // 麦茬短杆（随机小竖点，提供主要运动视差线索）
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * CANVAS;
    const y = Math.random() * CANVAS;
    const l = 2 + Math.random() * 5;
    const shade = 90 + Math.random() * 90;
    ctx.strokeStyle = `rgba(${shade + 40}, ${shade + 10}, ${shade - 40}, ${0.35 + Math.random() * 0.4})`;
    ctx.lineWidth = 1 + Math.random() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 2, y + l);
    ctx.stroke();
  }
  // 土块/秸秆碎屑暗斑
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * CANVAS;
    const y = Math.random() * CANVAS;
    const r = 1 + Math.random() * 3.5;
    ctx.fillStyle = `rgba(${25 + Math.random() * 30}, ${22 + Math.random() * 26}, ${14 + Math.random() * 18}, ${0.2 + Math.random() * 0.3})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * 跑步机地面：车固定不动，地面纹理按车速向后滚动，
 * 与轮组原地旋转配合产生"整机前进"的相对运动错觉。
 *
 * speed 取遥测车速（m/s），与轮速 ω=v/R 严格同源，接触点无打滑。
 *
 * 轴向：GS8239 车头朝世界 -X（割台 bbox x≈-4.3，轮系 x∈[0,5]）。
 * plane 旋转 -90° 后纹理 u 轴↔世界 X：车向 -X 前进，地面相对车向 +X
 * 流动 → 图案沿 +X 移动 → offset.x 递减（offset 增大=图案向 -X 移动）。
 * repeat 必须设为 size/TILE_WORLD，否则一张贴图拉满整个地面，
 * 滚速按 TILE_WORLD 换算会快 size/TILE_WORLD 倍。
 */
export default function TreadmillGround({ speed = 0, y = 0, size = 220, color = "#4f4a37" }) {
  const texture = useMemo(() => {
    const t = createFieldTexture();
    t.repeat.set(size / TILE_WORLD, size / TILE_WORLD);
    return t;
  }, [size]);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    // 车头 -X：地面图案向 +X 流动 = offset.x 递减
    texture.offset.x -= (speedRef.current * dt) / TILE_WORLD;
  });

  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[size, size]} />
      <meshStandardMaterial
        map={texture}
        color={color}
        metalness={0.05}
        roughness={0.95}
      />
    </mesh>
  );
}
