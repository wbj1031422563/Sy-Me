// 输入是已经规范化的模型集合，父子关系无环。
export function planModelLoadGroups(models) {
  const byId = new Map(models.map((model) => [model.id, model]));
  const children = new Map();
  const roots = [];
  for (const model of models) {
    if (!byId.has(model.parentId)) {
      roots.push(model);
      continue;
    }
    const siblings = children.get(model.parentId) || [];
    siblings.push(model);
    children.set(model.parentId, siblings);
  }
  const priority = (model) => Number.isFinite(model.loadPriority) ? model.loadPriority : 100;
  roots.sort((a, b) => priority(a) - priority(b));

  return roots.map((root) => {
    const group = [];
    const pending = [root];
    while (pending.length) {
      const model = pending.pop();
      group.push(model);
      pending.push(...(children.get(model.id) || []));
    }
    return group;
  });
}

export function isModelGroupSettled(group, inspected, errors) {
  const failed = new Set();
  return group.every((model) => {
    if (errors[model.id] || failed.has(model.parentId)) {
      failed.add(model.id);
      return true;
    }
    return !model.url || inspected[model.id]?.loadedUrl === model.url;
  });
}
