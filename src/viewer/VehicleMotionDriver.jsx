import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";

const DRIVE_SPEED_LIMIT = 8;
const PATH_LENGTH_LIMIT = 40;
const ROTATION_SPEED_LIMIT = Math.PI * 2;
const FORWARD_AXES = new Set(["x", "-x", "z", "-z"]);

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}

function resolveForwardAxis(value) {
  return FORWARD_AXES.has(value) ? value : "z";
}

/**
 * 驱动整车装配根节点的轻量运动预览。
 *
 * 只修改 assembly-root 的前进轴位移或 Y 轴旋转，不触碰 GLB 内部父子节点，
 * 因此可以和轮系、割台等部件动作叠加，也不会破坏自适应贴地的 Y 位移。
 */
export default function VehicleMotionDriver({ rootRef, config, motionKey, onStop }) {
  const stateRef = useRef({
    basePosition: null,
    baseRotationY: 0,
    travel: 0,
    motionDirection: 1,
    lastDirection: null,
    stopped: false,
  });

  useEffect(() => {
    const root = rootRef?.current;
    if (!root) return;
    stateRef.current = {
      basePosition: root.position.clone(),
      baseRotationY: root.rotation.y,
      travel: 0,
      motionDirection: config?.direction === -1 ? -1 : 1,
      lastDirection: config?.direction === -1 ? -1 : 1,
      stopped: false,
    };
  }, [config?.direction, motionKey, rootRef]);

  useEffect(() => {
    const root = rootRef?.current;
    const state = stateRef.current;
    if (!root || !state.basePosition) return;
    root.position.x = state.basePosition.x;
    root.position.z = state.basePosition.z;
    root.rotation.y = state.baseRotationY;
    state.travel = 0;
    state.motionDirection = config?.direction === -1 ? -1 : 1;
    state.lastDirection = state.motionDirection;
    state.stopped = false;
  }, [config?.direction, config?.resetVersion, rootRef]);

  useFrame((_, delta) => {
    const root = rootRef?.current;
    const configState = config || {};
    const state = stateRef.current;
    if (!root || !state.basePosition || configState.enabled === false || !configState.playing) {
      state.stopped = false;
      return;
    }
    if (state.stopped) return;

    const direction = configState.direction === -1 ? -1 : 1;
    if (state.lastDirection !== direction) {
      state.motionDirection = direction;
      state.lastDirection = direction;
    }

    const dt = Math.min(Math.max(delta, 0), 0.1);
    if (configState.mode === "rotate") {
      const rotationSpeed = clamp(configState.rotationSpeed ?? 0.65, 0.05, ROTATION_SPEED_LIMIT);
      root.position.x = state.basePosition.x;
      root.position.z = state.basePosition.z;
      root.rotation.y += rotationSpeed * direction * dt;
      return;
    }

    const speed = clamp(configState.speed ?? 1.2, 0.05, DRIVE_SPEED_LIMIT);
    const pathLength = clamp(configState.pathLength ?? 8, 2, PATH_LENGTH_LIMIT);
    const forwardAxis = resolveForwardAxis(configState.forwardAxis);
    const axis = forwardAxis.replace("-", "");
    const axisSign = forwardAxis.startsWith("-") ? -1 : 1;
    const halfPath = pathLength / 2;
    state.travel += state.motionDirection * speed * dt;

    if (state.travel >= halfPath || state.travel <= -halfPath) {
      state.travel = Math.min(halfPath, Math.max(-halfPath, state.travel));
      if (configState.loop !== false) {
        state.motionDirection *= -1;
      } else {
        state.stopped = true;
        onStop?.();
        return;
      }
    }

    root.position.x = state.basePosition.x;
    root.position.z = state.basePosition.z;
    root.position[axis] = state.basePosition[axis] + state.travel * axisSign;
    root.rotation.y = state.baseRotationY;
  });

  return null;
}
