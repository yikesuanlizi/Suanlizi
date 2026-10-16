import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import './styles.css';
import './knowledgeBaseVisualization.css';
import './components/settings/ModelsPage.css';
// 轨道 C 视觉层最后引入：统一 token 下的对话记录 / 右侧栏 / 设置外壳。
import './components/settings/trackCVisual.css';

createRoot(document.getElementById('root')!).render(<App />);
