import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import './styles.css';
import './knowledgeBaseVisualization.css';
import './components/settings/ModelsPage.css';
// 轨道 C 视觉层最后引入：统一 token 下的对话记录 / 右侧栏 / 设置外壳。
import './components/settings/trackCVisual.css';
// 设置弹层外壳收口：必须排在 styles.css 之后单独 import ——
// styles.css 里的 @import 会被 Tailwind 收进 @layer components，
// 同权重的 !important 就会输给 components.css 的旧规则。
import './components/settingsShellVisual.css';

createRoot(document.getElementById('root')!).render(<App />);
