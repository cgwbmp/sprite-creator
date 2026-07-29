import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ProjectProvider } from './store/context';
import { ToastProvider } from './components/ui/Toast';
import './styles/tokens.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');

createRoot(root).render(
  <StrictMode>
    <ProjectProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </ProjectProvider>
  </StrictMode>,
);
