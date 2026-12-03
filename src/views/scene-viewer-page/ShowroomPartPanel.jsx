export default function ShowroomPartPanel({ part, onFocus, onClose }) {
  if (!part) return null;

  return (
    <details className="harvester-showroom-panel harvester-showroom-part-panel" open>
      <summary>
        <span>部件信息</span>
        <strong>{part.label}</strong>
      </summary>
      <div className="harvester-showroom-part-body">
        <div className="harvester-showroom-part-meta">
          <span>{part.system}</span>
          <small>{part.status || "展示数据"}</small>
        </div>
        <p>{part.description}</p>
        {part.specs?.length > 0 && (
          <dl className="harvester-showroom-part-specs">
            {part.specs.map((spec) => (
              <div key={`${part.id}-${spec.label}`}>
                <dt>{spec.label}</dt>
                <dd>{spec.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="harvester-showroom-part-actions">
          <button type="button" onClick={() => onFocus?.(part)}>定位部件</button>
          <button type="button" className="is-subtle" onClick={onClose}>关闭信息</button>
        </div>
      </div>
    </details>
  );
}

