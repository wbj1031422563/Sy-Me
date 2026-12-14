import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { measureObjectsBounds } from "./assembly-bounds.js";

const SOFTBOXES = [
  { position: [1, 6, 0], size: [9, 4], color: "#fff5e7", intensity: 3.4 },
  { position: [-6, 2, 3], size: [4, 5], color: "#eef5ff", intensity: 1.7 },
  { position: [4, 2, -5], size: [6, 2], color: "#ffffff", intensity: 2.8 },
];

export function StudioLighting() {
  const { gl, scene, invalidate } = useThree();
  const [contextVersion, setContextVersion] = useState(0);

  useEffect(() => {
    const rebuildLighting = () => setContextVersion((version) => version + 1);
    const canvas = gl.domElement;
    canvas.addEventListener("webglcontextrestored", rebuildLighting);
    return () => canvas.removeEventListener("webglcontextrestored", rebuildLighting);
  }, [gl]);

  useLayoutEffect(() => {
    const canRenderHalfFloat = gl.capabilities.isWebGL2
      ? gl.extensions.has("EXT_color_buffer_float") || gl.extensions.has("EXT_color_buffer_half_float")
      : gl.extensions.has("EXT_color_buffer_half_float");
    if (!canRenderHalfFloat) return undefined;

    // 环境贴图只捕捉柔光板。切换镜头时无需重绘，GLB 材质也无需替换。
    const lighting = new THREE.Scene();
    lighting.background = new THREE.Color().setScalar(0.19);
    const geometry = new THREE.PlaneGeometry();
    for (const { position, size, color, intensity } of SOFTBOXES) {
      const material = new THREE.MeshBasicMaterial({ toneMapped: false });
      material.color.set(color).multiplyScalar(intensity);
      const panel = new THREE.Mesh(geometry, material);
      panel.position.fromArray(position);
      panel.scale.set(...size, 1);
      panel.lookAt(0, 0, 0);
      lighting.add(panel);
    }
    const generator = new THREE.PMREMGenerator(gl);
    const environment = generator.fromScene(lighting, 0.04);
    generator.dispose();
    geometry.dispose();
    lighting.children.forEach((panel) => panel.material.dispose());

    const previous = scene.environment;
    scene.environment = environment.texture;
    invalidate();
    return () => {
      if (scene.environment === environment.texture) scene.environment = previous;
      environment.dispose();
      invalidate();
    };
  }, [contextVersion, gl, invalidate, scene]);

  return (
    <>
      <hemisphereLight args={["#edf3fd", "#5c5955", 0.65]} />
      <directionalLight position={[5, 8, 6]} color="#fff5e7" intensity={1.25} />
      <directionalLight position={[-4, 4, -6]} color="#eef5ff" intensity={0.65} />
    </>
  );
}

const floorVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const floorFragment = `
  uniform vec3 backdrop;
  uniform vec3 floorColor;
  uniform float floorSize;
  uniform vec2 center;
  uniform vec2 footprint;
  uniform float shadowStrength;
  varying vec2 vUv;
  void main() {
    vec2 point = (vUv - 0.5) * floorSize;
    vec2 fromModel = vec2(point.x, -point.y) - center;
    float backdropBlend = smoothstep(0.06, 0.45, length(point) / floorSize);
    vec3 color = mix(floorColor, backdrop, backdropBlend);
    float contact = 1.0 - smoothstep(0.15, 1.35, length(fromModel / footprint));
    gl_FragColor = vec4(color * (1.0 - shadowStrength * contact), 1.0);
    #include <encodings_fragment>
  }
`;

export function StudioFloor({ ground, background, models, modelsInfo, modelRefs, visibility, assemblyLiftY }) {
  const invalidate = useThree((state) => state.invalidate);
  const size = Math.max(ground.size ?? 72, 180);
  const uniforms = useMemo(() => ({
    backdrop: { value: new THREE.Color(background) },
    floorColor: { value: new THREE.Color(ground.color || "#8f98a2") },
    floorSize: { value: size },
    center: { value: new THREE.Vector2() },
    footprint: { value: new THREE.Vector2(1, 1) },
    shadowStrength: { value: 0 },
  }), [background, ground.color, size]);

  useEffect(() => {
    const updateShadow = () => {
      const visibleModels = models.filter(({ id }) => modelsInfo[id] && visibility[id] !== false);
      const groups = visibleModels
        .map(({ id }) => modelRefs.current.get(id))
        .filter(Boolean);
      const bounds = measureObjectsBounds(groups);
      if (bounds) {
        uniforms.center.value.set(bounds.center[0], bounds.center[2]);
        uniforms.footprint.value.set(
          Math.max(bounds.size[0] * 0.56, 0.15),
          Math.max(bounds.size[2] * 0.56, 0.15)
        );
        const height = Math.max(bounds.min[1] - (ground.y ?? 0), 0);
        uniforms.shadowStrength.value = 0.34 / (1 + height);
      } else {
        uniforms.shadowStrength.value = 0;
      }
      invalidate();
      return visibleModels;
    };
    const visibleModels = updateShadow();
    // 单件有入场缩放，动画结束后更新一次，避免逐帧遍历网格。
    if (!visibleModels.some((model) => model.reveal !== false)) return undefined;
    const timer = setTimeout(updateShadow, 950);
    return () => clearTimeout(timer);
  }, [assemblyLiftY, ground.y, invalidate, modelRefs, models, modelsInfo, uniforms, visibility]);

  return (
    <mesh name="product-studio-floor" position={[0, ground.y ?? 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[size, size]} />
      <shaderMaterial uniforms={uniforms} vertexShader={floorVertex} fragmentShader={floorFragment} />
    </mesh>
  );
}
