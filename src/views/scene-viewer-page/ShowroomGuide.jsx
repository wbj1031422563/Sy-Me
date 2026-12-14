const unavailableLabel = {
  loading: "加载中",
  hidden: "已隐藏",
  failed: "加载失败",
  unavailable: "暂无模型",
};

export default function ShowroomGuide({ guide, activeShotId, autoPlay, onShot, onTour, open, onOpenChange }) {
  const { views, details, playableIds } = guide;
  if (views.length + details.length === 0) return null;

  const active = [...views, ...details].find(({ id }) => id === activeShotId);
  const step = playableIds.indexOf(activeShotId);
  const previous = step < 0 ? undefined : playableIds[step - 1];
  const next = playableIds[step + 1];
  const renderChoices = (entries, label) => entries.length > 0 && (
    <div className="harvester-guide-group" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="harvester-showroom-rail-shots">
        {entries.map((entry) => {
          const status = unavailableLabel[entry.status];
          return (
            <button
              type="button"
              key={entry.id}
              aria-pressed={entry.id === activeShotId}
              disabled={Boolean(status)}
              onClick={() => onShot(entry.id)}
            >
              {entry.label}
              {status && <small>{status}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        className={`harvester-showroom-rail-toggle${open ? " is-open" : ""}`}
        aria-expanded={open}
        aria-controls="harvester-showroom-guide"
        onClick={() => onOpenChange(!open)}
      >
        <span className="harvester-showroom-rail-toggle-icon" aria-hidden="true" />
        {open ? "收起导览" : "展品导览"}
      </button>
      <aside
        id="harvester-showroom-guide"
        className={`harvester-showroom-rail${open ? " is-open" : ""}`}
        aria-label="展品导览"
      >
        <div className="harvester-guide-current" aria-live="polite" aria-atomic="true">
          <strong>{active?.spot?.panel?.title || active?.label || "自由视角"}</strong>
          {active?.spot?.panel?.body && <p>{active.spot.panel.body}</p>}
        </div>
        {renderChoices(views, details.length > 0 ? "整机视角" : "模型视角")}
        {renderChoices(details, "部件讲解")}
        <div className="harvester-guide-controls">
          <div className="harvester-guide-pagination">
            <button type="button" disabled={!previous} onClick={() => onShot(previous)} aria-label="上一个视角">‹</button>
            <span>{step >= 0 ? step + 1 : "—"} / {playableIds.length}</span>
            <button type="button" disabled={!next} onClick={() => onShot(next)} aria-label="下一个视角">›</button>
          </div>
          <button
            type="button"
            className={`harvester-showroom-tour${autoPlay ? " is-active" : ""}`}
            disabled={!autoPlay && playableIds.length < 2}
            onClick={onTour}
          >
            {autoPlay ? "暂停巡演" : "开始巡演"}
          </button>
        </div>
      </aside>
    </>
  );
}
