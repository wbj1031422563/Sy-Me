/**
 * 节点旋转动作的几何自动分析。
 *
 * 背景：分件 GLB 由 CAD 直接导出（根节点 scale≈0.01、约 +90°X），旋转关节
 * 的「轴」有两种信息来源——建模者命名（"旋转z" 等，三次踩坑证明不可信）和
 * 几何本身。本模块只信几何：对目标节点做包围盒 + 顶点采样分析，输出
 *
 *   - axis：推荐的本地旋转轴（"x" | "y" | "z"）
 *   - pivot：轴心类型判定（"node" 节点原点在轴线上 / "center" 需绕 bbox 中心）
 *   - shape：形状分类（"shaft" 轴类件长轴即旋转轴 / "disc" 盘类件短轴法向即旋转轴）
 *   - radii / elongation / confidence：判据数值与置信度（0..1）
 *   - warnings：人工确认时需要注意的点（三向均分、原点偏离过大等）
 *
 * 判据（与 docs/machine-motion-plan.md 的三类轴心规划一致）：
 *   轴类件（搅龙/传动轴）：bbox 最长边 ≫ 次长边 → 旋转轴 = 最长边方向。
 *   盘类件（轮子）：bbox 最短边 ≪ 最长边 → 旋转轴 = 最短边方向（轮轴向）。
 *   两者都不显著 → 低置信度，建议人工在实验室页确认。
 *
 * 类型判定（pivot）用「节点原点到轴线的距离 / 特征半径」：轴类件看原点
 * 到长轴中线的垂直距离；盘类件看原点与 bbox 中心在轮轴方向上的偏移。
 * 阈值 0.05（相对半径 5%）以内视为同轴——与 E2E 实测的轮心/轴线偏差量级
 * 匹配（驱动轮 <1% 直转、转向轮 ~50% 必须走 pivot）。
 */

import * as THREE from "three";

/** 原点到轴线距离低于特征半径该比例时视为「在轴线上」（类型 1） */
const COAXIAL_TOLERANCE = 0.05;
/** 轴类件：最长/次长 ≥ SHAFT_RATIO（细长比，搅龙 4.6、传动轴 4.7 均富余） */
const SHAFT_RATIO = 2.5;
/** 盘类件：最长≈次长（max/mid ≤ DISC_ROUND_RATIO，轮子≈1）且最长/最短 ≥ DISC_FLAT_RATIO
 *  （扁平比；农机宽胎轮径/轮宽≈2.5，宽胎不能漏报，取 1.8） */
const DISC_ROUND_RATIO = 1.3;
const DISC_FLAT_RATIO = 1.8;

const AXIS_KEYS = ["x", "y", "z"];
const AXIS_VECTORS = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

/**
 * 收集节点子树（含自身）的顶点位置，变换到「节点父本地空间」（与
 * applySpinWithPivot 同一坐标系，pivot 判定才能和运行时对上）。
 * 用 index+position attribute 步进采样，单节点上限 maxSamples，避免
 * 百万顶点级分件把实验室页卡死。
 */
export function sampleVertexPositions(node, { maxSamples = 20000 } = {}) {
  const parentInv = new THREE.Matrix4();
  if (node.parent) {
    parentInv.copy(node.parent.matrixWorld).invert();
  }
  const positions = [];
  const tmp = new THREE.Vector3();
  let seen = 0;
  node.traverse((child) => {
    if (seen >= maxSamples) return;
    if (!child.isMesh || !child.geometry?.attributes?.position) return;
    child.updateWorldMatrix(true, false);
    const toParent = new THREE.Matrix4().multiplyMatrices(parentInv, child.matrixWorld);
    const attr = child.geometry.attributes.position;
    const stride = Math.max(1, Math.ceil(attr.count / maxSamples));
    for (let i = 0; i < attr.count && seen < maxSamples; i += stride) {
      tmp.fromBufferAttribute(attr, i).applyMatrix4(toParent);
      positions.push(tmp.x, tmp.y, tmp.z);
      seen += 1;
    }
  });
  return { positions, count: seen };
}

