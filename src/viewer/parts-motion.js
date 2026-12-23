import * as THREE from "three";
import { collectClipDrivenNodes } from "./part-clip-motions";

/**
 * 分件内部节点动作注册表。
 *
 * 节点名来自 GS8239 分件 GLB 的建模命名（CAD 导出保留），匹配用 includes：
 * - match: 节点名包含即命中（GLB 内部子节点）
 * - kind: spin = 持续旋转（作业联动），hinge = 开合（0..1 档位插值），
 *         lift = 分件整体升降（驱动节点 Y 平移；割台/过桥共用行程同步联动）
 * - axis: 本地旋转轴；建模者以“旋转z”等命名标注铰接轴，直接驱动本地轴
 * - range: hinge 的开合角度（弧度）/ lift 的总行程（米）；sign 由实测效果调整
 * - states: spin 生效的机器状态
 * - clip:（可选）K 帧动画片段名（或别名数组）。模型 GLB 内嵌同名 clip 时
 *   优先播放 K 帧（见 part-clip-motions.js），本条程序化定义自动让位、作为兜底
 *
 * 铰接节点在导出时自带基础 rotation，因此开合用四元数叠加（quaternion 乘法），
 * 不直接覆盖 node.rotation，避免破坏 CAD 姿态。
 */
