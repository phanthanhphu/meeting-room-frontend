import { createTheme } from '@mui/material/styles';

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#3275CC', dark: '#1E538D', light: '#7EA6FF', contrastText: '#fff' },
    secondary: { main: '#5B6B79' },
    success: { main: '#2CA87F' },
    warning: { main: '#E58A00' },
    error: { main: '#DC2626' },
    info: { main: '#3EC9D6' },
    background: { default: '#F5F8FC', paper: '#FFFFFF' },
    text: { primary: '#172033', secondary: '#61758B' },
    divider: '#E6EDF4'
  },
  typography: {
    fontFamily: "'Inter var', Inter, ui-sans-serif, system-ui, sans-serif",
    h1: { fontWeight: 700, fontSize: '1.75rem', lineHeight: 1.22 },
    h2: { fontWeight: 700, fontSize: '1.5rem', lineHeight: 1.28 },
    h3: { fontWeight: 700, fontSize: '1.25rem', lineHeight: 1.32 },
    h4: { fontWeight: 700, fontSize: '1.125rem', lineHeight: 1.38 },
    h5: { fontWeight: 700, fontSize: '1rem', lineHeight: 1.45 },
    h6: { fontWeight: 700, fontSize: '0.875rem', lineHeight: 1.5 },
    body1: { fontSize: '0.875rem', lineHeight: 1.52 },
    body2: { fontSize: '0.8125rem', lineHeight: 1.5 },
    subtitle1: { fontSize: '0.875rem', fontWeight: 650, lineHeight: 1.45 },
    subtitle2: { fontSize: '0.75rem', fontWeight: 600, lineHeight: 1.5 },
    button: { fontSize: '0.8125rem', fontWeight: 650, textTransform: 'none' }
  },
  // Compact 4–6px corners throughout the application.
  shape: { borderRadius: 4 },
  components: {
    MuiButton: {
      styleOverrides: { root: { borderRadius: 5, boxShadow: 'none', minHeight: 34 } }
    },
    MuiPaper: { styleOverrides: { root: { borderRadius: 6, backgroundImage: 'none' } } },
    MuiCard: { styleOverrides: { root: { borderRadius: 6 } } },
    MuiChip: { styleOverrides: { root: { borderRadius: 5 } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 5 } } },
    MuiIconButton: { styleOverrides: { root: { borderRadius: 5 } } },
    MuiListItemButton: { styleOverrides: { root: { borderRadius: 5 } } },
    MuiMenu: { styleOverrides: { paper: { borderRadius: 6 } } },
    MuiPopover: { styleOverrides: { paper: { borderRadius: 6 } } },
    MuiTooltip: { styleOverrides: { tooltip: { borderRadius: 4 } } },
    MuiAutocomplete: { styleOverrides: { paper: { borderRadius: 6 } } },
    MuiSnackbarContent: { styleOverrides: { root: { borderRadius: 5 } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 6, boxShadow: '0 28px 85px rgba(18,43,78,.20)' } } },
    MuiTextField: { defaultProps: { variant: 'outlined' } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 5, backgroundColor: '#fff' } } },
    MuiTableCell: {
      styleOverrides: {
        head: { backgroundColor: '#F7F9FC', color: '#40566E', fontWeight: 750, fontSize: '0.78rem', borderColor: '#E7EDF4' },
        body: { color: '#2D4358', fontSize: '0.75rem', borderColor: '#EEF2F6' }
      }
    }
  }
});

export default theme;
