import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import './features/showroom-props/register-showroom-props.js'
import { loadAdminBaseline } from './navigation/admin-config.js'

// 服务端基线（public/admin-config.json）先行合并再渲染：
// 首页/展厅的初始主题、画质档、L2 网格决策都读这份配置，
// 晚到会造成"首帧按默认值渲染、基线随后才生效"的闪变。
// 本地文件 <50ms；404 时静默跳过，本地已有管理配置时本机优先。
loadAdminBaseline().finally(() => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
})
