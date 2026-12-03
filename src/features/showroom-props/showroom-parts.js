/**
 * 展厅部件选择的轻量解析层。
 *
 * 展示页现在主要从热点进入部件信息，后续模型 / 节点 / 网格拾取也统一
 * 走这里，避免把部件映射逻辑散落在 SceneViewer 和各个页面里。
 */
export const SHOWROOM_PART_SELECTION_SOURCES = Object.freeze({
  hotspot: "hotspot",
  model: "model",
  node: "node",
  mesh: "mesh",
  api: "api",
});

function asIds(value) {
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  return value ? [String(value)] : [];
}

export function createShowroomPartIndex(parts = []) {
  const byId = new Map();
  const byModelId = new Map();
  const byHotspotId = new Map();
  const byNodeId = new Map();

  (Array.isArray(parts) ? parts : []).forEach((part) => {
    if (!part?.id) return;
    const id = String(part.id);
    byId.set(id, part);
    asIds(part.modelIds).forEach((modelId) => byModelId.set(modelId, id));
    asIds(part.hotspotIds).forEach((hotspotId) => byHotspotId.set(hotspotId, id));
    asIds(part.nodeIds).forEach((nodeId) => byNodeId.set(nodeId, id));
  });

  return { byId, byModelId, byHotspotId, byNodeId };
}

function getIndex(partsOrIndex) {
  if (partsOrIndex?.byId instanceof Map) return partsOrIndex;
  return createShowroomPartIndex(partsOrIndex);
}

export function resolveShowroomPart(selection, partsOrIndex = []) {
  const index = getIndex(partsOrIndex);
  if (!selection) return null;

  const value = typeof selection === "string" ? { partId: selection } : selection;
  const directId = value.partId || value.part?.id || value.id;
  if (directId && index.byId.has(String(directId))) return index.byId.get(String(directId));

  const modelId = value.modelId || value.model?.id;
  const modelPartId = modelId && index.byModelId.get(String(modelId));
  if (modelPartId) return index.byId.get(modelPartId) || null;

  const hotspotId = value.hotspotId || value.hotspot?.id || value.id;
  const hotspotPartId = hotspotId && index.byHotspotId.get(String(hotspotId));
  if (hotspotPartId) return index.byId.get(hotspotPartId) || null;

  const nodeId = value.nodeId || value.node?.id;
  const nodePartId = nodeId && index.byNodeId.get(String(nodeId));
  return nodePartId ? index.byId.get(nodePartId) || null : null;
}

export function resolveShowroomPartSelection(selection, partsOrIndex = []) {
  const index = getIndex(partsOrIndex);
  const part = resolveShowroomPart(selection, index);
  if (!part) return null;
  const value = typeof selection === "string" ? {} : (selection || {});
  const implicitHotspotId = value.id && index.byHotspotId.has(String(value.id)) ? value.id : null;
  const hotspotId = value.hotspotId || value.hotspot?.id || implicitHotspotId || null;
  const source = value.source
    || (value.nodeId ? SHOWROOM_PART_SELECTION_SOURCES.node
      : value.modelId ? SHOWROOM_PART_SELECTION_SOURCES.model
        : value.shotId || hotspotId ? SHOWROOM_PART_SELECTION_SOURCES.hotspot
          : SHOWROOM_PART_SELECTION_SOURCES.api);
  return {
    partId: part.id,
    modelId: value.modelId || null,
    nodeId: value.nodeId || null,
    hotspotId,
    source,
    part,
  };
}
