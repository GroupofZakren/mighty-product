import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Convert legacy /#/route bookmarks (e.g. /#/admin) to clean History API paths
if (typeof window !== 'undefined' && window.location.hash.startsWith('#/')) {
  const targetPath = window.location.hash.slice(1);
  if (targetPath.startsWith('/')) {
    window.history.replaceState(null, '', targetPath);
  }
}

createRoot(document.getElementById('root')!).render(<App />);