export const PART_MOTION_DEFS = [
  // —— 持续旋转（作业联动）——
  {
    // K 帧驱动（guwu2.0.glb，43 条零件级 clip 同步播放整个拨禾轮总成运转：
    // 中轴管/弹齿/齿管/幅盘/箍/针/骨骼）。clipAll = 匹配全部同名轨道。
    // K 帧缺失时弹齿等零件由 reel-core 兜底（随轴管联动），本项不再做
    // 程序化旋转——「0拨禾轮位移」是拨禾轮升降滑座（定位节点）而非旋转
    // 关节，程序化转它会让整个拨禾轮组公转（拆件感的来源之一）。
    id: "reel",
    label: "拨禾轮",
    modelId: "part-001-header",
    match: ["0拨禾轮位移"],
    kind: "spin",
    states: ["harvesting"],
    clip: ["中轴管旋转z动作", "弹齿", "齿管", "幅盘", "箍", "针", "弹齿管", "骨架", "中轴管螺栓", "幅盘配件", "幅盘银色螺栓"],
    clipAll: true,
  },
  {
    id: "reel-core",
    label: "拨禾轮轴管",
    modelId: "part-001-header",
    match: ["中轴管旋转z"],
    kind: "spin",
    // 节点名"旋转z"是建模者标注习惯，实测旋转轴为本地 Y
    // （K 帧 clip「中轴管旋转z动作」rotation 通道仅 y 分量变化，全程 2rad），
    // 绕 z 会把拨禾轮立起来甩出割台（旋转中心错误的外观）
    axis: "y",
    rate: 2.4,
    states: ["harvesting"],
    // 轴管已含在 reel 的 K 帧轨道（中轴管旋转z动作）里：K 帧绑定建立后，
    // 该节点会进入 clip 接管清单，程序化层自动让位（见 tickPartMotions 开头）
  },
  {
    id: "feeder-auger",
    label: "喂入搅龙",
    modelId: "part-001-header",
    match: ["喂入搅龙焊合旋转z"],
    kind: "spin",
    // 节点名带"旋转z"是建模者对铰接轴的标注习惯，但该节点几何长轴实测为
    // 本地 Y（子树 bbox：Y 935 vs X/Z 66）——绕 z 会整根在 XY 平面翻滚
    axis: "y",
    rate: 3.2,
    states: ["harvesting"],
  },
  {
    id: "bridge-drive",
    label: "过桥传动辊",
    modelId: "part-002-bridge",
    // 只转传动辊：父节点「0过桥传动+旋转轴z」下挂整个过桥总成
    // （护罩/机体/液压等静止件），整组旋转会把静止件一起甩动
    match: ["chaundonggun"],
    kind: "spin",
    // 传动辊几何长轴为本地 Y（bbox 154 vs 28），节点名"旋转轴z"标注与实际不符
    axis: "y",
    rate: 3.2,
    states: ["harvesting"],
  },
  {
    // 喂入辊（喂入搅龙下游，同属喂入链，转速与搅龙同量级）
    // bbox 实测长轴 Y（174 vs 42/49），节点名 weirugunluoshuan 实为辊体总成
    id: "feeder-roller",
    label: "喂入辊",
    modelId: "part-004-feeder",
    match: ["weirugunluoshuan"],
    kind: "spin",
    axis: "y",
    rate: 3.2,
    states: ["harvesting"],
  },
  {
    id: "grain-elevator-auger",
    label: "籽粒升运器搅龙",
    modelId: "part-008-grain-elevator",
    match: ["luoshaun"],
    kind: "spin",
    axis: "y",
    rate: 3.8,
    states: ["harvesting", "unloading"],
  },
  {
    id: "chaff-elevator-auger",
    modelId: "part-007-tailings",
    match: ["zayuluoshuan"],
    kind: "spin",
    axis: "y",
    rate: 3.8,
    states: ["harvesting"],
  },
  {
    // 009 切碎器转子：qiedao bbox [58,196,54] 长轴 y（3.4 倍于次长边）。
    // CAD 档节点 t≈0 但原点偏离轴线（实验室页实测径向偏移为特征半径
    // 18.6 倍）→ pivot:"center" 绕子树几何中心；护罩/壳体/抛撒管
    // （huzhao/qiesuiqiketi/paosaqizhuangpei）不随动
    id: "chopper-rotor",
    label: "切碎器转子",
    modelId: "part-009-chopper",
    match: ["qiedao"],
    kind: "spin",
    axis: "y",
    rate: 8,
    pivot: "center",
    states: ["harvesting"],
  },
  // 卸粮筒三条搅龙按实测长轴分拆（原合并配 y 导致横搅龙在错误平面旋转）：
  // shuipingjiaolong 横搅龙 bbox [615,39,67] → X 轴
  // xuanzhaunjiaolong 回转搅龙 bbox [189,39,47] → X 轴
  // xielaigntong_shuzhijiaolong 竖搅龙 bbox [48,40,86] → Z 轴
  {
    id: "unloader-horizontal-auger",
    label: "卸粮横向搅龙",
    modelId: "part-015-unload",
    match: ["shuipingjiaolong"],
    kind: "spin",
    axis: "x",
    rate: 4,
    states: ["unloading"],
  },
  {
    id: "unloader-rotary-auger",
    label: "卸粮回转搅龙",
    modelId: "part-015-unload",
    match: ["xuanzhaunjiaolong"],
    kind: "spin",
    axis: "x",
    rate: 4,
    states: ["unloading"],
  },
  {
    id: "unloader-vertical",
    label: "卸粮竖直搅龙",
    modelId: "part-015-unload",
    match: ["xielaigntong_shuzhijiaolong"],
    kind: "spin",
    axis: "z",
    rate: 4,
    states: ["unloading"],
  },
  {
    // 粮箱底部两条横向输送搅龙（卸粮时把籽粒推向卸粮口）
    id: "grain-tank-auger",
    label: "粮箱横向搅龙",
    modelId: "part-022-grain-tank",
    match: ["jiaolong1", "jiaolong2"],
    kind: "spin",
    axis: "y",
    rate: 3.2,
    states: ["unloading"],
  },

  // —— 底盘行走轮（世界坐标实测：车头 -X / 车长沿 X / 轮轴沿世界 Z。
  // 根节点 R=[0.707,0,0,0.707]（X+90°）把本地 Y 映到世界 Z，故轮轴=本地 Y）——
  {
    // 驱动轮：qudonglunlungu（轮毂）+ qudonglun（外胎，直径≈2.02m 大件）
    // 是平级节点、原点重合且都在轮轴中点（世界 bbox 中心 [0.552,-0.537,0]
    // vs 原点 [0,0,0] 差在轮径平面内偏置——轮径平面过原点），绕本地 Y
    // （=轮轴）原位自转即可，类型 1。token "qudonglun" 会连带命中同轴的
    // 螺栓/轴件（qudonglunluoshuan），它们绕自身轴转视觉无感、物理无碍。
    id: "drive-wheels",
    label: "驱动轮",
    modelId: "part-018-wheels",
    match: ["qudonglunlungu", "qudonglun"],
    kind: "spin",
    axis: "y",
    // 建模同事 K 帧规格（2026-12-22）：驱动轮毂 0-100 帧绕轮毂相对坐标 Z
    // 从 0° 转 716.2°。轮轴=本地 Y（CAD 相对 Z，根 X+90° 映射）。按 25fps
    // （100 帧=4s）折算 716.2/4=179.05°/s=3.125 rad/s。
    // speedRefMs = K 帧标定线速（rate×轮径 R=1.01m）：轮速接遥测后实际角速
    // = rate × (v/v_ref)（v=遥测车速换算 m/s），标定车速下与 K 帧一致，
    // 任意车速下 ω=v/R，轮缘线速与跑步机地面/辊台严格同源不打滑
    rate: 3.125,
    speedRefMs: 3.125 * 1.01,
    states: ["driving", "harvesting"],
  },
  {
    // 转向轮：zhaunxianglun01/02 左右各一颗（世界 X≈4.32 后桥，Z=±1.71），
    // zhaunxianglunlungu01/02 是同位置的轮毂盖（原点与轮心重合）一并随动。
    // 节点原点不在轮心（轮心世界 Y≈-0.76，原点 Y=0）→ 几何中心型，pivot:"center"
    // 取子树 bbox 中心（=轮心）绕本地 Y（轮轴）滚动。螺栓（zhaunxianglunluoshuan）
    // 是整根静态轴不随动——真实转向轮就绕这根定轴转。
    id: "steer-wheels",
    label: "转向轮",
    modelId: "part-018-wheels",
    match: ["zhaunxianglun01", "zhaunxianglun02", "zhaunxianglunlungu01", "zhaunxianglunlungu02"],
    kind: "spin",
    axis: "y",
    // 建模同事 K 帧规格（2026-12-22）：30/31 转向轮 0-100 帧从 0° 转
    // -954.93°（负=与驱动轮反向）。按 25fps 折算 -238.73°/s=-4.167 rad/s。
    // speedRefMs=|rate|×自轮径 R=0.81m：ω=v/R，轮缘线速严格=遥测车速。
    // （K 帧差速比 1.33 与物理轮径比 1.25 有 7% 出入，接遥测后以不打滑
    // 优先——K 帧规格在各自标定车速下仍成立）
    rate: -4.167,
    speedRefMs: 4.167 * 0.81,
    pivot: "center",
    states: ["driving", "harvesting"],
  },
  {
    // 轮胎螺栓：挂在变速箱分件（part-017）里的两颗，钉在驱动轮胎面上
    // （世界 x≈0.55 z=±1.72，原点恰在轮轴上），随轮转。drive-wheels 的
    // token 不会命中它们（跨分件），单列注册、参数同驱动轮。
    id: "tire-bolts",
    label: "轮胎螺栓",
    modelId: "part-017-gearbox",
    match: ["luntailuoshuan"],
    kind: "spin",
    axis: "y",
    rate: 3.125,
    speedRefMs: 3.125 * 1.01,
    states: ["driving", "harvesting"],
  },
  {
    // 020 中间传动轴：zhongjainchuandongzhou bbox [287,14,62] 长轴=本地 X
    // （根 X+90° 不变它），但节点原点不在轴线上（轴心本地 Y≈70/Z≈-127）
    // → 几何中心型，pivot:"center" 绕本地 X 转。轴箱体（zhongjainzhouxiangti）
    // 与拍平的皮带/壳体（GS-S3*、zuocechuandong.stp）不随动。
    id: "driveline-shaft",
    label: "中间传动轴",
    modelId: "part-020-driveline",
    match: ["zhongjainchuandongzhou"],
    kind: "spin",
    axis: "x",
    rate: 6,
    pivot: "center",
    states: ["harvesting"],
  },

  // —— 开合（档位插值）——
  {
    // 割台整体升降：割台挂在过桥前端，油缸顶起过桥带动割台，两者必须
    // 同步同一行程（否则连接处脱开）。0.4m 按 GS8239 常规收割/运输位差标定。
    // match 用 GLB 根「000gs」：整分件刚体上升（子树 123/125 节点，唯一在
    // 外的是无名过桥连接件，随根一起动最稳，绝不产生内部拆件）
    id: "header-lift",
    label: "割台升降",
    modelId: "part-001-header",
    match: ["000gs"],
    kind: "lift",
    range: 0.4,
    states: ["harvesting", "driving"],
    drivenBy: "headerHeight",
  },
  {
    // 过桥随动升降：与 header-lift 同 drivenBy 同 range，保证同步不脱开
    id: "bridge-lift",
    label: "过桥随动",
    modelId: "part-002-bridge",
    match: ["0过桥传动+旋转轴z"],
    kind: "lift",
    range: 0.4,
    states: ["harvesting", "driving"],
    drivenBy: "headerHeight",
  },
  {
    // 割刀往复：动刀杆（01动刀，长轴沿割幅）收割时高频往复。真实约 8Hz，
    // 展示取 2Hz 避免视觉频闪；行程 0.05m 沿割幅方向（本地 Y = 长轴）。
    id: "cutter-bar",
    label: "割刀",
    modelId: "part-001-header",
    match: ["01动刀"],
    kind: "reciprocate",
    axis: "y",
    range: 0.05,
    frequency: 2,
    states: ["harvesting"],
  },
  {
    id: "header-tilt",
    label: "割台俯仰",
    modelId: "part-001-header",
    match: ["00托架旋转z（~22）"],
    kind: "hinge",
    axis: "z",
    range: 0.06,
    states: ["harvesting", "driving"],
    // 收割贴地(+) / 行驶抬起(-)；用 telemetry.headerHeight（0..100）插值。
    // 升降（header-lift）承担主要幅度后，俯仰只保留小幅姿态调整
    drivenBy: "headerHeight",
  },
  {
    id: "unloader-swing",
    label: "卸粮筒回转",
    modelId: "part-015-unload",
    match: ["ketixuanzhuan", "0huxuanzhuanzhou"],
    kind: "hinge",
    axis: "z",
    range: 1.45,
    states: ["unloading"],
  },
  {
    id: "maintenance-ladder",
    label: "后维修梯",
    modelId: "part-021-covers",
    match: ["00后维修梯旋转轴z"],
    kind: "hinge",
    axis: "z",
    range: 1.1,
    states: ["maintenance"],
    manual: true,
  },
  {
    id: "top-cover",
    label: "上护罩盖",
    modelId: "part-021-covers",
    match: ["00旋转轴z"],
    kind: "hinge",
    axis: "z",
    range: 0.9,
    states: ["maintenance"],
    manual: true,
  },
  {
    id: "grain-lid",
    label: "粮箱盖",
    modelId: "part-022-grain-tank",
    match: ["liangxianggai2-ls", "liangxianggai3"],
    kind: "hinge",
    axis: "x",
    range: 1.2,
    states: ["unloading", "maintenance"],
    manual: true,
  },
  // 驾驶室门（cab-door）暂缓：门件在 GLB 里与驾驶室弧面玻璃/内饰拍平在一起，
  // 无独立门组与铰链节点，程序化推测开合效果不对，已下架待 K 帧模型重做。
  // 保留的匹配节点清单见 git 历史（part-003-cab, kaibijian_*）。
  {
    id: "fold-pedal",
    label: "上车折叠踏板",
    modelId: "part-016-ladder",
    match: ["tizataban_dong"],
    kind: "hinge",
    axis: "z",
    range: 1.35,
    states: ["driving"],
    manual: true,
    // 行驶时折叠（0=展开默认姿态），其余状态展开
    invert: true,
  },
];

