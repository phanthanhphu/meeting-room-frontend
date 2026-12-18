import { t, useLanguage, systemNote } from '../i18n/language';
import { BOOKING_FILTER_OPTIONS, BOOKING_STATUS } from '../constants/statuses.js';
import { canCancelBooking } from '../utils/bookingRules.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from "../api/client";
import TuneOutlined from '@mui/icons-material/TuneOutlined';
import { FormControlLabel, Checkbox, Alert, LinearProgress, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import CheckOutlined from '@mui/icons-material/CheckOutlined';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import DeleteOutlineOutlined from '@mui/icons-material/DeleteOutlineOutlined';
import EventBusyOutlined from '@mui/icons-material/EventBusyOutlined';
import MainCard from '../components/MainCard';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import StatusChip from '../components/StatusChip';
import BookingHistory from '../components/BookingHistory';
import { canApproveBooking } from '../utils/bookingRules';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatDate } from '../utils/date';
import { useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';

// Compact icon-only controls keep the Actions column easy to scan.
// Tooltips and accessible labels preserve clarity and keyboard/screen-reader access.
function BookingActionIcon({ label, color = 'primary', onClick, disabled = false, children }) {
  useLanguage();
  return (
    <Tooltip title={t(label)} arrow placement="top">
      <span style={{ display: 'inline-flex' }}>
        <IconButton
          size="small"
          color={color}
          aria-label={t(label)}
          onClick={onClick}
          disabled={disabled}
          sx={{
            width: 36,
            height: 36,
            borderRadius: 1.25,
            '&:hover': { bgcolor: 'action.hover' },
            '& .MuiSvgIcon-root': { fontSize: 19 }
          }}
        >
          {children}
        </IconButton>
      </span>
    </Tooltip>
  );
}

const modePath = '/admin/bookings/auto-approval/rooms';

function RoomApprovalDialog() {
  const vi = useLanguage() === 'vi';
  const { showNotification } = useAppData();
  const [phase, setPhase] = useState('closed');
  const [rooms, setRooms] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [query, setQuery] = useState('');
  const busy = phase === 'saving';
  const ready = phase === 'ready' || phase === 'saveError';
  const requestId = useRef(0);

  async function load() {
    const id = ++requestId.current;
    setPhase('loading');
    setRooms([]);
    setQuery('');
    setSelected(new Set());
    try {
      const { data } = await api.get(modePath);
      if (id !== requestId.current) return;
      if (!Array.isArray(data) || data.some(r => !r.id || typeof r.enabled !== 'boolean')) throw new Error();
      setRooms(data);
      setSelected(new Set(data.filter(r => r.enabled).map(r => r.id)));
      setPhase('ready');
    } catch {
      if (id === requestId.current) setPhase('loadError');
    }
  }

  function close() {
    if (busy) return;
    ++requestId.current;
    setPhase('closed');
  }

  async function save() {
    if (!ready || !rooms.length) return;
    setPhase('saving');
    try {
      const { data } = await api.put(modePath, { roomIds: [...selected] });
      if (!Array.isArray(data?.roomIds) || data.roomIds.length !== selected.size ||
          data.roomIds.some(id => !selected.has(id))) throw new Error();
      setPhase('closed');
      showNotification(vi ? 'Đã lưu cấu hình tự duyệt theo phòng.' : 'Room approval settings saved.');
    } catch {
      setPhase('saveError');
    }
  }

  const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const search = normalize(query.trim());
  const visible = rooms.filter(r => normalize([r.name, r.code, r.location].join(' ')).includes(search));
  const count = visible.filter(r => selected.has(r.id)).length;
  function toggle(ids, checked) {
    setSelected(previous => {
      const next = new Set(previous);
      ids.forEach(id => checked ? next.add(id) : next.delete(id));
      return next;
    });
  }

  return <>
    <Button variant="outlined" startIcon={<TuneOutlined />} onClick={load}>
      {vi ? 'Tự duyệt theo phòng' : 'Auto-approval by room'}
    </Button>
    <Dialog open={phase !== 'closed'} onClose={close} fullWidth maxWidth="sm" aria-labelledby="room-approval-title">
      <DialogTitle id="room-approval-title" sx={{ pb: 1 }}>
        {vi ? 'Tự động duyệt đặt phòng' : 'Automatic booking approval'}
      </DialogTitle>
      <DialogContent sx={{ pt: 0 }}>
        {phase === 'loading' && <LinearProgress aria-label={vi ? 'Đang tải' : 'Loading'} />}
        {phase === 'loadError' && <Alert severity="error" action={<Button onClick={load}>{vi ? 'Thử lại' : 'Retry'}</Button>}>
          {vi ? 'Không tải được danh sách phòng.' : 'Unable to load rooms.'}
        </Alert>}
        {(ready || busy) && <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {vi ? 'Chọn phòng để tự duyệt yêu cầu mới. Phòng bỏ chọn sẽ chờ Admin hoặc Quản lý duyệt.' :
              'Select rooms to approve new bookings automatically. Other rooms require manual approval.'}
          </Typography>
          <TextField size="small" fullWidth value={query} disabled={busy} onChange={e => setQuery(e.target.value)}
            label={vi ? 'Tìm theo tên, mã phòng hoặc vị trí' : 'Search by room, code or location'} />
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ py: .5 }}>
            <FormControlLabel sx={{ ml: 0 }} control={<Checkbox size="small" disabled={busy || !visible.length}
              checked={count > 0 && count === visible.length} indeterminate={count > 0 && count < visible.length}
              onChange={e => toggle(visible.map(r => r.id), e.target.checked)} />}
              label={search ? (vi ? 'Chọn kết quả tìm kiếm' : 'Select results') : (vi ? 'Chọn tất cả' : 'Select all')} />
            <Typography variant="caption" color="text.secondary" aria-live="polite">
              {vi ? 'Đã chọn' : 'Selected'} {selected.size}/{rooms.length}
            </Typography>
          </Stack>
          <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1.5, maxHeight: '40vh', overflowY: 'auto' }}>
            {visible.map(r => <FormControlLabel key={r.id} disabled={busy} disableTypography
              sx={{ m: 0, px: 1, py: .75, display: 'flex', '&:not(:last-child)': { borderBottom: 1, borderColor: 'divider' },
                '&:hover': { bgcolor: 'action.hover' } }}
              control={<Checkbox size="small" checked={selected.has(r.id)} onChange={e => toggle([r.id], e.target.checked)} />}
              label={<Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <Typography component="span" display="block" variant="body2" fontWeight={600}>{r.name}</Typography>
                <Typography component="span" variant="caption" color="text.secondary">{[r.code, r.location].filter(Boolean).join(' · ')}</Typography>
              </Box>} />)}
            {!visible.length && <Typography sx={{ p: 2 }} variant="body2">
              {vi ? 'Không có phòng phù hợp.' : 'No matching rooms.'}
            </Typography>}
          </Box>
          {phase === 'saveError' && <Alert severity="error" sx={{ mt: 1 }}>
            {vi ? 'Chưa xác nhận được thay đổi. Hãy mở lại để kiểm tra.' : 'Could not confirm changes. Reopen to check.'}
          </Alert>}
        </>}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={close}>{vi ? 'Hủy' : 'Cancel'}</Button>
        <Button variant="contained" disabled={!ready || !rooms.length} onClick={save}>
          {busy ? (vi ? 'Đang lưu…' : 'Saving…') : (vi ? 'Lưu' : 'Save')}
        </Button>
      </DialogActions>
    </Dialog>
  </>;
}

