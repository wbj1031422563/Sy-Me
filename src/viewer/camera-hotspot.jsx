/*
 * SceneViewer 的相机与热点层：地面碰撞钳制、镜头补间、热点标注。
 * 拆分自 SceneViewer.jsx。
 */
import { useEffect, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import TWEEN from "@tweenjs/tween.js";
import { offsetShotByLift } from "./assembly-bounds.js";

/**
 * 真实感视角约束：监听 OrbitControls change，把相机与目标点钳制在地面以上。
 * 配合 OrbitControls 的 maxPolarAngle 软上限；阻尼/平移过程中逐帧生效。
 */
function CameraGroundGuard({ controlsRef, groundY = 0, constraints }) {
  useEffect(() => {
    if (!constraints?.groundClamp) return undefined;
    const controls = controlsRef.current;
    if (!controls) return undefined;
    const minCameraY = groundY + constraints.minCameraHeight;
    const minTargetY = groundY + constraints.minTargetHeight;
    const clampView = () => {
      const position = controls.object?.position;
      if (position && position.y < minCameraY) position.y = minCameraY;
      const target = controls.target;
      if (target && target.y < minTargetY) target.y = minTargetY;
    };
    clampView();
    controls.addEventListener("change", clampView);
    return () => controls.removeEventListener("change", clampView);
  }, [controlsRef, groundY, constraints]);
  return null;
}

/* ---------------- 镜头编排 ---------------- */

function CameraRig({ shot, controlsRef, assemblyLiftY = 0 }) {
  const { camera, invalidate } = useThree();

  useEffect(() => {
    if (!shot) return;
    const lifted = offsetShotByLift(shot, assemblyLiftY);
    const controls = controlsRef.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      camera.position.fromArray(lifted.position);
      if (controls) {
        controls.target.fromArray(lifted.target);
        controls.update();
      } else {
        camera.lookAt(...lifted.target);
      }
      invalidate();
      return undefined;
    }
    const from = {
      px: camera.position.x,
      py: camera.position.y,
      pz: camera.position.z,
      tx: controls ? controls.target.x : 0,
      ty: controls ? controls.target.y : 0,
      tz: controls ? controls.target.z : 0,
    };
    const to = {
      px: lifted.position[0],
      py: lifted.position[1],
      pz: lifted.position[2],
      tx: lifted.target[0],
      ty: lifted.target[1],
      tz: lifted.target[2],
    };
    const tween = new TWEEN.Tween(from)
      .to(to, shot.durationMs ?? 1500)
      .easing(TWEEN.Easing.Cubic.InOut)
      .onUpdate((v) => {
        camera.position.set(v.px, v.py, v.pz);
        if (controls) {
          controls.target.set(v.tx, v.ty, v.tz);
          controls.update();
        } else {
          camera.lookAt(v.tx, v.ty, v.tz);
        }
        invalidate();
      })
      .start();
    const stopTween = () => tween.stop();
    controls?.addEventListener("start", stopTween);
    invalidate();
    return () => {
      stopTween();
      controls?.removeEventListener("start", stopTween);
    };
  }, [shot, camera, controlsRef, invalidate, assemblyLiftY]);

  useFrame(() => {
    TWEEN.update();
  });

  return null;
}

/* ---------------- 热点 ---------------- */

function Hotspot({ spot, modelRefs, defaultModelId, active, onToggle, onLookHere, onSelect, showcase, assemblyLiftY = 0 }) {
  const [worldPos, setWorldPos] = useState(null);

  useEffect(() => {
    // anchor=node/world：直接使用 spot.position（HOT_ 解析结果或 JSON 坐标）
    if (spot.anchor === "node" || spot.anchor === "world") {
      const position = spot.position || [0, 0, 0];
      setWorldPos(new THREE.Vector3(
        position[0],
        (position[1] || 0) + (Number(assemblyLiftY) || 0),
        position[2]
      ));
      return;
    }
    // anchor=object：取所属模型包围盒中心 + offset（模型已在自适应抬升根节点下）
    const model = modelRefs.current.get(spot.modelId || defaultModelId);
    if (!model) return;
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const offset = spot.offset || [0, 0, 0];
    setWorldPos(center.add(new THREE.Vector3(...offset)));
  }, [spot, modelRefs, defaultModelId, assemblyLiftY]);

  if (!worldPos) return null;
  return (
    <Html position={worldPos} center distanceFactor={showcase ? 7 : 6} zIndexRange={[20, 0]}>
      <div className={`viewer-hotspot ${active ? "is-active" : ""} ${showcase ? "is-showcase" : ""}`}>
        <button
          type="button"
          className="viewer-hotspot-dot"
          title={spot.label}
          aria-label={spot.label}
          onClick={() => (onSelect ? onSelect(spot) : onToggle(active ? null : spot.id))}
        >
          <span className="viewer-hotspot-pulse" />
        </button>
        {active && !onSelect && (
          <div className="viewer-hotspot-panel">
            <h4>{spot.panel?.title || spot.label}</h4>
            <p>{spot.panel?.body}</p>
            {spot.shotId && onLookHere && (
              <button
                type="button"
                className="viewer-hotspot-look"
                onClick={() => onLookHere(spot.shotId)}
              >
                看这里
              </button>
            )}
          </div>
        )}
      </div>
    </Html>
  );
}

export { CameraGroundGuard, CameraRig, Hotspot };
