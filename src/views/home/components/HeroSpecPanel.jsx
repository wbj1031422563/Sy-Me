/**
 * Hero 右侧机器铭牌：给首屏空区一个"产品实感"锚点。
 * 数据来自展厅目录（主推条目）+ 静态整机规格，避免引入运行时依赖。
 */
export function HeroSpecPanel({ entryTitle }) {
  return (
    <aside className="home-hero-spec" aria-label="当前主推机型规格">
      <header className="home-hero-spec-head">
        <span className="home-hero-spec-kicker">NOW FEATURED</span>
        <strong>{entryTitle}</strong>
      </header>
      <dl className="home-hero-spec-list">
        <div>
          <dt>喂入量</dt>
          <dd>8.0 kg/s</dd>
        </div>
        <div>
          <dt>整机分件</dt>
          <dd>23 总成</dd>
        </div>
        <div>
          <dt>动作演示</dt>
          <dd>割台链 · 粮流链</dd>
        </div>
        <div>
          <dt>镜头巡演</dt>
          <dd>一键播放</dd>
        </div>
      </dl>
      <p className="home-hero-spec-note">数字孪生实机标定 · 持续更新</p>
    </aside>
  );
}
