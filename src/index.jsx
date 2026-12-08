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

// Preserve an existing favicon; use the bundled logo if none was supplied.
import fallbackFavicon from './assets/svg/logos/logo-youngone.png';
if (!document.querySelector('link[rel~="icon"]')) {
  const faviconLink = document.createElement('link');
  faviconLink.rel = 'icon';
  faviconLink.type = 'image/png';
  faviconLink.href = fallbackFavicon;
  document.head.appendChild(faviconLink);
}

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
