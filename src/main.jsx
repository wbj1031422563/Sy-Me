import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import './features/showroom-props/register-showroom-props.js'
import { loadAdminBaseline } from './navigation/admin-config.js'

// 服务端基线（public/admin-config.json）异步合并，不阻塞首屏；
// 404 时静默跳过，本地已有管理配置时本机优先。
loadAdminBaseline()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