/**
 * 在模型根里按注册表收集节点引用（带初始姿态快照）。
 *
 * 快照污染防护：程序化动作每帧直接写节点旋转。模型生命周期里本函数会被
 * 多次调用（纹理就绪、LOD 切换、材质模式变更等触发重算），若在节点已被
 * 转过角度后重新快照，污染的基准会让误差逐次累积——表现为割台越漂越歪、
 * 零件视觉上"拆开"。因此按节点做模块级缓存：首个快照终身有效；重入时若
 * 节点已被转歪，先用旧快照还原到初始姿态，再继续沿用。
 */
const BASE_POSE_CACHE = new WeakMap();

export function collectPartMotionNodes(root, modelId) {
  const found = [];
  if (!root) return found;
  for (const def of PART_MOTION_DEFS) {
    if (def.modelId && modelId && def.modelId !== modelId) continue;
    root.traverse((node) => {
      const name = node.name || "";
      if (!def.match.some((token) => name === token || name.includes(token))) return;
      let base = BASE_POSE_CACHE.get(node);
      if (!base) {
        base = { quaternion: node.quaternion.clone(), position: node.position.clone() };
        BASE_POSE_CACHE.set(node, base);
      } else if (
        !base.quaternion.equals(node.quaternion) || !base.position.equals(node.position)
      ) {
        // 姿态已被动作写过：先还原，避免旧快照丢失后误差固化
        node.quaternion.copy(base.quaternion);
        node.position.copy(base.position);
      }
      found.push({
        def,
        node,
        baseQuaternion: base.quaternion,
        basePosition: base.position,
      });
    });
  }
  // 静态场景优化会冻结节点矩阵（matrixAutoUpdate=false，matrixWorld 不再随
  // rotation 重算）——表现为本地四元数每帧在变、屏幕上纹丝不动。动作节点
  // 本来就每帧写旋转，必须保持矩阵自动更新；父链保持冻结不影响（updateMatrixWorld
  // 递归时会用 parent.matrixWorld 组合本节点 matrix）。
  for (const { node } of found) node.matrixAutoUpdate = true;
  return found;
}

