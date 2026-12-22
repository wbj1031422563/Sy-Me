/**
 * 动作实验室的车型注册表。
 *
 * 目的：把实验室页从「收割机专用」解耦——任何车型/装配体只要在这里登记
 * 一个条目（分件清单 + 状态集 + 动作注册表引用），实验室页就能自动枚举、
 * 加载、分析、预览、验证它的部件动作。与生产 parts-motion 的耦合点只有
 * PART_MOTION_DEFS（动作参数仍以生产注册表为单一事实源）。
 *
 * 新车型接入步骤：
 *   1. 分件 GLB 放到 public/model/<新车型目录>/
 *   2. 建 <新车型>-parts.js 导出 parts 清单（同 HARVESTER_PARTS 结构）
 *   3. 在 MOTION_LAB_MODELS 登记一个条目
 */

import { HARVESTER_PARTS } from "../../scenes/presets/harvester-parts.js";
import { PART_MOTION_DEFS } from "../../viewer/parts-motion.js";

/**
 * @typedef {object} MotionLabModelEntry
 * @property {string} id 车型 id（与生产注册表 modelId 前缀一致）
 * @property {string} label 展示名
 * @property {string} base 分件 GLB 目录（public 下绝对路径）
 * @property {Array<{id: string, file: string, label: string}>} parts 分件清单
 * @property {string[]} states 该车型支持的状态集（状态按钮组）
 * @property {boolean} [ready] 动作注册是否已覆盖（未覆盖车型仅分析可用）
 */

/** @type {MotionLabModelEntry[]} */
export const MOTION_LAB_MODELS = Object.freeze([
  {
    id: "harvester",
    label: "谷物收割机",
    base: "/model/harvester-parts",
    parts: HARVESTER_PARTS.map((p) => ({ id: p.id, file: p.file, label: p.label })),
    states: ["待机", "行驶", "收割", "卸粮", "维修"],
    ready: true,
  },
]);

/** 按 id 取车型条目 */
export function getMotionLabModel(id) {
  return MOTION_LAB_MODELS.find((m) => m.id === id) || null;
}

/**
 * 取某车型可分析的动作注册项。生产注册表的 modelId 是分件 id
 * （part-xxx），车型维度按「分件 id 属于该车型 parts 清单」过滤。
 */
export function getMotionDefsForModel(entry) {
  const partIds = new Set(entry.parts.map((p) => p.id));
  return PART_MOTION_DEFS.filter((d) => partIds.has(d.modelId));
}

/** 分件文件 URL（与生产 encodeHarvesterPartUrl 同款编码：保留字面 "+"） */
export function motionLabPartUrl(entry, file) {
  return `${entry.base}/${file}`
    .split("/")
    .map((segment) => (segment ? encodeURIComponent(segment).replace(/%2B/g, "+") : segment))
    .join("/");
}
