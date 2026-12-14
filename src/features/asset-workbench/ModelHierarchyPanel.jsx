import { useEffect, useMemo, useState } from "react";

const NODE_ROW_HEIGHT = 30;
const NODE_OVERSCAN = 8;

export default function ModelHierarchyPanel({
  model,
  nodes = [],
  selectedNodeIds = [],
  onSelectNode,
  onToggleVisibility,
  onIsolate,
  onReset,
}) {
  const visibility = model?.nodeVisibility || {};
  const hiddenCount = nodes.filter((node) => visibility[node.id] === false).length;
  const [query, setQuery] = useState("");
  const [expandedNodeIds, setExpandedNodeIds] = useState(() => new Set(["root"]));
  const [nodeScrollTop, setNodeScrollTop] = useState(0);
  const nodeSignature = useMemo(() => nodes.map((node) => `${node.id}:${node.childCount}`).join("|"), [nodes]);

  useEffect(() => {
    setQuery("");
    setExpandedNodeIds(new Set(["root"]));
    setNodeScrollTop(0);
  }, [model?.id, nodeSignature]);

  const nodeById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes]
  );
  const filteredNodes = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return nodes;
    const includedIds = new Set();
    nodes.forEach((node) => {
      const matches = `${node.name || ""} ${node.id || ""}`.toLocaleLowerCase().includes(normalizedQuery);
      if (!matches) return;
      let current = node;
      while (current) {
        includedIds.add(current.id);
        current = current.parentId ? nodeById.get(current.parentId) : null;
      }
    });
    return nodes.filter((node) => includedIds.has(node.id));
  }, [nodeById, nodes, query]);
  const visibleNodes = useMemo(() => {
    if (query.trim()) return filteredNodes;
    return filteredNodes.filter((node) => {
      let parentId = node.parentId;
      while (parentId) {
        if (!expandedNodeIds.has(parentId)) return false;
        parentId = nodeById.get(parentId)?.parentId || null;
      }
      return true;
    });
  }, [expandedNodeIds, filteredNodes, nodeById, query]);
  const nodeWindow = useMemo(() => {
    if (visibleNodes.length <= 80) {
      return { start: 0, end: visibleNodes.length, items: visibleNodes };
    }
    const start = Math.max(0, Math.floor(nodeScrollTop / NODE_ROW_HEIGHT) - NODE_OVERSCAN);
    const end = Math.min(
      visibleNodes.length,
      Math.ceil((nodeScrollTop + 300) / NODE_ROW_HEIGHT) + NODE_OVERSCAN
    );
    return { start, end, items: visibleNodes.slice(start, end) };
  }, [nodeScrollTop, visibleNodes]);

  const toggleExpanded = (nodeId) => {
    setExpandedNodeIds((previous) => {
      const next = new Set(previous);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const expandAll = () => setExpandedNodeIds(new Set(nodes.filter((node) => node.childCount > 0).map((node) => node.id)));
  const collapseChildren = () => setExpandedNodeIds(new Set(["root"]));

  if (!model) return null;

  return (
    <section className="asset-model-hierarchy" aria-label="模型节点树">
      <div className="asset-capability-heading">
        <div>
          <h3>模型节点树</h3>
          <p>查看 GLB 内部父子结构，可单独隐藏或隔离展示节点。</p>
        </div>
        <span className="asset-capability-state is-ready">{nodes.length} 个</span>
      </div>
      <p className="asset-workbench-hint">当前模型：{model.label || model.id}</p>
      {nodes.length > 0 ? (
        <>
          <div className="asset-node-tree-toolbar" role="search">
            <input
              type="search"
              value={query}
              placeholder="搜索节点名称"
              aria-label="搜索节点名称"
              onChange={(event) => setQuery(event.target.value)}
            />
            <button type="button" onClick={collapseChildren} title="只显示根节点和一级子节点">收起</button>
            <button type="button" onClick={expandAll} title="展开全部父节点">展开</button>
          </div>
          <div
            className="asset-node-tree"
            onScroll={(event) => setNodeScrollTop(event.currentTarget.scrollTop)}
          >
            <div
              className="asset-node-tree-window"
              style={{ height: `${Math.max(NODE_ROW_HEIGHT, visibleNodes.length * NODE_ROW_HEIGHT)}px` }}
            >
          {nodeWindow.items.map((node, index) => {
            const hidden = visibility[node.id] === false;
            const selected = selectedNodeIds.includes(node.id);
            const expanded = expandedNodeIds.has(node.id);
            return (
              <div
                key={node.id}
                className={`asset-node-tree-row ${selected ? "is-selected" : ""} ${hidden ? "is-hidden" : ""}`}
                style={{
                  top: `${(nodeWindow.start + index) * NODE_ROW_HEIGHT}px`,
                  paddingLeft: `${8 + node.depth * 14}px`,
                }}
              >
                <button
                  type="button"
                  className="asset-node-tree-expander"
                  disabled={node.childCount === 0}
                  aria-label={node.childCount > 0 ? `${expanded ? "收起" : "展开"}${node.name}` : `${node.name}无子节点`}
                  onClick={() => toggleExpanded(node.id)}
                >
                  {node.childCount > 0 ? expanded ? "⌄" : "›" : "·"}
                </button>
                <button
                  type="button"
                  className="asset-node-tree-select"
                  onClick={(event) => onSelectNode(node.id, { multi: event.shiftKey })}
                  title={node.id}
                >
                  <strong>{node.name}</strong>
                  <small>{node.isMesh ? "网格" : node.type}</small>
                </button>
                <div className="asset-node-tree-actions">
                  <button
                    type="button"
                    aria-label={`${hidden ? "显示" : "隐藏"}${node.name}`}
                    title={hidden ? "显示节点" : "隐藏节点"}
                    onClick={() => onToggleVisibility(node.id, !hidden)}
                  >
                    {hidden ? "显示" : "隐藏"}
                  </button>
                  <button
                    type="button"
                    aria-label={`隔离${node.name}`}
                    title="只显示该节点及其父子链"
                    onClick={() => onIsolate(node.id)}
                  >
                    隔离
                  </button>
                </div>
              </div>
            );
          })}
            </div>
          </div>
        </>
      ) : (
        <p className="asset-workbench-hint">模型加载完成后，这里会显示 GLB 的节点父子结构。</p>
      )}
      {hiddenCount > 0 && (
        <p className="asset-node-tree-visibility-status">
          已隐藏 {hiddenCount} 个节点，可点击对应行的“显示”按钮逐个恢复。
        </p>
      )}
      <div className="asset-node-tree-footer">
        <span>{selectedNodeIds.length > 0
          ? `已选择 ${selectedNodeIds.length} 个节点`
          : query.trim() ? `筛选显示 ${visibleNodes.length}/${nodes.length} 个节点` : `显示 ${visibleNodes.length}/${nodes.length} 个节点`}</span>
        <button type="button" className="asset-secondary-button" disabled={Object.keys(visibility).length === 0} onClick={onReset}>
          恢复全部节点
        </button>
      </div>
    </section>
  );
}
