/*
 * @Author: FMC
 * @Date: 2024-07-15 19:50:43
 * @LastEditors: FMC
 * @LastEditTime: 2024-07-15 20:40:45
 * @FilePath: \fmc-personal-blog\src\App.jsx
 * @Description: 
 */
import './App.css'
import { RouterProvider } from 'react-router-dom';
import router from './router/router.jsx';
import { PageThemeProvider } from './theme/page-themes.js';
import { DesignTokens } from './theme/design-tokens.js';

function App() {

  return (
    <PageThemeProvider>
      <DesignTokens />
      <RouterProvider router={router} />
    </PageThemeProvider>
  )
}

export default App