/** 按模型 id 收集全部动作节点（跨分件一次性建缓存） */
export function collectAllPartMotionNodes(modelRefs, modelIds) {
  const byDefId = new Map();
  for (const id of modelIds) {
    const root = modelRefs?.get(id);
    if (!root) continue;
    for (const entry of collectPartMotionNodes(root, id)) {
      const list = byDefId.get(entry.def.id) || [];
      list.push(entry);
      byDefId.set(entry.def.id, list);
    }
  }
  return byDefId;
}

/** 单条注册项当前的目标档位（0..1）：1 = 动作到位 */
export function resolveMotionTarget(def, machineState, telemetry, manualToggles) {
  if (def.manual && def.states) {
    // 混合语义（fold-pedal 等）：states 命中的状态自动动作（行驶折叠踏板），
    // 其余状态跟随面板手动开关——manual 独占时 states 永远不生效，踏板不会自动折
    if (def.states.includes(machineState)) return 1;
    return manualToggles?.[def.id] ? 1 : 0;
  }
  if (def.manual) {
    return manualToggles?.[def.id] ? 1 : 0;
  }
  if (def.drivenBy === "headerHeight") {
    // headerHeight: 收割 35（贴地）→ 行驶 70（抬起），插值到俯仰角
    const height = telemetry?.headerHeight ?? 55;
    return THREE.MathUtils.clamp((height - 35) / 35, 0, 1);
  }
  return def.states?.includes(machineState) ? 1 : 0;
}

