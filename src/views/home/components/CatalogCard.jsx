import { Link } from "react-router-dom";
import { COVER_GLYPHS } from "../cover-glyphs.js";

/**
 * 展厅目录卡片：主题色字符铭牌封面 + 悬停进入提示。
 * 从 home.jsx 拆出，目录条目结构变化时只改这里。
 */
export function CatalogCard({ entry }) {
  return (
    <Link
      className={`home-catalog-card${entry.featured ? " is-featured" : ""}`}
      to={entry.route}
    >
      <div className={`home-catalog-cover cover-${entry.category}`} aria-hidden="true">
        <span className="home-catalog-glyph">{COVER_GLYPHS[entry.category] || "展"}</span>
        <span className="home-catalog-category">{entry.category}</span>
        {entry.featured && <em>主推</em>}
      </div>
      <div className="home-catalog-copy">
        <h3>{entry.title}</h3>
        <p>{entry.subtitle}</p>
        <b>进入{entry.title.replace(/展厅$/, "")} →</b>
      </div>
    </Link>
  );
}
