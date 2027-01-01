import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import '@fontsource/roboto/900.css';
import '@fontsource/anton/400.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/motion.css';
import './styles/landing.css';
import './styles/mascot-swing.css';
import './styles/kerala-scenes.css';
import './styles/abstracts.css';
import './styles/delegates.css';
import App from './App.tsx';
import { startBackgroundLoad } from './backgroundLoad';
import { startSmoothScroll } from './smoothScroll';

const report = window.location.pathname.replace(/\/+$/, '') === '/payments-admin';
const PaymentReport = lazy(() => import('./pages/PaymentReport'));
if (!report) {
  startSmoothScroll();
  startBackgroundLoad();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {report
      ? <Suspense fallback={<p>Loading payment report…</p>}><PaymentReport /></Suspense>
      : <App />}
  </StrictMode>,
);
window.dispatchEvent(new Event('ispae-started')); // the guard in index.html may stand down
