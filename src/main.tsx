import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import QaGalleryPage from './components/QaGalleryPage.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

registerSW({ immediate: true });

const isQaRoute =
  typeof window !== 'undefined' &&
  (window.location.pathname === '/qa' ||
    window.location.pathname === '/qa/' ||
    new URLSearchParams(window.location.search).get('qa') === '1');

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>{isQaRoute ? <QaGalleryPage /> : <App />}</ErrorBoundary>
);
