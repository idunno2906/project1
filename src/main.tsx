import {Capacitor} from '@capacitor/core';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register Service Worker only on the web; native Capacitor APKs bundle assets locally.
if (!Capacitor.isNativePlatform()) {
  registerSW({immediate: true});
}

createRoot(document.getElementById('root')!).render(<App />);