/** 推进全部动作节点（每帧调用） */
export function tickPartMotions(
  byDefId,
  {
    delta,
    machineState,
    telemetry,
    manualToggles,
    spinRate = 1,
  }
) {
  if (!byDefId) return;
  for (const [defId, entries] of byDefId) {
    const def = entries[0]?.def;
    if (!def) continue;
    // K 帧优先：注册项声明了 clip 且已绑定 AnimationAction 时，
    // 该动作交给 part-clip-motions 驱动，程序化层跳过
    if (def.clip && tickPartMotions.clipBindings?.has(defId)) continue;
    if (def.kind === "spin") {
      const active = def.states?.includes(machineState);
      if (!active) continue;
      // 仅 K 帧占位的注册项（无 axis/rate）：程序化层没有可执行动作，跳过
      if (!def.axis || !def.rate) continue;
      // 轮速接遥测：声明 speedRefMs 的注册项（K 帧标定线速），实际角速
      // 按 rate × (v/v_ref) 缩放——v=遥测车速 km/h 换算 m/s。标定车速
      // （v_ref≈3.16 m/s）下与 K 帧严格一致，任意车速下 ω=v/R 不打滑。
      // 未声明 speedRefMs 的 spin 项（搅龙/传动轴等）不受车速影响。
      const rotation = def.speedRefMs
        ? delta * def.rate * ((Number(telemetry?.speed) || 0) * 1000 / 3600) / def.speedRefMs
        : delta * def.rate * Math.max(spinRate, 0.2);
      if (def.pivot) {
        // pivot 模式（几何中心型轴心）：节点原点不在旋转轴线上（典型：CAD
        // 直接导出的轮子，轮心与节点原点分离）。绕「子树 bbox 中心穿过
        // def.axis 轴」持续旋转——spin 是角度累加，按节点维护累计角，再以
        // P·R·P⁻¹ 作用在初始姿态上（与 hinge 的 pivot 框架同源）。
        for (const { node, baseQuaternion, basePosition } of entries) {
          if (isClipDriven(node, tickPartMotions.clipBindings)) continue;
          const key = `spin:${defId}:${node.uuid}`;
          const total = (tickPartMotions._spinTotal?.[key] ?? 0) + rotation;
          tickPartMotions._spinTotal = { ...tickPartMotions._spinTotal, [key]: total };
          applySpinWithPivot(def, node, baseQuaternion, basePosition, total, pivotCache);
        }
        continue;
      }
      for (const { node } of entries) {
        if (isClipDriven(node, tickPartMotions.clipBindings)) continue;
        node.rotation[def.axis] += rotation;
      }
      continue;
    }
    if (def.kind === "lift") {
      // 分件整体升降：headerHeight 35（收割贴地）→ 70（行驶抬起）插值，
      // 阻尼过渡避免状态切换瞬跳。match 收割机分件根节点。
      // 行程方向是世界 +Y：GLB 根节点可能带 X 90° 旋转（如过桥 root），
      // 本地 Y 指向世界 Z——须把世界 Y 变换到节点本地空间再写 position，
      // 否则位移被推到水平方向（0.01 缩放下 ≈ 4mm，等于没动）。
      const target = resolveMotionTarget(def, machineState, telemetry, manualToggles);
      const stateKey = `lift:${defId}`;
      const previous = tickPartMotions._hinge?.[stateKey] ?? 0;
      const eased = THREE.MathUtils.damp(previous, target, 3, delta);
      tickPartMotions._hinge = { ...tickPartMotions._hinge, [stateKey]: eased };
      const offsetY = def.range * eased;
      for (const { node, basePosition } of entries) {
        if (!isClipDriven(node, tickPartMotions.clipBindings)) {
          const local = worldUpInLocalSpace(node);
          node.position.set(
            basePosition.x + local.x * offsetY,
            basePosition.y + local.y * offsetY,
            basePosition.z + local.z * offsetY
          );
        }
      }
      continue;
    }
    if (def.kind === "reciprocate") {
      // 往复运动（割刀等）：正弦摆动，收割时持续。相位走全局时钟，
      // 状态退出再进入时从连续相位继续，不跳变
      if (!def.states?.includes(machineState)) continue;
      const phase = (tickPartMotions._clock += delta);
      const offset = Math.sin(phase * def.frequency * Math.PI * 2) * def.range;
      for (const { node, basePosition } of entries) {
        node.position[def.axis] = basePosition[def.axis] + offset;
      }
      continue;
    }
    // hinge：目标档位 → 阻尼插值 → 叠加在初始四元数上
    const target = resolveMotionTarget(def, machineState, telemetry, manualToggles);
    const stateKey = `hinge:${defId}`;
    const previous = tickPartMotions._hinge?.[stateKey] ?? 0;
    const eased = THREE.MathUtils.damp(previous, target, 3.5, delta);
    tickPartMotions._hinge = { ...tickPartMotions._hinge, [stateKey]: eased };
    const angle = def.range * (def.invert ? -eased : eased);
    if (def.pivot) {
      // pivot 模式：门件是平级 mesh、无铰链节点。绕“门件后缘的竖直线”整体旋转。
      // 所有数学在节点父本地空间完成：首次触发时把世界竖直轴和世界铰链点
      // 变换到父本地空间缓存（父链相对变换稳定，缓存可持续使用）。
      const pivotKey = `pivot:${defId}`;
      let frame = tickPartMotions._pivots?.[pivotKey];
      if (!frame && entries.length) {
        const box = new THREE.Box3();
        const tmp = new THREE.Box3();
        for (const { node } of entries) {
          tmp.setFromObject(node);
          box.union(tmp);
        }
        const sample = entries[0].node;
        const parentInv = new THREE.Matrix4().copy(sample.parent.matrixWorld).invert();
        // 世界竖直轴 → 父本地轴方向
        const localAxis = new THREE.Vector3(0, 1, 0)
          .transformDirection(sample.parent.matrixWorld).normalize();
        // 铰链点：门件联合包围盒后缘（min x）竖直线，取盒底一点 → 父本地
        const worldPivot = new THREE.Vector3(box.min.x, box.min.y, box.min.z);
        const localPivot = worldPivot.applyMatrix4(parentInv);
        frame = { axis: localAxis, pivot: localPivot };
        tickPartMotions._pivots = { ...tickPartMotions._pivots, [pivotKey]: frame };
      }
      if (frame) {
        const rotation = new THREE.Quaternion().setFromAxisAngle(frame.axis, angle);
        const pivotM = new THREE.Matrix4().makeTranslation(
          frame.pivot.x, frame.pivot.y, frame.pivot.z
        );
        const pivotInv = pivotM.clone().invert();
        const rotM = new THREE.Matrix4().makeRotationFromQuaternion(rotation);
        // M' = P · R · P⁻¹ · M（绕任意轴线的刚体旋转）
        const transform = pivotM.multiply(rotM).multiply(pivotInv);
        const tmpScale = new THREE.Vector3();
        for (const { node, baseQuaternion, basePosition } of entries) {
          const baseLocal = new THREE.Matrix4().compose(
            basePosition, baseQuaternion, node.scale
          );
          const newLocal = new THREE.Matrix4().multiplyMatrices(transform, baseLocal);
          newLocal.decompose(node.position, node.quaternion, tmpScale);
        }
      }
      continue;
    }
    for (const { node, baseQuaternion } of entries) {
      if (isClipDriven(node, tickPartMotions.clipBindings)) continue;
      node.quaternion.copy(baseQuaternion)
        .multiply(new THREE.Quaternion().setFromAxisAngle(AXIS[def.axis], angle));
    }
  }
}

