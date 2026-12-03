import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

function InstancedBoxes({ boxes, color, metalness = 0.25, roughness = 0.65, emissive, emissiveIntensity = 0 }) {
  const meshRef = useRef(null);
  const geometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    emissive: emissive || "#000000",
    emissiveIntensity,
    toneMapped: emissiveIntensity > 0 ? false : true,
  }), [color, emissive, emissiveIntensity, metalness, roughness]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    boxes.forEach(([x, y, z, width, height, depth], index) => {
      matrix.compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion(),
        new THREE.Vector3(width, height, depth),
      );
      mesh.setMatrixAt(index, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [boxes]);

  if (!boxes.length) return null;
  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, boxes.length]}
      castShadow={false}
      receiveShadow={false}
    />
  );
}

function buildRackBoxes({ rackXs, depth, rackHeight, baySpacing }) {
  const posts = [];
  const shelves = [];
  const levels = [1.2, 2.8, 4.4, 6];
  const zStart = -depth / 2 + 1.5;
  const bayCount = Math.floor((depth - 3) / baySpacing);

  rackXs.forEach((x) => {
    for (let bay = 0; bay <= bayCount; bay += 1) {
      const z = zStart + bay * baySpacing;
      posts.push([x - 1.35, rackHeight / 2, z, 0.16, rackHeight, 0.16]);
      posts.push([x + 1.35, rackHeight / 2, z, 0.16, rackHeight, 0.16]);
    }
    levels.forEach((y) => {
      const segmentCount = Math.max(1, bayCount);
      for (let bay = 0; bay < segmentCount; bay += 1) {
        shelves.push([
          x,
          y,
          zStart + bay * baySpacing + baySpacing / 2,
          2.7,
          0.12,
          baySpacing - 0.2,
        ]);
      }
    });
  });

  return { posts, shelves };
}

function buildColumns({ width, depth, height }) {
  const columns = [];
  const xValues = [-width / 2 + 1.5, width / 2 - 1.5];
  const zCount = Math.max(2, Math.floor(depth / 6));
  xValues.forEach((x) => {
    for (let index = 0; index <= zCount; index += 1) {
      const z = -depth / 2 + (depth / zCount) * index;
      columns.push([x, height / 2, z, 0.28, height, 0.28]);
    }
  });
  return columns;
}

function buildCeilingBeams({ width, depth, height }) {
  const beams = [];
  const count = Math.max(2, Math.floor(depth / 6));
  for (let index = 0; index <= count; index += 1) {
    const z = -depth / 2 + (depth / count) * index;
    beams.push([0, height - 0.2, z, width - 1.8, 0.22, 0.22]);
  }
  return beams;
}

/**
 * 低负载仓库壳体：用于没有仓库 GLB 时先验证分区、镜头和导览。
 * 重复货架/柱网使用 InstancedMesh，后续替换为真实建筑模型时可直接移除该扩展。
 */
export default function WarehouseShellExtension({ config }) {
  const params = config?.params || {};
  const width = Math.max(24, Number(params.width) || 44);
  const depth = Math.max(18, Number(params.depth) || 30);
  const height = Math.max(6, Number(params.height) || 9);
  const rackHeight = Math.min(height - 1.2, Math.max(3.5, Number(params.rackHeight) || 6.2));
  const rackBoxes = useMemo(() => {
    const rackXs = Array.isArray(params.rackXs) && params.rackXs.length
      ? params.rackXs
      : [-14, -5, 4, 13];
    return buildRackBoxes({ rackXs, depth, rackHeight, baySpacing: 4.6 });
  }, [depth, params.rackXs, rackHeight]);
  const columns = useMemo(() => buildColumns({ width, depth, height }), [depth, height, width]);
  const ceilingBeams = useMemo(() => buildCeilingBeams({ width, depth, height }), [depth, height, width]);
  const routeLines = useMemo(() => [
    [0, 0.045, -depth / 2 + 1.1, width - 3, 0.035, 0.08],
    [0, 0.046, depth / 2 - 1.1, width - 3, 0.035, 0.08],
    [-width / 2 + 3.2, 0.047, 0, 0.08, 0.035, depth - 3],
  ], [depth, width]);
  const headerMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#10171c", metalness: 0.2, roughness: 0.72 }),
    []
  );
  const accentMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: "#f0c45c",
      emissive: "#f0c45c",
      emissiveIntensity: 1.1,
      toneMapped: false,
    }),
    []
  );

  return (
    <group name={config?.id || "warehouse-shell"}>
      <InstancedBoxes boxes={columns} color="#27323a" metalness={0.65} roughness={0.36} />
      <InstancedBoxes boxes={ceilingBeams} color="#1b252d" metalness={0.7} roughness={0.34} />
      <InstancedBoxes boxes={rackBoxes.posts} color="#69777d" metalness={0.72} roughness={0.32} />
      <InstancedBoxes boxes={rackBoxes.shelves} color="#35454d" metalness={0.42} roughness={0.54} />
      <InstancedBoxes
        boxes={routeLines}
        color="#d8aa42"
        metalness={0.22}
        roughness={0.28}
        emissive="#d8aa42"
        emissiveIntensity={1.2}
      />
      <mesh position={[0, height - 0.62, -depth / 2 + 0.6]} material={headerMaterial}>
        <boxGeometry args={[width - 2, 0.08, 0.08]} />
      </mesh>
      <mesh position={[0, height - 1.4, -depth / 2 + 0.56]} material={accentMaterial}>
        <boxGeometry args={[Math.min(12, width * 0.42), 0.12, 0.06]} />
      </mesh>
    </group>
  );
}
