/**
 * 展厅落地页：无场景时的开场界面。
 * 从 harvester-page.jsx 抽出，纯展示组件。
 */
import { Link } from "react-router-dom";
import { PRODUCT_ROUTES } from "../../navigation/product-navigation.js";

function ShowcaseLanding({ inputRef, status, message, onChoose, onFileChange, onDemo, myShowroom }) {
  return (
    <main className="harvester-showcase-landing">
      <input ref={inputRef} hidden type="file" accept=".glb,.gltf" multiple onChange={onFileChange} />
      <div className="harvester-showcase-landing-mark">AGRI·VISTA</div>
      <span className="studio-section-kicker">MODEL SHOWROOM / HARVESTER</span>
      <h1>收获机产品展厅</h1>
      <p>
        电影感镜头、热点讲解与一键巡演。可直接进入工作区模型，或选择本地 GLB / 示例资产完成演示。
        一次多选分件时，将按各模型原坐标自动装配。
      </p>
      {status === "checking" && <div className="harvester-showcase-message">正在检查工作区模型…</div>}
      {status !== "checking" && (
        <div className="harvester-showcase-landing-actions">
          <button type="button" className="harvester-showcase-primary" onClick={onChoose}>
            {myShowroom?.modelName ? "选择模型进入展厅" : "选择本地模型进入展厅"}
          </button>
          {myShowroom?.modelName && (
            <button type="button" className="harvester-showcase-secondary" onClick={onChoose}>
              <span>回到我的展台</span>
              <small>{myShowroom.modelName} · 请重新选择同一文件</small>
            </button>
          )}
          <button type="button" className="harvester-showcase-secondary" onClick={onDemo}>
            打开产品展台
          </button>
        </div>
      )}
      {message && <div className="harvester-showcase-error" role="alert">{message}</div>}
      <div className="harvester-showcase-landing-links">
        <Link to={PRODUCT_ROUTES.portal}>返回门户</Link>
      </div>
      <small>支持单模型与多模型多选（按原坐标自动装配）；文件只在当前浏览器会话中使用，不会上传。</small>
    </main>
  );
}

export default ShowcaseLanding;
