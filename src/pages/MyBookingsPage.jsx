import { t, useLanguage, systemNote } from '../i18n/language';
import { BOOKING_FILTER_OPTIONS } from '../constants/statuses.js';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import AddOutlined from '@mui/icons-material/AddOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import CancelOutlined from '@mui/icons-material/CancelOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import DeleteOutlineOutlined from '@mui/icons-material/DeleteOutlineOutlined';
import { useNavigate } from 'react-router-dom';
import MainCard from '../components/MainCard';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import StatusChip from '../components/StatusChip';
import BookingDialog from '../components/BookingDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatDate, formatDateTime } from '../utils/date';
import { canChangeBooking, canCancelBooking } from '../utils/bookingRules';
import BookingHistory from '../components/BookingHistory';
import { useAuth } from '../context/AuthContext';
import { useAppData } from '../context/AppDataContext';

export default function MyBookingsPage() {
  useLanguage();
  const navigate = useNavigate();
  const { user, isAdmin, canCreateBooking, canManageBookings, isReadOnly } = useAuth();
  const { loading, bookings, rooms, updateBooking, cancelBooking, deleteBooking } = useAppData();
  const rows = useMemo(() => bookings.filter((row) => row.userId ? row.userId === user?.id : row.user === user?.fullName), [bookings, user]);
  const [viewTarget, setViewTarget] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [editTarget, setEditTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  useEffect(() => {
    const id = searchParams.get('booking');
    const match = id && rows.find((row) => row.id === id);
    if (match) { setViewTarget(match); setSearchParams((previous) => { const next = new URLSearchParams(previous); next.delete('booking'); return next; }, { replace: true }); }
  }, [searchParams, setSearchParams, rows]);


  return <Box sx={{ p: .55 }}>
    <PageHeader title={t("My Bookings")} subtitle={t(isReadOnly ? "Your booking history (read-only)" : "Complete list of your room booking requests")} actions={canCreateBooking ? <Button variant="contained" size="small" startIcon={<AddOutlined />} onClick={() => navigate('/rooms')}>{t("New Booking")}</Button> : null} />
    <MainCard content={false}>
      <DataTable
        loading={loading}
        rows={rows}
        searchFields={[
          { key: 'title', label: 'Meeting' }
        ]}
        filters={[
          { key: 'status', label: 'Status', options: BOOKING_FILTER_OPTIONS },
          { key: 'room', label: 'Room', options: [...new Set(rows.map((row) => row.room))] }
        ]}
        columns={[
          { key: 'title', label: 'Meeting' },
          { key: 'room', label: 'Room' },
          { key: 'date', label: 'Meeting Date', render: (row) => formatDate(row.date) },
          { key: 'time', label: 'Time' },
          { key: 'participants', label: 'People', align: 'center' },
          { key: 'createdAt', label: 'Requested At', render: (row) => formatDateTime(row.createdAt) },
          { key: 'status', label: 'Status', render: (row) => <StatusChip value={row.status} /> },
          { key: 'actions', label: 'Actions', align: 'right', sortable: false, render: (row) => <Stack direction="row" justifyContent="flex-end" spacing={.1}>
            <Tooltip title={t("View")}><IconButton size="small" onClick={() => setViewTarget(row)}><VisibilityOutlined sx={{ fontSize: 17 }} /></IconButton></Tooltip>
            {!isReadOnly && canChangeBooking(row) && <Tooltip title={t("Edit")}><IconButton size="small" onClick={() => setEditTarget(row)}><EditOutlined sx={{ fontSize: 17 }} /></IconButton></Tooltip>}
            {!isReadOnly && canCancelBooking(row, { isManager: canManageBookings, isOwner: true }) && <Tooltip title={t("Cancel")}><IconButton size="small" color="warning" onClick={() => setCancelTarget(row)}><CancelOutlined sx={{ fontSize: 17 }} /></IconButton></Tooltip>}
            {isAdmin && <Tooltip title={t("Delete")}><IconButton size="small" color="error" onClick={() => setDeleteTarget(row)}><DeleteOutlineOutlined sx={{ fontSize: 17 }} /></IconButton></Tooltip>}
          </Stack> }
        ]}
      />
    </MainCard>

    <Dialog open={Boolean(viewTarget)} onClose={() => setViewTarget(null)} fullWidth maxWidth="sm"><DialogTitle sx={{ fontSize: '.95rem', fontWeight: 800 }}>{t("Booking Details")}</DialogTitle><DialogContent dividers>{viewTarget && <Stack spacing={.7}>{t([
      ['Meeting', viewTarget.title], ['Room', viewTarget.room], ['Date', formatDate(viewTarget.date)], ['Time', viewTarget.time], ['Participants', viewTarget.participants], ['Status', t(viewTarget.status)], ['Requested At', formatDateTime(viewTarget.createdAt)], ['Approved By', viewTarget.approvedBy || '-'], ['Reject Reason', systemNote(viewTarget.rejectReason || '-')]
    ].map(([label, value]) => <Stack key={label} direction="row" justifyContent="space-between" spacing={2}><Typography sx={{ fontSize: '.72rem', color: '#71849A' }}>{t(label)}</Typography><Typography sx={{ fontSize: '.72rem', fontWeight: 700, color: '#314A65', textAlign: 'right' }}>{value}</Typography></Stack>))}</Stack>}<BookingHistory bookingId={viewTarget?.id} /></DialogContent><DialogActions><Button onClick={() => setViewTarget(null)}>{t("Close")}</Button></DialogActions></Dialog>

    <BookingDialog open={Boolean(editTarget)} onClose={() => setEditTarget(null)} booking={editTarget} rooms={rooms} onSave={async (form) => { if (await updateBooking(editTarget.id, form)) setEditTarget(null); }} />
    <ConfirmDialog open={Boolean(cancelTarget)} title={t("Cancel Booking")} message={t(cancelTarget ? `Cancel “${cancelTarget.title}” on ${formatDate(cancelTarget.date)}?` : '')} confirmText={t("Cancel Booking")} confirmColor="warning" onClose={() => setCancelTarget(null)} onConfirm={async () => { if (await cancelBooking(cancelTarget.id)) setCancelTarget(null); }} />
    <ConfirmDialog open={Boolean(deleteTarget)} title={t("Delete Booking")} message={t(deleteTarget ? `Permanently delete “${deleteTarget.title}” (${t(deleteTarget.status)}) on ${formatDate(deleteTarget.date)}? The booking and its history will be removed. This cannot be undone. No email will be sent.` : '')} confirmText={t("Delete")} onClose={() => setDeleteTarget(null)} onConfirm={async () => { if (await deleteBooking(deleteTarget.id)) setDeleteTarget(null); }} />
  </Box>;
}