/**
 * 切片方差法：三向相近回转体的轴向判定（015 竖搅龙类——轴芯+螺旋叶片
 * 把 bbox 撑满成立方，比例判据失效）。 *
 * 原理：旋转件必然绕轴旋转对称——绕真轴看顶点方位角分布是均匀的
 * （螺旋搅龙沿轴各高度的叶片方位不同，沿轴积分覆盖全圆周；盘类件
 * 垂直轴向的投影是整环）。错误轴向把立体结构投影压扁，顶点集中在
 * 少数方位角扇区。用方位角直方图熵（归一化到 0..1）度量，熵越高越
 * 像旋转轴。辅以切片轨道波动（片质心到轴线距离的变异系数，捕捉
 * 单侧特征破坏每片同轴性的情况）做次级排序。
 *
 * 得分 = (1 - 角向熵) + 0.5 × 轨道波动，越小越像旋转轴，
 * 候选方向 = 3 个 bbox 轴 + 3 个协方差主轴。
 */
export function sliceVarianceAxes(positions, { angleBins = 24 } = {}) {
  const n = positions.length / 3;
  const c = new THREE.Vector3();
  for (let i = 0; i < positions.length; i += 3) {
    c.x += positions[i]; c.y += positions[i + 1]; c.z += positions[i + 2];
  }
  c.multiplyScalar(1 / n);

  // 候选方向 = 3 个 bbox 轴 + 3 个协方差主轴（Jacobi 特征分解）
  const cov = [0, 0, 0, 0, 0, 0, 0, 0, 0]; // 行主序 3x3
  const p = new THREE.Vector3();
  for (let i = 0; i < positions.length; i += 3) {
    p.set(positions[i] - c.x, positions[i + 1] - c.y, positions[i + 2] - c.z);
    cov[0] += p.x * p.x; cov[1] += p.x * p.y; cov[2] += p.x * p.z;
    cov[4] += p.y * p.y; cov[5] += p.y * p.z; cov[8] += p.z * p.z;
  }
  cov[3] = cov[1]; cov[6] = cov[2]; cov[7] = cov[5];
  const axes = [AXIS_VECTORS.x.clone(), AXIS_VECTORS.y.clone(), AXIS_VECTORS.z.clone()];
  for (const v of jacobiEigenVectors3(cov)) axes.push(v);

  const scored = axes.map((dir) => {
    // 方位角直方图熵：绕 dir 看顶点分布是否旋转对称
    const u = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const e1 = new THREE.Vector3().crossVectors(dir, u).normalize();
    const e2 = new THREE.Vector3().crossVectors(dir, e1).normalize();
    const hist = new Array(angleBins).fill(0);
    for (let i = 0; i < positions.length; i += 3) {
      p.set(positions[i] - c.x, positions[i + 1] - c.y, positions[i + 2] - c.z);
      const ang = Math.atan2(p.dot(e2), p.dot(e1));
      const b = Math.min(angleBins - 1, Math.floor(((ang + Math.PI) / (2 * Math.PI)) * angleBins));
      hist[b] += 1;
    }
    let entropy = 0;
    for (const h of hist) {
      if (h <= 0) continue;
      const pr = h / n;
      entropy -= pr * Math.log(pr);
    }
    const angularScore = 1 - entropy / Math.log(angleBins);

    // 次级：切片轨道波动（片质心到轴线距离的变异系数）
    const ts = [];
    for (let i = 0; i < positions.length; i += 3) {
      p.set(positions[i] - c.x, positions[i + 1] - c.y, positions[i + 2] - c.z);
      ts.push(p.dot(dir));
    }
    let tMin = Infinity, tMax = -Infinity;
    for (const t of ts) { if (t < tMin) tMin = t; if (t > tMax) tMax = t; }
    const span = tMax - tMin || 1e-6;
    const sliceBins = 16;
    const binCount = new Array(sliceBins).fill(0);
    const binCentroid = Array.from({ length: sliceBins }, () => new THREE.Vector3());
    for (let i = 0; i < ts.length; i++) {
      const b = Math.min(sliceBins - 1, Math.floor(((ts[i] - tMin) / span) * sliceBins));
      binCount[b] += 1;
      binCentroid[b].x += positions[i * 3]; binCentroid[b].y += positions[i * 3 + 1]; binCentroid[b].z += positions[i * 3 + 2];
    }
    const orbit = [];
    for (let b = 0; b < sliceBins; b++) {
      if (binCount[b] < 5) continue;
      const g = binCentroid[b].multiplyScalar(1 / binCount[b]).sub(c);
      const along = g.dot(dir);
      orbit.push(Math.sqrt(Math.max(0, g.lengthSq() - along * along)));
    }
    const cv = (arr) => {
      if (arr.length < 4) return 0;
      const mean = arr.reduce((a, v) => a + v, 0) / arr.length;
      if (mean <= 1e-6) return 0;
      const std = Math.sqrt(arr.reduce((a, v) => a + (v - mean) * (v - mean), 0) / arr.length);
      return std / mean;
    };
    const orbitScore = cv(orbit);
    return { dir, score: angularScore + 0.5 * orbitScore, orbitStd: orbitScore, ringMean: angularScore };
  });
  return scored.sort((a, b) => a.score - b.score);
}

