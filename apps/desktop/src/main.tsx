import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import './styles.css';
import './knowledgeBaseVisualization.css';
import './components/settings/ModelsPage.css';

createRoot(document.getElementById('root')!).render(<App />);
