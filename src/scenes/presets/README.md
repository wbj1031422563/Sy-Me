# 收获机视觉预设

入口是 `harvester-preset.js` 中的 `createHarvesterScene` /
`createHarvesterAssemblyScene`。

项目已预留页面：`/viewer/harvester`。模型文件不存在时会显示接入提示，
不会破坏其他页面。

## 分件整机装配

`glb/` 下 23 个分件经 `public/model/harvester-parts` junction 暴露。
各 GLB 网格顶点已在同一 CAD 世界坐标中，根节点 `scale≈0.01`；
场景层使用单位 `position/rotation/scale`，且 **关闭 autoFrame**，
由嵌入变换拼成整机（不必再写外部矩阵表）。
运行时 `AssemblyGroundAligner` 优先按轮系底面 AABB 自适应贴地（`assemblyMeta.adaptiveGround`），
`1.57m` 仅作测量前兜底；侧栏可开关包围盒辅助线。

### 网页优化版（harvester-web）

原始分件总计约 1.3GB，直接加载吃力。优化管线：

```bash
npm run optimize:harvester          # 全量 L1（../glb → ../glb-web）
npm run optimize:harvester:l2       # 大件 L2 低模（≥15MB 的 11 件 → ../glb-web-l2）
npm run optimize:harvester -- --only guwugetai   # 只处理割台
npm run optimize:harvester -- --force --ratio 0.3 # 覆盖重写 + 自定义减面比例
```

管线做 dedup → weld → simplify(meshopt，按体量 0.85/0.65/0.45 三档) →
reorder → quantize → webp 纹理 → EXT_meshopt_compression，
**保留节点树与命名**（动作绑定依赖）。当前一轮结果：L1 1.34GB → 267MB（20%）；
L2（ratio 0.2 / error 0.005）大件合计 1.24GB → 149MB（12%）。

产物经 `public/model/harvester-web`（L1）与 `public/model/harvester-web-l2`（L2）
junction 暴露（均不入库，可随时重跑生成）。
页面启动时探测这两个目录：L1 可用则优先加载优化版，否则回退原始分件；
L2 可用时，展厅「性能档」里可以在「标准网格」和「轻量网格」之间切换。
有 L2 的大件按所选档位请求，小件沿用原地址。自动画质调整分辨率和渲染效果，收获机装配的网格精度保持用户所选值。
`SceneViewer` 按需请求实际使用的 GLB，并支持 meshopt 解码。

```js
import { createHarvesterAssemblyScene } from "@/scenes/presets/harvester-preset.js";

const scene = createHarvesterAssemblyScene({ mode: "full" }); // header | core | full
// 指定分件目录（默认 /model/harvester-parts）：
const webScene = createHarvesterAssemblyScene({ mode: "full", partsBase: "/model/harvester-web" });
```

展厅侧栏可切换「整机装配 / 精简整机 / 仅割台」。整机优化版约 267MB（原始约 1.3GB），
内存紧张时请用精简或仅割台。

### 多 GLB 渐进挂载

当场景包含多个独立根模型时，`SceneViewer` 默认每批启动两棵子树。
父子模型按原关系挂载，当前批的资产加载结束后再启动下一批。可用根模型的 `loadPriority` 指定优先级，数值越小越早启动。
收获机先加载护罩和轮系，再补齐驾驶室、粮箱等大件及内部结构。工作台和展厅均显示模型加载进度。

默认行为等价于：

```js
const scene = {
  renderer: {
    progressiveModelLoading: true,
    progressiveModelBatchSize: 2,
  },
};
```

模型数量较少、需要做一次性加载基准测试时，可以显式关闭：

```js
const scene = {
  renderer: {
    progressiveModelLoading: false,
  },
};
```

## 使用方式

```jsx
import SceneViewer from "@/viewer/SceneViewer.jsx";
import {
  createHarvesterScene,
  createHarvesterThemeScene,
} from "@/scenes/presets/harvester-preset.js";

const baseScene = createHarvesterScene({
  modelUrl: "/model/我的收获机.glb",
  modelLabel: "雷沃智能收获机",
  modelScale: 1,
  modelPosition: [0, 0, 0],
});
const scene = createHarvesterThemeScene(baseScene, "field");

export default function Page() {
  return <SceneViewer scene={scene} />;
}
```

## Blender / GLB 资产建议

- 车身漆面材质命名为 `VAR_paint`，这样颜色变体只影响车漆，不会覆盖轮胎、玻璃和金属件。
- 玻璃、轮胎、割台、驾驶室等材质使用独立材质，避免全部合并成一个材质。
- 模型原点建议放在整机底部中心，Y 轴朝上。
- 应用 Draco 压缩，贴图优先使用 1K/2K，法线贴图保持切线空间。
- 如果模型整体偏大或偏小，优先调整 `modelScale` 和镜头 shots，不要直接修改模型文件。

## 动画节点命名

如果希望直接接入预设的基础动画，可以在 GLB 中增加以下节点：

```text
ANIM_WHEEL_front_left
ANIM_WHEEL_front_right
ANIM_WHEEL_rear_left
ANIM_WHEEL_rear_right
ANIM_HEADER_main
ANIM_CONVEYOR_main
ANIM_UNLOAD
```

运行时点击“行驶”“收割”“卸粮”后，会分别驱动车轮、割台/输送机构和卸粮筒。
没有这些节点时，面板和运行时状态仍然可用，只是不执行对应的模型动画。

工作区割台也支持不改 GLB 的绑定方式：参考 `header-motion.js`，给模型配置
`motionTracks`，通过 `node` 精确匹配加载后的节点名。`axis` 和 `pivot` 使用
该节点的局部坐标；`direction` 用 `1` 或 `-1` 指定沿轴正向或反向。
旋转的 `rate` 单位为转/分，往复的 `rate` 单位为完整周期/秒，
`stroke` 是节点局部单位下的峰峰行程。展示时由 `SceneViewer` 的
`motionPreview`（模型 ID、播放状态、可选速度与转向、复位序号）驱动。

## 运行时命令

```js
runtime.dispatch({
  type: "machine/command",
  payload: { command: "harvest" },
});

runtime.dispatch({
  type: "machine/telemetry",
  payload: {
    values: { speed: 4.5, grainFill: 62 },
  },
});
```

## 视觉参数

预设默认包含：

- Venice Sunset HDR 环境光
- 暖色主光、冷色补光、暖色轮廓光
- 金属地面与网格
- Contact Shadows
- ACES Filmic 色调映射
- Bloom、Vignette、轻微 Noise
- 主视觉、正前、侧视、俯视四组镜头
- 默认使用「原始材质」，保留模型自带的颜色、贴图和材质；也可切换为收获金、田野绿、石墨灰或象牙白

可选主题：

```text
studio      高级展厅
field       白天田间
night       夜间灯光
technical   技术演示
```

模型原点、底部高度或尺寸不同的时候，通常只需要调这三个参数：

```js
createHarvesterScene({
  modelScale: 0.8,
  modelPosition: [0, 0.35, 0],
  modelRotation: [0, Math.PI, 0],
});
```