/** 3x3 对称矩阵 Jacobi 特征分解，返回按特征值降序的单位特征向量 */
function jacobiEigenVectors3(m) {
  const a = m.slice();
  const v = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  for (let sweep = 0; sweep < 24; sweep++) {
    let off = Math.abs(a[1]) + Math.abs(a[2]) + Math.abs(a[5]);
    if (off < 1e-10) break;
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[i * 3 + j]) < 1e-12) continue;
      const theta = 0.5 * Math.atan2(2 * a[i * 3 + j], a[j * 3 + j] - a[i * 3 + i]);
      const cos = Math.cos(theta), sin = Math.sin(theta);
      for (let k = 0; k < 3; k++) {
        const aik = a[i * 3 + k], ajk = a[j * 3 + k];
        a[i * 3 + k] = cos * aik + sin * ajk;
        a[j * 3 + k] = -sin * aik + cos * ajk;
      }
      for (let k = 0; k < 3; k++) {
        const aki = a[k * 3 + i], akj = a[k * 3 + j];
        a[k * 3 + i] = cos * aki + sin * akj;
        a[k * 3 + j] = -sin * aki + cos * akj;
      }
      // 旋转特征向量列 i/j
      const vi = v[i].clone(), vj = v[j].clone();
      v[i] = vi.multiplyScalar(cos).addScaledVector(vj, sin);
      v[j] = vj.multiplyScalar(cos).addScaledVector(vi.clone().negate(), sin);
    }
  }
  const order = [0, 1, 2].sort((x, y) => a[y * 3 + y] - a[x * 3 + x]);
  return order.map((k) => v[k].normalize());
}

/**
 * 对一个节点做旋转动作几何分析。
 * @param {THREE.Object3D} node 目标旋转节点（需在场景图中，matrixWorld 最新）
 * @param {object} [options]
 * @param {number} [options.maxSamples] 顶点采样上限
 * @returns {MotionAnalysis}
 */
