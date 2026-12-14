// 测量 GLB 中所有 mesh 节点的世界包围盒（支持 TRS 与 matrix 两种节点形式）
import { readFileSync } from "node:fs";

function parseGlb(path) {
  const buf = readFileSync(path);
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.slice(20, 20 + jsonLen).toString("utf8"));
}

function trsToMatrix(n) {
  const t = n.translation || [0, 0, 0];
  const s = n.scale || [1, 1, 1];
  let r = n.rotation || [0, 0, 0, 1];
  if (n.matrix) return n.matrix.slice();
  // column-major 4x4 = R * S，再平移
  const [x, y, z, w] = r;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const m = [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
  return m;
}

function mul(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

function worldBox(json, nameFilter) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let meshNodes = 0;
  const visit = (nodeIndex, parentMatrix) => {
    const node = json.nodes[nodeIndex];
    const local = trsToMatrix(node);
    const world = mul(parentMatrix, local);
    if (node.mesh !== undefined && (!nameFilter || nameFilter.test(node.name || ""))) {
      meshNodes += 1;
      for (const prim of json.meshes[node.mesh].primitives || []) {
        const acc = json.accessors[prim.attributes.POSITION];
        if (!acc?.min || !acc?.max) continue;
        for (const cx of [acc.min[0], acc.max[0]]) {
          for (const cy of [acc.min[1], acc.max[1]]) {
            for (const cz of [acc.min[2], acc.max[2]]) {
              const p = transformPoint(world, [cx, cy, cz]);
              for (let i = 0; i < 3; i++) {
                min[i] = Math.min(min[i], p[i]);
                max[i] = Math.max(max[i], p[i]);
              }
            }
          }
        }
      }
    }
    for (const child of node.children || []) visit(child, world);
  };
  const rootMatrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const scene of json.scenes || []) {
    for (const root of scene.nodes || []) visit(root, rootMatrix);
  }
  return { min, max, meshNodes };
}

const [path, namePattern] = process.argv.slice(2);
const json = parseGlb(path);
const filter = namePattern ? new RegExp(namePattern) : null;
const box = worldBox(json, filter);
const fmt = (v) => v.map((n) => n.toFixed(2)).join(", ");
console.log(`file: ${path}`);
if (filter) console.log(`filter: ${namePattern}`);
console.log(`mesh nodes measured: ${box.meshNodes}`);
console.log(`min: [${fmt(box.min)}]`);
console.log(`max: [${fmt(box.max)}]`);
console.log(`size: [${box.max.map((v, i) => (v - box.min[i]).toFixed(2)).join(", ")}]`);
console.log(`center: [${box.max.map((v, i) => ((v + box.min[i]) / 2).toFixed(2)).join(", ")}]`);
