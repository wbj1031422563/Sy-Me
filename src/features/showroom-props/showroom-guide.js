export function buildShowroomGuide(scene, loadStatus) {
  const models = new Map((scene?.models || []).map((model) => [model.id, model]));
  const loaded = new Set(loadStatus?.loadedIds);
  const failed = new Set(loadStatus?.failed?.map(({ id }) => id));
  const hasVisibleModel = [...loaded].some((id) => models.has(id) && models.get(id).visible !== false);
  const hotspotByShot = new Map(
    (scene?.hotspots || []).filter((spot) => spot.shotId).map((spot) => [spot.shotId, spot])
  );
  const views = [];
  const details = [];
  const playableIds = [];

  for (const shot of scene?.shots || []) {
    const spot = hotspotByShot.get(shot.id);
    const part = spot?.modelId ? models.get(spot.modelId) : null;
    // 精简整机等装配方案可能不包含该部件。
    if (spot?.modelId && !part) continue;
    let status = hasVisibleModel ? "ready" : "loading";
    if (part) {
      if (part.visible === false) status = "hidden";
      else if (failed.has(part.id)) status = "failed";
      else status = loaded.has(part.id) ? "ready" : "loading";
    } else if (!hasVisibleModel && loadStatus?.pending === 0) {
      status = "unavailable";
    }

    const entry = { id: shot.id, label: shot.label, spot, status };
    (spot ? details : views).push(entry);
    if (status === "ready") playableIds.push(shot.id);
  }

  return { views, details, playableIds };
}