export function analyzeSpinNode(node, { maxSamples = 20000 } = {}) {
  const { positions } = sampleVertexPositions(node, { maxSamples });
  if (positions.length < 9) {
    return {
      axis: null, pivot: null, shape: "unknown", confidence: 0,
      radii: [0, 0, 0], center: [0, 0, 0], origin: [0, 0, 0],
      elongation: 1, flattening: 1, warnings: ["顶点采样不足，无法分析"],
    };
  }
  // bbox（父本地空间）
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (let i = 0; i < positions.length; i += 3) {
    min.x = Math.min(min.x, positions[i]); max.x = Math.max(max.x, positions[i]);
    min.y = Math.min(min.y, positions[i + 1]); max.y = Math.max(max.y, positions[i + 1]);
    min.z = Math.min(min.z, positions[i + 2]); max.z = Math.max(max.z, positions[i + 2]);
  }
  const size = new THREE.Vector3().subVectors(max, min);
  const center = new THREE.Vector3().addVectors(max, min).multiplyScalar(0.5);
  const dims = [
    { key: "x", len: size.x },
    { key: "y", len: size.y },
    { key: "z", len: size.z },
  ].sort((a, b) => b.len - a.len);
  const longest = dims[0].len || 1e-6;
  const middle = dims[1].len || 1e-6;
  const shortest = dims[2].len || 1e-6;
  const elongation = longest / middle;
  const flattening = longest / shortest;

  // 形状分类 → 旋转轴
  let shape = "unknown";
  let axis = null;
  let confidence = 0;
  const warnings = [];
  if (elongation >= SHAFT_RATIO) {
    shape = "shaft";
    axis = dims[0].key;
    confidence = Math.min(1, (elongation / SHAFT_RATIO) * 0.7);
  } else if (
    longest / middle <= DISC_ROUND_RATIO
    && flattening >= DISC_FLAT_RATIO
  ) {
    shape = "disc";
    axis = dims[2].key;
    confidence = Math.min(1, (flattening / DISC_FLAT_RATIO) * 0.7);
  } else {
    // 三向相近：bbox 判据失效（015 竖搅龙类），退化到切片方差法
    // （角向熵为主判据：旋转件绕真轴的顶点方位角分布均匀，熵≈1；
    //   错误轴向把结构投影压扁，熵低。已对 015 三条搅龙回归验证——
    //   竖搅龙 z 区分度 1.29、横/回转搅龙 x 1.9/4.3、出粮口 1.0 拒判）
    const ranked = sliceVarianceAxes(positions);
    const best = ranked[0];
    const runnerUp = ranked[1];
    if (best && Number.isFinite(best.score)) {
      shape = "rotational";
      axis = closestAxisKey(best.dir);
      // 区分度 = 次优分数/最优分数，≥1.2 才算该轴显著胜出
      const margin = runnerUp?.score > 0 ? runnerUp.score / best.score : 1;
      confidence = Math.max(0.2, Math.min(0.85, (margin - 1) * 1.5 + 0.25));
      if (margin < 1.2) {
        warnings.push(
          `切片方差法区分度不足（次优/最优 ${margin.toFixed(2)}，≥1.2 才显著），` +
          "轴向建议人工在 3D 预览里确认"
        );
      }
      const orbitPct = best.orbitStd > 0 ? (best.orbitStd / best.orbitMean) * 100 : 0;
      if (orbitPct > 25) {
        warnings.push(`最优轴切片质心轨道波动 ${orbitPct.toFixed(0)}%（回转体应 <25%），几何可能非旋转对称`);
      }
    } else {
      warnings.push("切片分片不足（顶点沿各向分布过窄），无法判轴，请人工确认");
      confidence = 0.1;
    }
  }

  // 轴心类型：节点原点到「过 bbox 中心、沿推荐轴的直线」的垂直距离
  const origin = new THREE.Vector3(0, 0, 0); // 节点原点在父本地空间即 (0,0,0)
  let pivot = null;
  let axialOffset = 0;
  if (axis) {
    const axisVec = AXIS_VECTORS[axis];
    const toOrigin = origin.clone().sub(center);
    const along = toOrigin.dot(axisVec);
    const radial = toOrigin.clone().sub(axisVec.clone().multiplyScalar(along));
    axialOffset = Math.abs(toOrigin.dot(axisVec));
    const featureRadius = shape === "shaft" ? middle / 2 : longest / 2;
    const radialRatio = featureRadius > 1e-6 ? radial.length() / featureRadius : Infinity;
    pivot = radialRatio <= COAXIAL_TOLERANCE ? "node" : "center";
    if (pivot === "center") {
      warnings.push(
        `节点原点偏离轴线（径向偏移为特征半径的 ${(radialRatio * 100).toFixed(0)}%），` +
        "需 pivot:\"center\" 绕几何中心转"
      );
    }
    if (shape === "disc") {
      warnings.push("盘类件：请确认旋转轴方向是否为最短边法向（轮轴向）");
    }
  }

  return {
    axis,
    pivot,
    shape,
    confidence,
    radii: [size.x, size.y, size.z],
    center: [center.x, center.y, center.z],
    origin: [origin.x, origin.y, origin.z],
    axialOffset,
    elongation,
    flattening,
    warnings,
  };
}

