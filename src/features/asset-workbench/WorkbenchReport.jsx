/*
 * 资产工作台「检查结果」区：体检报告网格、展示负载评估与建议。
 * 纯展示组件，数据由 AssetWorkbench 传入。
 */
function WorkbenchReport({ report, onOptimizePerformance }) {
  if (!report) return null;
  return (
    <section className="asset-report">
      <h3>检查结果</h3>
      <div className="asset-report-grid">
        <span>文件</span><strong>{report.fileName}</strong>
        <span>格式</span><strong>{report.format.toUpperCase()}</strong>
        <span>大小</span><strong>{report.size}</strong>
        {report.meshes != null && <><span>网格</span><strong>{report.meshes}</strong></>}
        {report.materials != null && <><span>材质</span><strong>{report.materials}</strong></>}
        {report.nodes != null && <><span>节点</span><strong>{report.nodes}</strong></>}
        {report.animations != null && <><span>动画</span><strong>{report.animations}</strong></>}
        {report.vertices != null && <><span>顶点</span><strong>{report.vertices}</strong></>}
        {report.faces != null && <><span>面</span><strong>{report.faces}</strong></>}
      </div>
      <div className={`asset-preprocess-summary is-${report.performanceLevel || "unknown"}`}>
        <span>展示负载评估</span>
        <strong>{report.performanceLabel || "待评估"}</strong>
      </div>
      {report.recommendations?.length > 0 && (
        <ul className="asset-preprocess-recommendations">
          {report.recommendations.map((recommendation) => <li key={recommendation}>{recommendation}</li>)}
        </ul>
      )}
      {report.performanceLevel && report.performanceLevel !== "low" && (
        <button type="button" className="asset-secondary-button asset-preprocess-action" onClick={onOptimizePerformance}>
          应用性能优先预览
        </button>
      )}
      <p className={report.previewSupported ? "asset-status-ok" : "asset-status-warn"}>
        {report.previewSupported ? "可直接替换到当前场景" : "已完成预处理检查，需先转换为 GLB"}
      </p>
      {report.notes.map((note, index) => <p key={index}>{note}</p>)}
    </section>
  );
}

export { WorkbenchReport };
