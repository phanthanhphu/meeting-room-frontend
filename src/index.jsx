import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { CssBaseline, ThemeProvider } from '@mui/material';
import theme from './theme';
import { createTheme } from '@mui/material/styles';
import { viVN } from '@mui/material/locale';
import { useLanguage } from './i18n/language';

import App from './App';
import { AuthProvider } from './context/AuthContext';
import { AppDataProvider } from './context/AppDataContext';
import './index.css';

const vietnameseTheme = createTheme(theme, viVN);
function LocalizedThemeProvider({ children }) {
  const language = useLanguage();
  return <ThemeProvider theme={language === 'vi' ? vietnameseTheme : theme}>{children}</ThemeProvider>;
}

// NATF favicon: restore the original centered icon without replacing index.html.
// BASE_URL keeps the asset path correct if Vite is deployed under a subpath.
const faviconHref = `${import.meta.env.BASE_URL}meeting-room-favicon-centered.png?v=20261104-old`;
let faviconLink = document.querySelector('link[rel~="icon"]');
if (!faviconLink) {
  faviconLink = document.createElement('link');
  faviconLink.rel = 'icon';
  document.head.appendChild(faviconLink);
}
faviconLink.type = 'image/png';
faviconLink.setAttribute('sizes', '64x64');
faviconLink.href = faviconHref;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LocalizedThemeProvider>
      <CssBaseline />
      <BrowserRouter>
        <AuthProvider>
          <AppDataProvider><App /></AppDataProvider>
        </AuthProvider>
      </BrowserRouter>
    </LocalizedThemeProvider>
  </React.StrictMode>
);
