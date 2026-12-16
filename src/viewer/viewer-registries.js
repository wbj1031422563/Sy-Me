/*
 * SceneViewer 模块级注册表：拆分自 SceneViewer.jsx，供模型挂载与
 * 场景内容层共享。生命周期与页面一致（模块单例）。
 */

// useGLTF 使用全局缓存。工作台频繁替换本地 blob URL 时，如果不在最后一个
// 使用者卸载后清理缓存，旧模型的解析结果和贴图引用会长期留在内存中。
export const GLTF_CACHE_REFERENCES = new Map();

// 分件 K 帧注册表：modelId → { root, animations }（ViewerModel 挂载时登记，
// part-clip-motions 据此把 GLB 内嵌动画接到部件动作注册表）
export const MODEL_CLIP_REGISTRY = new Map();
