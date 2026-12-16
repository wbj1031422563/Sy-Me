/*
 * 资产工作台「快捷操作」区：部件动作批量播放、场景导入导出、撤销重做、
 * 本地视觉方案与动作方案。纯展示组件，状态与回调全部由 AssetWorkbench 传入。
 */
import { MOTION_PRESETS } from "./asset-workbench-scene-factory.js";

function WorkbenchQuickActions({
  busy,
  hasMotionControls,
  hasBoundMotion,
  motionPreview,
  activeMotionModel,
  boundTrackIds,
  report,
  activeModel,
  canUndo,
  canRedo,
  localSceneSavedAt,
  sceneInputRef,
  onSceneFile,
  onPlayAllMotion,
  onPauseAllMotion,
  onResetAllMotion,
  onToggleDiagnostics,
  onExportScene,
  onExportShowcase,
  onResetWorkspace,
  onLoadWarehouseTemplate,
  onCaptureScene,
  onUndo,
  onRedo,
  onSaveLocalScene,
  onRestoreLocalScene,
  onClearLocalScene,
  onApplyMotionPreset,
}) {
  return (
    <section className="asset-action-center" aria-label="工作台快捷操作">
      <h3>快捷操作</h3>
      <p className="asset-workbench-hint">部件动作与整车行驶分开控制：这里播放的是轮组、割台等已绑定的部件动作。</p>
      <div className="asset-action-grid">
        <button
          type="button"
          className="asset-primary-button"
          disabled={!hasMotionControls}
          onClick={onPlayAllMotion}
        >
          ▶ 播放部件动作
        </button>
        <button
          type="button"
          className="asset-secondary-button"
          disabled={!hasMotionControls}
          onClick={onPauseAllMotion}
        >
          ❚❚ 暂停部件动作
        </button>
        <button
          type="button"
          className="asset-secondary-button"
          disabled={!hasMotionControls}
          onClick={onResetAllMotion}
        >
          ↺ 复位部件动作
        </button>
        <button
          type="button"
          className={`asset-secondary-button ${motionPreview.diagnostics ? "is-active" : ""}`}
          disabled={!activeMotionModel}
          onClick={onToggleDiagnostics}
        >
          {motionPreview.diagnostics ? "隐藏诊断轴" : "显示诊断轴"}
        </button>
      </div>
      <input
        ref={sceneInputRef}
        type="file"
        accept=".scene.json,application/json"
        hidden
        onChange={(event) => {
          onSceneFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <div className="asset-action-grid asset-config-actions">
        <button type="button" className="asset-secondary-button" disabled={busy} onClick={() => sceneInputRef.current?.click()}>
          导入场景配置
        </button>
        <button type="button" className="asset-secondary-button" disabled={busy} onClick={onExportScene}>
          导出场景配置
        </button>
        <button type="button" className="asset-secondary-button" disabled={busy} onClick={onExportShowcase}>
          导出为展厅场景
        </button>
        <button type="button" className="asset-secondary-button" disabled={busy} onClick={onResetWorkspace}>
          恢复完整默认
        </button>
        <button type="button" className="asset-secondary-button" disabled={busy} onClick={onLoadWarehouseTemplate}>
          载入仓库模板
        </button>
        <button type="button" className="asset-secondary-button" disabled={busy} onClick={onCaptureScene}>
          导出当前画面
        </button>
      </div>
      <div className="asset-action-grid asset-history-actions">
        <button type="button" className="asset-secondary-button" disabled={!canUndo} onClick={onUndo}>
          ↶ 撤销
        </button>
        <button type="button" className="asset-secondary-button" disabled={!canRedo} onClick={onRedo}>
          ↷ 重做
        </button>
      </div>
      <div className="asset-action-subgroup">
        <span className="asset-tuning-label">本地视觉方案</span>
        <div className="asset-action-grid">
          <button type="button" className="asset-secondary-button" onClick={onSaveLocalScene}>
            保存方案
          </button>
          <button type="button" className="asset-secondary-button" disabled={!localSceneSavedAt} onClick={onRestoreLocalScene}>
            恢复方案
          </button>
          <button type="button" className="asset-secondary-button" disabled={!localSceneSavedAt} onClick={onClearLocalScene}>
            清除方案
          </button>
        </div>
        <p className="asset-workbench-hint">
          {localSceneSavedAt
            ? `最近保存：${new Date(localSceneSavedAt).toLocaleString("zh-CN")}`
            : "尚未保存本地方案；模型文件本身仍需单独保留。"}
        </p>
      </div>
      <div className="asset-workbench-status" role="status">
        <span>模型<strong>{activeModel?.label || "未加载"}</strong></span>
        <span>动作<strong>{hasBoundMotion ? `${boundTrackIds.length} 个已绑定` : "未绑定"}</strong></span>
        <span>片段<strong>{report?.animations || 0}</strong></span>
      </div>
      <div className="asset-action-subgroup">
        <span className="asset-tuning-label">动作方案</span>
        <div className="asset-theme-list">
          {MOTION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={!hasMotionControls}
              onClick={() => onApplyMotionPreset(preset)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export { WorkbenchQuickActions };
