import { Box, Button } from '@mui/material';
import LanguageOutlined from '@mui/icons-material/LanguageOutlined';
import { setLanguage, useLanguage } from './language';

export default function LanguageSwitcher() {
  const language = useLanguage();
  return <Box role="group" aria-label={language === 'vi' ? 'Ngôn ngữ' : 'Language'} sx={{ display: 'inline-flex', alignItems: 'center', gap: .25, p: .4, border: 1, borderColor: 'divider', borderRadius: 1.2, bgcolor: 'background.paper', flexShrink: 0 }}>
    <LanguageOutlined aria-hidden="true" sx={{ fontSize: 20, color: 'primary.main', mx: .5 }} />
    {['en', 'vi'].map(code => <Button key={code} type="button" aria-label={code === 'en' ? 'English' : 'Tiếng Việt'} aria-pressed={language === code} onClick={() => setLanguage(code)} variant={language === code ? 'contained' : 'text'} color="primary" disableElevation sx={{ minWidth: 38, px: .8, py: .45, borderRadius: .8, fontSize: '.78rem', fontWeight: 750, lineHeight: 1.5, ...(language !== code && { color: 'text.secondary', '&:hover': { bgcolor: 'action.hover' } }) }}>{code.toUpperCase()}</Button>)}
  </Box>;
}
