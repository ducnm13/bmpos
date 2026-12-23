import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { isNativePlatform } from './utils/native.js';
import './index.css';
import './kiotviet-theme.css';
import './native.css';
import './customer.css';
import './admin.css';

// Giao diện APK Android: giữ bố cục 2 cột và header gọn như bản web trên tablet/giả lập.
if (typeof document !== 'undefined' && isNativePlatform()) {
  document.documentElement.classList.add('is-native');
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
