
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { autoReload } from './engine/render3d/Render3DGate';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './index.css';

// 部署之後舊分頁要的分包已經不在了：重載拿新版，不然 React 會把整頁卸載
window.addEventListener('vite:preloadError', () => autoReload());

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const searchParams = new URLSearchParams(window.location.search);
// `?ui-gallery`：元件樣張頁掛在獨立的 root，疊在遊戲上方。一般情況不載入這份程式碼。
if (searchParams.has('ui-gallery')) {
  void import('./components/ui/primitives/Gallery').then(({ Gallery }) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    ReactDOM.createRoot(host).render(
      <React.StrictMode>
        <Gallery />
      </React.StrictMode>
    );
  });
}

// `?bench=<plan>`：自動量測頁，延後載入不進進入點（docs/plans/render-arch/MEASUREMENT.md §2.1）。
if (searchParams.has('bench')) {
  void import('./engine/bench/AutoBench').then(({ startAutoBench }) => startAutoBench());
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