// 模块级 hinge/lift 档位 + pivot 缓存 + 往复时钟 + spin 累计角（跨帧）；模型切换时由调用方 resetPartMotionState 清空
tickPartMotions._hinge = {};
tickPartMotions._pivots = {};
tickPartMotions._clock = 0;
tickPartMotions._spinTotal = {};
// pivot:"center" 的几何中心缓存（WeakMap<node, {pivot:Vector3}>，模型重载后自然失效）
const pivotCache = new WeakMap();
// K 帧绑定表（defId → {mixer, action,...}），由 part-clip-motions 注入
tickPartMotions.clipBindings = null;

const AXIS = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

/**
 * 世界 +Y 在节点本地空间的方向（含父链旋转，不含节点自身平移）。
 * 节点无旋转时返回 (0,1,0)；过桥 GLB 根带 X 90° 时返回世界 Y 的本地等效分量。
 * 用 quaternion 逆变换而非 matrixWorld 逆，避免除以缩放（过桥根带 0.01 缩放）。
 */
function worldUpInLocalSpace(node) {
  const worldQuat = new THREE.Quaternion();
  node.getWorldQuaternion(worldQuat);
  return new THREE.Vector3(0, 1, 0).applyQuaternion(worldQuat.invert());
}

/**
 * 该节点是否已被 K 帧接管（自身或任一祖先在 clip 驱动清单里）。
 * K 帧 clip 写祖先节点时子件姿态由父联动决定，程序化动作叠加只会破坏
 * K 帧姿态（典型：中轴管 vs 其子件幅盘/弹齿管）。
 */
