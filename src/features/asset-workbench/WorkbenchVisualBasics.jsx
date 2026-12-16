/*
 * 资产工作台「视觉主题 + 环境背景」区。纯展示组件，状态与回调由
 * AssetWorkbench 传入。
 */
import { BACKGROUND_PRESETS, THEME_LABELS } from "./asset-workbench-scene-factory.js";

function WorkbenchVisualBasics({
  theme,
  themeOptions,
  backgroundPreset,
  backgroundInputRef,
  onThemeChange,
  onBackgroundPreset,
  onBackgroundFile,
}) {
  return (
    <>
      <section>
        <h3>视觉主题</h3>
        <div className="asset-theme-list">
          {themeOptions.map((item) => (
            <button
              key={item}
              className={theme === item ? "is-active" : ""}
              onClick={() => onThemeChange(item)}
            >
              {THEME_LABELS[item]}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3>环境背景</h3>
        <div className="asset-theme-list asset-background-list">
          {BACKGROUND_PRESETS.map((preset) => (
            <button
              key={preset.id}
              className={backgroundPreset === preset.id ? "is-active" : ""}
              onClick={() => onBackgroundPreset(preset)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <input
          ref={backgroundInputRef}
          type="file"
          accept=".hdr,.exr"
          hidden
          onChange={(event) => {
            onBackgroundFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <button className="asset-secondary-button" onClick={() => backgroundInputRef.current?.click()}>
          选择 HDR / EXR
        </button>
      </section>
    </>
  );
}

export { WorkbenchVisualBasics };