/** 方向向量到最近坐标轴的单位向量（切片方差法输出转注册表 axis 键用） */
function closestAxisKey(dir) {
  const ax = Math.abs(dir.x), ay = Math.abs(dir.y), az = Math.abs(dir.z);
  if (ax >= ay && ax >= az) return "x";
  if (ay >= az) return "y";
  return "z";
}

/**
 * 遍历 GLB 根，对「看起来可旋转」的节点逐个分析，输出候选清单。
 * 过滤：mesh 数 > 0、子树 bbox 有体积。跳过 GLB 根节点本身（CAD 根
 * 通常承载 X+90° 全局变换，不是动作节点）。
 *
 * @param {THREE.Object3D} root GLTFLoader 解析出的场景根
 * @param {object} [options]
 * @param {number} [options.maxSamples] 每节点采样上限
 * @returns {Array<{node: Object3D, name: string, analysis: MotionAnalysis}>}
 */
export function listSpinCandidates(root, options = {}) {
  const candidates = [];
  root.updateWorldMatrix(true, true);
  root.traverse((node) => {
    if (node === root) return;
    let hasMesh = false;
    node.traverse((c) => { if (c.isMesh) hasMesh = true; });
    if (!hasMesh) return;
    const analysis = analyzeSpinNode(node, options);
    candidates.push({ node, name: node.name || `(unnamed #${node.id})`, analysis });
  });
  return candidates.sort((a, b) => b.analysis.confidence - a.analysis.confidence);
}

/**
 * 由形状与机器状态推一个粗略 rate 建议（rad/s）。仅是起点，实际观感
 * 由人工在实验室页调：轮子按「演示转速」、轴类按脱粒链节奏给档位。
 */
export function suggestRate(analysis) {
  if (!analysis) return 2;
  if (analysis.shape === "disc") return 2.2;   // 轮子（与已验证的 018 一致）
  if (analysis.shape === "shaft") return 6;    // 传动/脱粒轴（与 020 一致）
  if (analysis.shape === "rotational") return 4; // 回转体（与已注册搅龙一致）
  return 2;
}

/** 把分析结果转成 PART_MOTION_DEFS 注册片段（实验室页「复制注册代码」用） */
export function toMotionDefSnippet({ name, modelId, analysis, rate, states = ["harvesting"] }) {
  const idBase = (name || "node")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "motion-node";
  const lines = [
    "{",
    `  id: "${idBase}",`,
    `  label: "（待填）",`,
    `  modelId: "${modelId}",`,
    `  match: ["${name}"],`,
    `  kind: "spin",`,
    `  axis: "${analysis?.axis || "y"}",`,
    `  rate: ${rate ?? suggestRate(analysis)},`,
  ];
  if (analysis?.pivot === "center") lines.push(`  pivot: "center",`);
  lines.push(`  states: [${states.map((s) => JSON.stringify(s)).join(", ")}],`);
  lines.push("},");
  return lines.join("\n");
}

export { AXIS_KEYS, AXIS_VECTORS, COAXIAL_TOLERANCE, SHAFT_RATIO, DISC_ROUND_RATIO, DISC_FLAT_RATIO };
