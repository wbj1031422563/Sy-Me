/*
 * 资产工作台的界面偏好（localStorage 持久化）：工具箱展开状态、紧凑模式、
 * 工具组显示、面板收起。全部只是偏好，存储失败不影响功能。
 */
import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_TOOLBOX_OPEN_STATE,
  DEFAULT_TOOLBOX_VISIBILITY,
  TOOLBOX_COMPACT_STORAGE_KEY,
  TOOLBOX_STATE_STORAGE_KEY,
  TOOLBOX_VISIBILITY_STORAGE_KEY,
  WORKBENCH_PANEL_STORAGE_KEY,
} from "./asset-workbench-scene-factory.js";

export function useWorkbenchPreferences() {
  const [toolboxOpenState, setToolboxOpenState] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(TOOLBOX_STATE_STORAGE_KEY) || "null");
      return { ...DEFAULT_TOOLBOX_OPEN_STATE, ...(saved || {}) };
    } catch {
      return DEFAULT_TOOLBOX_OPEN_STATE;
    }
  });
  const [compactToolbox, setCompactToolbox] = useState(() => {
    try {
      return localStorage.getItem(TOOLBOX_COMPACT_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [toolboxVisibility, setToolboxVisibility] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(TOOLBOX_VISIBILITY_STORAGE_KEY) || "null");
      return { ...DEFAULT_TOOLBOX_VISIBILITY, ...(saved || {}) };
    } catch {
      return DEFAULT_TOOLBOX_VISIBILITY;
    }
  });
  const [panelOpen, setPanelOpen] = useState(() => {
    try {
      return localStorage.getItem(WORKBENCH_PANEL_STORAGE_KEY) !== "false";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(TOOLBOX_STATE_STORAGE_KEY, JSON.stringify(toolboxOpenState));
    } catch {
      // 工具箱状态只是偏好，存储失败不应影响工作台使用。
    }
  }, [toolboxOpenState]);
  useEffect(() => {
    try {
      localStorage.setItem(TOOLBOX_COMPACT_STORAGE_KEY, String(compactToolbox));
    } catch {
      // 工具箱紧凑模式只是偏好，存储失败不应影响工作台使用。
    }
  }, [compactToolbox]);
  useEffect(() => {
    try {
      localStorage.setItem(TOOLBOX_VISIBILITY_STORAGE_KEY, JSON.stringify(toolboxVisibility));
    } catch {
      // 工具组显示偏好保存失败时，继续使用当前内存状态。
    }
  }, [toolboxVisibility]);
  useEffect(() => {
    try {
      localStorage.setItem(WORKBENCH_PANEL_STORAGE_KEY, String(panelOpen));
    } catch {
      // 面板显示偏好保存失败时，继续使用当前内存状态。
    }
  }, [panelOpen]);

  // 工具箱导航：聚焦到某个工具组（展开 + 滚动定位）
  const focusToolGroup = useCallback((groupId) => {
    const groupKey = groupId.replace("asset-tool-", "");
    setToolboxOpenState(() => ({ workflow: false, motion: false, visual: false, [groupKey]: true }));
    const group = document.getElementById(groupId);
    if (!group) return;
    group.open = true;
    group.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const handleToolboxToggle = useCallback((groupKey, event) => {
    const isOpen = event.currentTarget.open;
    setToolboxOpenState((previous) => ({ ...previous, [groupKey]: isOpen }));
  }, []);

  // 返回 "rejected"（最后一个工具组不许关）或 "ok"
  const updateToolboxVisibility = useCallback((groupKey, visible, currentVisibility) => {
    if (!visible && currentVisibility[groupKey]
      && Object.values(currentVisibility).filter(Boolean).length === 1) {
      return "rejected";
    }
    setToolboxVisibility((previous) => ({ ...previous, [groupKey]: visible }));
    return "ok";
  }, []);

  return {
    toolboxOpenState,
    setToolboxOpenState,
    compactToolbox,
    setCompactToolbox,
    toolboxVisibility,
    setToolboxVisibility,
    panelOpen,
    setPanelOpen,
    focusToolGroup,
    handleToolboxToggle,
    updateToolboxVisibility,
  };
}