function isClipDriven(node, bindings) {
  if (!bindings || bindings.size === 0) return false;
  const driven = clipDrivenCache(bindings);
  for (let n = node; n; n = n.parent) {
    if (driven.has(n)) return true;
  }
  return false;
}

let _drivenCache = null;
function clipDrivenCache(bindings) {
  if (!_drivenCache || _drivenCache.bindings !== bindings) {
    _drivenCache = {
      bindings,
      nodes: collectClipDrivenNodes(bindings),
    };
  }
  return _drivenCache.nodes;
}

export function resetPartMotionState() {
  tickPartMotions._hinge = {};
  tickPartMotions._pivots = {};
  tickPartMotions._clock = 0;
  tickPartMotions._spinTotal = {};
}

/**
 * spin + pivot：绕「过 pivot 点、沿 def.axis 本地方向」的轴线旋转 total 弧度。
 * 所有数学在节点父本地空间完成：newLocal = T(pivot)·R(axis,θ)·T(-pivot)·baseLocal。
 * pivot = "center" 时取子树世界 bbox 中心变换到父本地空间（缓存，WeakMap 随
 * 节点释放）。轮子类件的 bbox 中心即轮心，穿过轮心的轮轴 = 旋转轴。
 */
function applySpinWithPivot(def, node, baseQuaternion, basePosition, total, cache) {
  let pivot = cache.get(node);
  if (!pivot) {
    const box = new THREE.Box3().setFromObject(node);
    const worldCenter = box.getCenter(new THREE.Vector3());
    const parentInv = new THREE.Matrix4().copy(node.parent.matrixWorld).invert();
    pivot = { point: worldCenter.applyMatrix4(parentInv) };
    cache.set(node, pivot);
  }
  const axis = AXIS[def.axis];
  const rotation = new THREE.Quaternion().setFromAxisAngle(axis, total);
  const pivotM = new THREE.Matrix4().makeTranslation(pivot.point.x, pivot.point.y, pivot.point.z);
  const pivotInv = pivotM.clone().invert();
  const rotM = new THREE.Matrix4().makeRotationFromQuaternion(rotation);
  const transform = pivotM.multiply(rotM).multiply(pivotInv);
  const baseLocal = new THREE.Matrix4().compose(basePosition, baseQuaternion, node.scale);
  const newLocal = new THREE.Matrix4().multiplyMatrices(transform, baseLocal);
  const tmpScale = new THREE.Vector3();
  newLocal.decompose(node.position, node.quaternion, tmpScale);
}

/** 注入 K 帧绑定表（HarvesterAnimationDriver 建立后传入，供程序化层避让） */
export function setClipMotionBindings(bindings) {
  tickPartMotions.clipBindings = bindings || null;
  _drivenCache = null;
}
