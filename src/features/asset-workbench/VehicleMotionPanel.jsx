const MODE_OPTIONS = [
  { id: "drive", label: "直线往返", description: "沿展台纵向前后移动" },
  { id: "rotate", label: "原地旋转", description: "保持位置，旋转整车观察" },
];

export default function VehicleMotionPanel({ config, onChange, onReset }) {
  const motion = config || {};
  const playing = Boolean(motion.playing);

  return (
    <section className="asset-vehicle-motion" aria-label="整车运动预览">
      <div className="asset-capability-heading">
        <div>
          <h3>整车运动预览</h3>
          <p>这里控制整车前进、倒退或原地旋转，不改变 GLB 内部父子结构；轮系、割台等部件动作在“动作检查”中单独预览。</p>
        </div>
        <span className={`asset-capability-state ${playing ? "is-ready" : ""}`}>
          {playing ? "播放中" : "已暂停"}
        </span>
      </div>

      <div className="asset-vehicle-motion-modes" role="group" aria-label="整车运动方式">
        {MODE_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            className={motion.mode === option.id ? "is-active" : ""}
            title={option.description}
            onClick={() => onChange({ mode: option.id })}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="asset-motion-actions">
        <button
          type="button"
          className="asset-primary-button"
          onClick={() => onChange({ enabled: true, playing: !playing })}
        >
          {playing ? "暂停整车" : "播放整车"}
        </button>
        <button type="button" className="asset-secondary-button" onClick={onReset}>
          复位整车
        </button>
      </div>

      <label className="asset-motion-rate">
        <span>{motion.mode === "rotate" ? "旋转速度" : "行驶速度"}</span>
        <output>
          {motion.mode === "rotate"
            ? `${Number(motion.rotationSpeed ?? 0.65).toFixed(2)} rad/s`
            : `${Number(motion.speed ?? 1.2).toFixed(1)} m/s`}
        </output>
        <input
          type="range"
          min={motion.mode === "rotate" ? "0.05" : "0.1"}
          max={motion.mode === "rotate" ? "3.14" : "5"}
          step={motion.mode === "rotate" ? "0.05" : "0.1"}
          value={motion.mode === "rotate" ? motion.rotationSpeed ?? 0.65 : motion.speed ?? 1.2}
          aria-label={motion.mode === "rotate" ? "整车旋转速度" : "整车行驶速度"}
          onChange={(event) => onChange({
            [motion.mode === "rotate" ? "rotationSpeed" : "speed"]: Number(event.target.value),
          })}
        />
      </label>

      {motion.mode !== "rotate" && (
        <label className="asset-motion-rate">
          <span>往返范围</span>
          <output>{Number(motion.pathLength ?? 8).toFixed(1)} m</output>
          <input
            type="range"
            min="2"
            max="24"
            step="0.5"
            value={motion.pathLength ?? 8}
            aria-label="整车往返范围"
            onChange={(event) => onChange({ pathLength: Number(event.target.value) })}
          />
        </label>
      )}

      <div className="asset-vehicle-motion-direction" role="group" aria-label="整车运动方向">
        <span>方向</span>
        <button type="button" className={motion.direction !== -1 ? "is-active" : ""} onClick={() => onChange({ direction: 1 })}>正向</button>
        <button type="button" className={motion.direction === -1 ? "is-active" : ""} onClick={() => onChange({ direction: -1 })}>反向</button>
      </div>

      {motion.mode !== "rotate" && (
        <label className="asset-vehicle-motion-loop">
          <input
            type="checkbox"
            checked={motion.loop !== false}
            onChange={(event) => onChange({ loop: event.target.checked })}
          />
          <span>到达边界后往返运行</span>
        </label>
      )}

      <p className="asset-workbench-hint" role="status">
        {motion.mode === "rotate"
          ? "原地旋转不会改变模型的空间坐标。"
          : "直线往返默认按模型 +Z 轴前进，正向/反向会控制整车前进或倒退；机器状态中的“行驶/收割”也会同步移动整车。"}
      </p>
    </section>
  );
}