export default function ApprovalsPage() {
  useLanguage();
  const { canManageBookings, isAdmin } = useAuth();
  const { loading, bookings, approveBooking, rejectBooking, cancelBooking, deleteBooking } = useAppData();
  const [rejectTarget, setRejectTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [viewTarget, setViewTarget] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [reason, setReason] = useState('');
  useEffect(() => {
    const id = searchParams.get('booking');
    const match = id && bookings.find((row) => row.id === id);
    if (match) { setViewTarget(match); setSearchParams((previous) => { const next = new URLSearchParams(previous); next.delete('booking'); return next; }, { replace: true }); }
  }, [searchParams, setSearchParams, bookings]);

  const [approving, setApproving] = useState(null);
  const [busyId, setBusyId] = useState('');

  // The Approvals list is ordered by submission time, not meeting date or last update.
  // The API returns createdAt as a local ISO datetime string (e.g. 2026-11-05T10:30:00).
  // Keep legacy records without createdAt at the end; stable ties retain the API order.
  const newestFirstBookings = useMemo(() => [...bookings].sort((a, b) => {
    const left = typeof a.createdAt === 'string' ? a.createdAt : '';
    const right = typeof b.createdAt === 'string' ? b.createdAt : '';
    return right.localeCompare(left);
  }), [bookings]);

  const reject = async () => {
    if (!rejectTarget || !reason.trim() || busyId) return;
    setBusyId(rejectTarget.id);
    try {
      if (await rejectBooking(rejectTarget.id, reason.trim())) { setRejectTarget(null); setReason(''); }
    } finally { setBusyId(''); }
  };

  return <Box sx={{ p: .55 }}>
    <PageHeader actions={canManageBookings && <RoomApprovalDialog />} title={t("Booking Approvals")} subtitle={t(canManageBookings ? "Review and process room booking requests" : "View all booking requests (read-only)")} />
    <MainCard content={false}>
      <DataTable
        loading={loading}
        rows={newestFirstBookings}
        searchFields={[
          { key: 'title', label: 'Meeting' },
          { key: 'user', label: 'Requested By' }
        ]}
        filters={[
          { key: 'status', label: 'Status', options: BOOKING_FILTER_OPTIONS },
          { key: 'department', label: 'Department', options: [...new Set(bookings.map((row) => row.department))] },
          { key: 'room', label: 'Room', options: [...new Set(bookings.map((row) => row.room))] }
        ]}
        columns={[
          { key: 'title', label: 'Meeting' }, { key: 'user', label: 'Requested By' },
          { key: 'department', label: 'Department' }, { key: 'room', label: 'Room' },
          { key: 'date', label: 'Date', render: (row) => formatDate(row.date) }, { key: 'time', label: 'Time' },
          { key: 'participants', label: 'People', align: 'center' }, { key: 'status', label: 'Status', render: (row) => <StatusChip value={row.status} /> },
          { key: 'actions', label: 'Actions', align: 'right', sortable: false, render: (row) => <Stack direction="row" justifyContent="flex-end" alignItems="center" spacing={.25} sx={{ whiteSpace: 'nowrap' }}>
            <BookingActionIcon label={t("View booking details")} onClick={() => setViewTarget(row)}><VisibilityOutlined /></BookingActionIcon>
            {canManageBookings && canCancelBooking(row, { isManager: true }) && row.status === BOOKING_STATUS.APPROVED && (
              <BookingActionIcon label={t("Cancel approved booking")} color="warning" onClick={() => setCancelTarget(row)}><EventBusyOutlined /></BookingActionIcon>
            )}
            {canManageBookings && row.status === BOOKING_STATUS.PENDING && <>
              <BookingActionIcon label={t("Reject booking")} color="error" disabled={Boolean(busyId)} onClick={() => { setReason(''); setRejectTarget(row); }}><CloseOutlined /></BookingActionIcon>
              <BookingActionIcon label={t("Approve booking")} color="success" disabled={Boolean(busyId) || !canApproveBooking(row, { isAdmin })} onClick={() => setApproving(row)}><CheckOutlined /></BookingActionIcon>
            </>}
            {isAdmin && <BookingActionIcon label={t("Delete booking permanently")} color="error" disabled={Boolean(busyId)} onClick={() => setDeleteTarget(row)}><DeleteOutlineOutlined /></BookingActionIcon>}
          </Stack> }
        ]}
      />
    </MainCard>

    <Dialog open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} fullWidth maxWidth="sm"><DialogTitle sx={{ fontSize: '.95rem', fontWeight: 800 }}>{t("Reject Booking")}</DialogTitle><DialogContent><Typography sx={{ mb: 1.2, fontSize: '.75rem', color: '#61758B' }}>{rejectTarget ? `${rejectTarget.title} · ${formatDate(rejectTarget.date)} · ${rejectTarget.time}` : ''}</Typography><TextField autoFocus multiline minRows={3} fullWidth label={t("Reject reason")} value={reason} onChange={(event) => setReason(event.target.value)} /></DialogContent><DialogActions><Button onClick={() => setRejectTarget(null)}>{t("Cancel")}</Button><Button variant="contained" color="error" disabled={!reason.trim() || Boolean(busyId)} onClick={reject}>{t(busyId ? 'Rejecting...' : 'Reject Booking')}</Button></DialogActions></Dialog>

    <Dialog open={Boolean(viewTarget)} onClose={() => setViewTarget(null)} fullWidth maxWidth="sm"><DialogTitle sx={{ fontSize: '.95rem', fontWeight: 800 }}>{t("Booking Details")}</DialogTitle><DialogContent dividers>{viewTarget && <Stack spacing={.75}>{t([
      ['Meeting', viewTarget.title], ['Requester', viewTarget.user], ['Department', viewTarget.department], ['Room', viewTarget.room], ['Date', formatDate(viewTarget.date)], ['Time', viewTarget.time], ['People', viewTarget.participants], ['Status', t(viewTarget.status)], ['Reject Reason', systemNote(viewTarget.rejectReason || '-')]
    ].map(([label, value]) => <Stack key={label} direction="row" justifyContent="space-between"><Typography sx={{ fontSize: '.72rem', color: '#71849A' }}>{t(label)}</Typography><Typography sx={{ fontSize: '.72rem', fontWeight: 700, color: '#314A65' }}>{value}</Typography></Stack>))}</Stack>}<BookingHistory bookingId={viewTarget?.id} /></DialogContent><DialogActions><Button onClick={() => setViewTarget(null)}>{t("Close")}</Button>{canManageBookings && canCancelBooking(viewTarget, { isManager: true }) && viewTarget?.status === BOOKING_STATUS.APPROVED && <Button color="warning" variant="outlined" onClick={() => { setCancelTarget(viewTarget); setViewTarget(null); }}>{t("Cancel Approved Booking")}</Button>}</DialogActions></Dialog>
    <ConfirmDialog
      open={Boolean(deleteTarget)}
      title={t("Permanently Delete Booking")}
      message={t(deleteTarget ? `Permanently delete “${deleteTarget.title}” (${t(deleteTarget.status)}) on ${formatDate(deleteTarget.date)} at ${deleteTarget.time}? The booking and its history will be removed from the database. This action cannot be undone. No email will be sent.` : '')}
      confirmText={t("Delete Permanently")}
      onClose={() => setDeleteTarget(null)}
      onConfirm={async () => {
        if (!isAdmin || !deleteTarget) return;
        if (await deleteBooking(deleteTarget.id)) {
          if (viewTarget?.id === deleteTarget.id) setViewTarget(null);
          setDeleteTarget(null);
        }
      }}
    />
    <ConfirmDialog open={Boolean(cancelTarget)} title={t("Cancel Approved Booking")} message={t(cancelTarget ? `Cancel the approved booking “${cancelTarget.title}” on ${formatDate(cancelTarget.date)} at ${cancelTarget.time}? The requester cannot edit an approved booking.` : '')} confirmText={t("Cancel Booking")} confirmColor="warning" onClose={() => setCancelTarget(null)} onConfirm={async () => { if (cancelTarget && await cancelBooking(cancelTarget.id)) setCancelTarget(null); }} />
    <ConfirmDialog open={Boolean(approving)} title={t("Approve booking")} message={t(approving ? `Approve “${approving.title}” for ${formatDate(approving.date)} at ${approving.time}?` : '')} confirmText={t("Approve")} confirmColor="success" onClose={() => setApproving(null)} onConfirm={async () => { if (approving && await approveBooking(approving.id)) setApproving(null); }} />
  </Box>;
}
