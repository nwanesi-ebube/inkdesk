import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {isDesktopApp} from './modules/desktop/desktopBridge';
import './index.css';

if (isDesktopApp()) {
  // Desktop builds update via electron-updater; never register a service worker.
} else if (import.meta.env.PROD) {
  const updateSW = registerSW({
    immediate: false,
    onNeedRefresh() {
      window.dispatchEvent(
        new CustomEvent('inkdesk:sw-update-available', {
          detail: { applyUpdate: () => void updateSW(true) },
        }),
      );
    },
  });
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  // Clean up any stale dev-mode service worker and precache entries that could serve old HTML in preview.
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      regs.forEach((reg) => {
        const scriptUrl =
          reg.active?.scriptURL ?? reg.installing?.scriptURL ?? reg.waiting?.scriptURL ?? '';
        if (scriptUrl.includes('dev-sw')) {
          void reg.unregister();
        }
      });
    })
    .catch(() => {
      // Ignore environments where serviceWorker access is blocked in iframes.
    });
  if (typeof caches !== 'undefined') {
    caches
      .keys()
      .then((keys) => {
        keys.forEach((key) => {
          if (key.includes('workbox') || key.includes('precache')) {
            void caches.delete(key);
          }
        });
      })
      .catch(() => {
        // Ignore cache access errors.
      });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
