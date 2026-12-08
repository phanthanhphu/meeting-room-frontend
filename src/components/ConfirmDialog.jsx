import { t, useLanguage } from '../i18n/language';
import { useEffect, useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';

export default function ConfirmDialog({ open, title = 'Confirm', message, content, confirmText = 'Confirm', confirmColor = 'error', onClose, onConfirm }) {
  useLanguage();
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => { if (!open) setSubmitting(false); }, [open]);
  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try { await onConfirm(); } finally { setSubmitting(false); }
  };
  return <Dialog open={open} onClose={submitting ? undefined : onClose} fullWidth maxWidth="xs">
    <DialogTitle sx={{ fontSize: '.95rem', fontWeight: 800 }}>{t(title)}</DialogTitle>
    <DialogContent sx={{ pt: 1, pb: 1.5 }}>{content ?? <Typography sx={{ fontSize: '.81rem', lineHeight: 1.6, color: '#61758B' }}>{t(message)}</Typography>}</DialogContent>
    <DialogActions><Button disabled={submitting} onClick={onClose}>{t("Cancel")}</Button><Button disabled={submitting} variant="contained" color={confirmColor} onClick={submit}>{t(submitting ? 'Processing...' : confirmText)}</Button></DialogActions>
  </Dialog>;
}
