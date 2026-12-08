import { t, useLanguage, systemNote } from '../i18n/language';
import { HOUR_HEIGHT, START_HOUR, END_HOUR, BOTTOM_GUTTER, TIMELINE_HEIGHT, HOURS, CALENDAR_DAYS, SNAP_MINUTES } from '../constants/calendar.js';
import { CALENDAR_STATUS_COLORS as statusStyle, BOOKING_STATUS, BOOKING_STATUS_GROUPS } from '../constants/statuses.js';
import { BOOKING_DEFAULTS, BOOKING_LIMITS } from '../constants/booking.js';
import { roomAccent, roomTint, ROOM_TITLE_COLOR, ROOM_META_COLOR } from '../constants/roomColors.js';
import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import { useLocation } from 'react-router-dom';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem,
  Stack, TextField, Tooltip, Typography
} from '@mui/material';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import TodayOutlined from '@mui/icons-material/TodayOutlined';
import AddOutlined from '@mui/icons-material/AddOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import CancelOutlined from '@mui/icons-material/CancelOutlined';
import CheckOutlined from '@mui/icons-material/CheckOutlined';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import DeleteOutlineOutlined from '@mui/icons-material/DeleteOutlineOutlined';
import CalendarMonthOutlined from '@mui/icons-material/CalendarMonthOutlined';
import AccessTimeRounded from '@mui/icons-material/AccessTimeRounded';
import MeetingRoomOutlined from '@mui/icons-material/MeetingRoomOutlined';
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded';
import MainCard from '../components/MainCard';
import RoomColorLegend from '../components/RoomColorLegend';
import FilterToolbar from '../components/FilterToolbar';
import BookingDialog from '../components/BookingDialog';
import BookingTimeNotice from '../components/BookingTimeNotice';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusChip from '../components/StatusChip';
import { useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/date';
import { canChangeBooking, canApproveBooking, canCancelBooking, calculateDayLayout, minutesOf } from '../utils/bookingRules';
import { bookingStartNotice, nextBookingSlot } from '../utils/bookingDate';
import BookingHistory from '../components/BookingHistory';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const mondayOf = (date) => date.subtract((date.day() + 6) % 7, 'day').startOf('day');

// Tooltip is rendered in a Popper portal so short events never clip booking details.
function BookingHoverDetails({ booking }) {
  useLanguage();
  const details = [
    ['Room', booking.room],
    ['Date', formatDate(booking.date)],
    ['Time', booking.time],
    ['Booked by', booking.user],
    ['Department', booking.department],
    ['People', booking.participants],
    ['Status', booking.status]
  ];
  if (booking.note) details.push(['Purpose', booking.note]);

  return <Box sx={{ minWidth: 230, maxWidth: 340, p: .5 }}>
    <Typography sx={{ fontSize: '.84rem', fontWeight: 800, color: '#173B63', mb: .85, overflowWrap: 'anywhere' }}>
      {booking.title}
    </Typography>
    <Stack spacing={.55}>
      {details.map(([label, value]) => <Stack key={label} direction="row" spacing={1.5} justifyContent="space-between" alignItems="flex-start">
        <Typography sx={{ flexShrink: 0, fontSize: '.7rem', color: '#71849A' }}>{t(label)}</Typography>
        <Typography sx={{ fontSize: '.7rem', fontWeight: 700, color: '#314A65', textAlign: 'right', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
          {value ?? '-'}
        </Typography>
      </Stack>)}
    </Stack>
    <Typography sx={{ mt: .85, pt: .75, borderTop: '1px solid #E8EEF5', fontSize: '.64rem', color: '#71849A' }}>{t("Click to view details and actions")}</Typography>
  </Box>;
}

export default function CalendarPage() {
  const language = useLanguage();
  const { user, isAdmin, canViewAllBookings, canManageBookings, canCreateBooking, isReadOnly } = useAuth();
  const { search } = useLocation();
  const navigation = useMemo(() => {
    const params = new URLSearchParams(search);
    const rawDate = params.get('date') || '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && dayjs(rawDate).isValid() && dayjs(rawDate).format('YYYY-MM-DD') === rawDate ? rawDate : '';
    return { date, roomId: params.get('roomId') || '', bookingId: params.get('bookingId') || '' };
  }, [search]);
  const { bookings, rooms, isOwner, addBooking, updateBooking, cancelBooking, deleteBooking, approveBooking, rejectBooking, refreshCalendar, resetCalendarRange } = useAppData();
  const [weekStart, setWeekStart] = useState(() => mondayOf(navigation.date ? dayjs(navigation.date) : dayjs()));
  const [roomFilter, setRoomFilter] = useState(() => navigation.roomId);
  const [statusFilter, setStatusFilter] = useState('');
  const [viewTarget, setViewTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [createState, setCreateState] = useState(null);
  const [bookingTimeNotice, setBookingTimeNotice] = useState('');

  // Also respond when navigation parameters change while the calendar route stays mounted.
  useEffect(() => {
    if (navigation.date) setWeekStart(mondayOf(dayjs(navigation.date)));
    if (navigation.roomId) setRoomFilter(navigation.roomId);
  }, [navigation.date, navigation.roomId]);

  const days = useMemo(() => Array.from({ length: CALENDAR_DAYS }, (_, index) => weekStart.add(index, 'day')), [weekStart]);
  const fromDate = days[0].format('YYYY-MM-DD');
  const toDate = days[days.length - 1].format('YYYY-MM-DD');

  useEffect(() => { refreshCalendar(fromDate, toDate); }, [fromDate, toDate, refreshCalendar]);
  useEffect(() => () => resetCalendarRange(), [resetCalendarRange]);

  const focusedBooking = navigation.bookingId ? bookings.find((row) => row.id === navigation.bookingId) : null;

  const visibleBookings = useMemo(() => bookings.filter((row) => {
    if (row.date < fromDate || row.date > toDate) return false;
    if (roomFilter && row.roomId !== roomFilter) return false;
    if (statusFilter && row.status !== statusFilter) return false;
    if (canViewAllBookings) return BOOKING_STATUS_GROUPS.CALENDAR_MANAGERS.includes(row.status);
    return BOOKING_STATUS_GROUPS.CALENDAR_PUBLIC.includes(row.status) || (row.status === BOOKING_STATUS.PENDING && (row.userId ? row.userId === user?.id : row.user === user?.fullName));
  }), [bookings, fromDate, toDate, roomFilter, statusFilter, canViewAllBookings, user]);

  const openFromGrid = (date, event) => {
    if (!canCreateBooking) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const clickY = event.clientY - rect.top;
    if (clickY < 0 || clickY >= TIMELINE_HEIGHT) return; // Bottom gutter is not a bookable time slot.
    const y = clamp(clickY, 0, TIMELINE_HEIGHT);
    const roundedMinutes = Math.round((y / HOUR_HEIGHT * 60) / SNAP_MINUTES) * SNAP_MINUTES;
    const totalMinutes = Math.min(START_HOUR * 60 + roundedMinutes, END_HOUR * 60 - SNAP_MINUTES);
    const startHour = Math.floor(totalMinutes / 60);
    const startMinute = totalMinutes % 60;
    const endMinutes = Math.min(totalMinutes + BOOKING_DEFAULTS.slotMinutes, END_HOUR * 60);
    const endHour = Math.floor(endMinutes / 60);
    const endMinute = endMinutes % 60;
    const fmt = (h, m) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const iso = date.format('YYYY-MM-DD');
    const startTime = fmt(startHour, startMinute);
    // Let the user click any slot, including historic ones, and explain invalid times in a popup.
    const notice = bookingStartNotice(iso, startTime);
    if (notice) { setBookingTimeNotice(notice); return; }
    setCreateState({ date: iso, startTime, endTime: fmt(endHour, endMinute), room: roomFilter || '' });
  };

  const canEdit = (row) => !isReadOnly && (canManageBookings || isOwner(row)) && canChangeBooking(row);
  const canCancel = (row) => !isReadOnly && canCancelBooking(row, { isManager: canManageBookings, isOwner: isOwner(row) });
  const canDelete = () => isAdmin;

  const showEdit = (row) => { setViewTarget(null); setEditTarget(row); };
  const showCancel = (row) => { setViewTarget(null); setCancelTarget(row); };
  const showReject = (row) => { setViewTarget(null); setRejectTarget(row); setRejectReason(''); };

  return <Box sx={{ p: .55 }}>
    <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'stretch', sm: 'center' }} justifyContent="space-between" gap={1.8} sx={{ mb: 1.9, mt: .45, px: .2 }}>
      <Stack direction="row" alignItems="center" gap={1.35}>
        <Box sx={{ width: 43, height: 43, bgcolor: '#2D6DCE', display: 'grid', placeItems: 'center', borderRadius: 1.5, color: 'white', boxShadow: '0 5px 13px rgba(45,109,206,.21)', flexShrink: 0 }}><CalendarMonthOutlined sx={{ fontSize: 24 }} /></Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h1" sx={{ fontSize: { xs: '1.45rem', md: '1.7rem' }, fontWeight: 850, letterSpacing: '-.7px', color: '#13284A', lineHeight: 1.2 }}>{t("Booking Calendar")}</Typography>
          <Typography sx={{ fontSize: '.79rem', fontWeight: 500, color: '#6C7F98', mt: .4 }}>{t(canViewAllBookings ? 'Global calendar: approved and pending requests' : 'Weekly meeting room schedule')}</Typography>
        </Box>
      </Stack>
      {canCreateBooking && <Button size="medium" variant="contained" startIcon={<AddOutlined />} onClick={() => { const slot = nextBookingSlot(); setCreateState({ ...slot, room: '' }); }} sx={{ alignSelf: { xs: 'flex-start', sm: 'auto' }, px: 2, minHeight: 39, fontSize: '.82rem', fontWeight: 800, textTransform: 'none', borderRadius: 1.25, bgcolor: '#2C6BCB', boxShadow: '0 4px 12px rgba(44,107,203,.18)', '&:hover': { bgcolor: '#235EBC' } }}>{t("New Booking")}</Button>}
    </Stack>
    {focusedBooking && <Alert severity="success" sx={{ mb: 1.3 }}>{t("Booking request saved: ")}{focusedBooking.title} · {formatDate(focusedBooking.date)} · {focusedBooking.time}{t(". Status: ")}{t(focusedBooking.status === BOOKING_STATUS.PENDING ? 'Pending Admin approval' : focusedBooking.status)}.
    </Alert>}
    <MainCard content={false} sx={{ borderRadius: 1.5, boxShadow: '0 8px 25px rgba(23,59,99,.045)', borderColor: '#E0EAF5' }}>
      <FilterToolbar sx={{ px: { xs: 1.3, sm: 1.8 }, py: 1.45, borderBottom: '1px solid #E1EAF4', bgcolor: '#FFFFFF' }}
        actions={<>
          <Tooltip title={t("Previous week")}><IconButton size="small" aria-label={t("Previous week")} onClick={() => setWeekStart((value) => value.subtract(7, 'day'))}><ChevronLeft /></IconButton></Tooltip>
          <Tooltip title={t("Next week")}><IconButton size="small" aria-label={t("Next week")} onClick={() => setWeekStart((value) => value.add(7, 'day'))}><ChevronRight /></IconButton></Tooltip>
          <Button size="small" variant="outlined" startIcon={<TodayOutlined />} onClick={() => setWeekStart(mondayOf(dayjs()))} sx={{ fontWeight: 750, borderRadius: 1.25, textTransform: 'none', borderColor: '#A9C4EC', color: '#2165BF' }}>{t("Today")}</Button>
          <Typography aria-live="polite" sx={{ ml: .6, fontSize: '.78rem', fontWeight: 800, color: '#1D355A', whiteSpace: 'nowrap' }}>{days[0].locale(language).format(language === 'vi' ? 'DD/MM' : 'DD MMM')} – {days[5].locale(language).format(language === 'vi' ? 'DD/MM/YYYY' : 'DD MMM YYYY')}</Typography>
        </>}>
        <TextField select size="small" label={t("Room")} value={rooms.some((room) => room.id === roomFilter) ? roomFilter : ''} onChange={(e) => setRoomFilter(e.target.value)} sx={{ minWidth: 190, '& .MuiOutlinedInput-root': { height: 38, borderRadius: 1.25 } }}>
          <MenuItem value="">{t("All rooms")}</MenuItem>{rooms.map((room) => <MenuItem key={room.id} value={room.id}>{room.name}</MenuItem>)}
        </TextField>
        {/* Compact status selector replaces the five non-interactive colored legend pills. */}
        <TextField
          select size="small" label={t("Status")} aria-label={t("Filter booking status")}
          value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}
          sx={{ minWidth: 140, '& .MuiOutlinedInput-root': { height: 38 } }}
        >
          <MenuItem value="">{t("All statuses")}</MenuItem>
          {[BOOKING_STATUS.APPROVED, BOOKING_STATUS.PENDING, BOOKING_STATUS.COMPLETED].map((status) =>
            <MenuItem key={status} value={status}>{t(status.charAt(0) + status.slice(1).toLowerCase())}</MenuItem>
          )}
        </TextField>
      </FilterToolbar>
      <RoomColorLegend rooms={rooms} roomFilter={roomFilter} onSelectRoom={setRoomFilter} />

      <Box sx={{ overflowX: 'auto', overflowY: 'hidden', bgcolor: '#FFFFFF' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: '72px repeat(6, minmax(175px,1fr))', minWidth: 1170, bgcolor: '#fff' }}>
          <Box sx={{ minHeight: 61, borderRight: '1px solid #E1E8F0', borderBottom: '1px solid #E1E8F0', bgcolor: '#F8FAFF' }} />
          {days.map((date, dayIndex) => <Box key={date.format('YYYY-MM-DD')} sx={{ minHeight: 61, py: 1.0, textAlign: 'center', borderRight: dayIndex === days.length - 1 ? 'none' : '1px solid #E1E8F0', borderBottom: '1px solid #E1E8F0', bgcolor: date.isSame(dayjs(), 'day') ? '#EFF6FF' : '#F8FAFF' }}>
            <Typography sx={{ fontSize: '.7rem', color: '#637B9A', fontWeight: 750 }}>{t(date.format('ddd'))}</Typography>
            <Typography sx={{ mt: .15, fontSize: '1.01rem', color: '#173B63', fontWeight: 850 }}>{date.format('DD')}</Typography>
          </Box>)}

          <Box
            sx={{
              position: 'relative',
              height: TIMELINE_HEIGHT + BOTTOM_GUTTER,
              borderRight: '1px solid #E1E8F0',
              bgcolor: '#fff',
              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_HEIGHT - 1}px, #EDF2F7 ${HOUR_HEIGHT - 1}px, #EDF2F7 ${HOUR_HEIGHT}px)`
            }}
          >
            {HOURS.map((hour, index) => {
              return <Typography
                key={hour}
                sx={{
                  position: 'absolute',
                  top: index * HOUR_HEIGHT + 4,
                  right: 9,
                  px: .35,
                  lineHeight: 1.2,
                  fontSize: '.66rem',
                  color: '#71849A',
                  bgcolor: '#fff',
                  zIndex: 1
                }}
              >{String(hour).padStart(2, '0')}:00</Typography>;
            })}
          </Box>

          {days.map((date, dayIndex) => {
            const iso = date.format('YYYY-MM-DD');
            const rows = calculateDayLayout(visibleBookings.filter((row) => row.date === iso));
            return <Box key={iso} onClick={canCreateBooking ? (event) => openFromGrid(date, event) : undefined} sx={{ position: 'relative', height: TIMELINE_HEIGHT + BOTTOM_GUTTER, cursor: canCreateBooking ? 'crosshair' : 'default', borderRight: dayIndex === days.length - 1 ? 'none' : '1px solid #E1E8F0', backgroundColor: date.isSame(dayjs(), 'day') ? '#FCFDFF' : '#FFFFFF', backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_HEIGHT - 1}px, #EDF2F7 ${HOUR_HEIGHT - 1}px, #EDF2F7 ${HOUR_HEIGHT}px)` }}>
              {rows.map((row) => {
                const [start, end] = String(row.time).split(' - ');
                const startMinutes = minutesOf(start) - START_HOUR * 60;
                // Respect the actual booking duration (including 15-minute slots), avoiding
                // visual overlap with a following booking in the same room.
                const duration = Math.max(BOOKING_LIMITS.minMinutes, minutesOf(end) - minutesOf(start));
                const height = clamp(duration / 60 * HOUR_HEIGHT, BOOKING_LIMITS.minMinutes / 60 * HOUR_HEIGHT, TIMELINE_HEIGHT);
                const top = clamp(startMinutes / 60 * HOUR_HEIGHT, 0, TIMELINE_HEIGHT - height);
                const style = statusStyle[row.status] || statusStyle.APPROVED;
                const accent = roomAccent(rooms.find((room) => room.id === row.roomId));
                return <Tooltip
                  key={row.id}
                  title={<BookingHoverDetails booking={row} />}
                  placement="top"
                  arrow
                  enterDelay={0}
                  enterNextDelay={0}
                  disableInteractive
                  componentsProps={{
                    tooltip: { sx: { bgcolor: '#FFFFFF', color: '#314A65', maxWidth: 380, border: '1px solid #E1E8F0', boxShadow: '0 8px 28px rgba(23,59,99,.18)', borderRadius: 1.25 } },
                    arrow: { sx: { color: '#FFFFFF', '&::before': { border: '1px solid #E1E8F0' } } }
                  }}
                >
                  <Box
                    onClick={(event) => { event.stopPropagation(); setViewTarget(row); }}
                    role="button" tabIndex={0} aria-label={t(`View ${row.title}, ${row.room}, ${start} to ${end}, ${t(row.status)}`)}
                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); setViewTarget(row); } }}
                    sx={{
                      position: 'absolute',
                      left: `calc(${(row.column / row.columns) * 100}% + 3px)`,
                      width: `calc(${100 / row.columns}% - 6px)`, top, height,
                      minWidth: 0, bgcolor: roomTint(accent, .105),
                      borderLeft: `4px solid ${accent}`, borderTop: '1px solid #E1EAF3',
                      borderRight: '1px solid #E1EAF3', borderBottom: '1px solid #E1EAF3',
                      borderRadius: '5px', px: .75, py: height < 26 ? .2 : .5,
                      overflow: 'hidden', cursor: 'pointer', zIndex: 2,
                      outline: navigation.bookingId === row.id ? '2px solid #2563EB' : 'none',
                      outlineOffset: navigation.bookingId === row.id ? 1 : 0,
                      boxShadow: '0 1px 3px rgba(31,69,112,.05)',
                      transition: 'background-color .13s ease, box-shadow .13s ease',
                      '&:hover': { bgcolor: roomTint(accent, .155), boxShadow: '0 4px 14px rgba(23,59,99,.17)', zIndex: 3 },
                      '&:focus-visible': { outline: '2px solid #1D6AD2', zIndex: 4 }
                    }}
                  >
                    <Stack direction="row" alignItems="center" justifyContent="space-between" gap={.35} sx={{ minWidth: 0 }}>
                      <Typography title={row.title} sx={{ minWidth: 0, fontSize: '.745rem', fontWeight: 850, lineHeight: 1.19, color: '#142C49', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.title}</Typography>
                      <Typography component="span" title={t(row.status)} sx={{ fontSize: '.58rem', lineHeight: 1.15, fontWeight: 800, color: style.text, whiteSpace: 'nowrap', flexShrink: 0 }}>{t(row.status.charAt(0) + row.status.slice(1).toLowerCase())}</Typography>
                    </Stack>
                    {height >= 32 && <Stack direction="row" alignItems="center" spacing={.25} sx={{ mt: .3, minWidth: 0 }}>
                      {height >= 55 && <AccessTimeRounded aria-hidden="true" sx={{ fontSize: 11, flexShrink: 0, color: '#5D7290' }} />}
                      <Typography sx={{ minWidth: 0, fontSize: '.665rem', lineHeight: 1.2, color: ROOM_META_COLOR, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{start} – {end}</Typography>
                    </Stack>}
                    {height >= 50 && <Stack direction="row" alignItems="center" spacing={.25} sx={{ mt: .25, minWidth: 0 }}>
                      {height >= 68 && <MeetingRoomOutlined aria-hidden="true" sx={{ fontSize: 11, flexShrink: 0, color: accent }} />}
                      <Typography title={row.room} sx={{ minWidth: 0, fontSize: '.7rem', lineHeight: 1.2, color: ROOM_TITLE_COLOR, fontWeight: 900, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.room}</Typography>
                    </Stack>}
                    {height >= 69 && <Stack direction="row" alignItems="center" spacing={.25} sx={{ mt: .25, minWidth: 0 }}>
                      <PersonOutlineRounded aria-hidden="true" sx={{ fontSize: 11, flexShrink: 0, color: '#72859F' }} />
                      <Typography title={row.user} sx={{ minWidth: 0, fontSize: '.635rem', lineHeight: 1.18, color: ROOM_META_COLOR, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.user}</Typography>
                    </Stack>}
                  </Box>
                </Tooltip>;
              })}
            </Box>;
          })}
        </Box>
      </Box>
    </MainCard>

    <BookingTimeNotice message={t(bookingTimeNotice)} onClose={() => setBookingTimeNotice('')} />
    <BookingDialog open={Boolean(createState)}
      onClose={() => setCreateState(null)}
      onSave={async (form) => { if (await addBooking(form)) setCreateState(null); }}
      rooms={rooms}
      defaultRoom={createState?.room || ''}
      defaultDate={createState?.date || ''}
      defaultStartTime={createState?.startTime || ''}
      defaultEndTime={createState?.endTime || ''}
    />
    <BookingDialog open={Boolean(editTarget)} onClose={() => setEditTarget(null)} booking={editTarget} rooms={rooms} onSave={async (form) => { if (await updateBooking(editTarget.id, form)) setEditTarget(null); }} />

    <Dialog
      open={Boolean(viewTarget)}
      onClose={() => setViewTarget(null)}
      fullWidth
      maxWidth="md"
      sx={{
        '& .MuiDialog-paper': {
          width: 'min(840px, calc(100vw - 32px))',
          maxWidth: 'none',
          m: 2
        }
      }}
    >
      <DialogTitle sx={{ fontSize: '.95rem', fontWeight: 800 }}>{t("Booking Details & Actions")}</DialogTitle>
      <DialogContent dividers>{viewTarget && <Stack spacing={.8}>
        {(!canManageBookings && (!isOwner(viewTarget) || isReadOnly)) && <Alert severity="info" sx={{ py: .15, fontSize: '.7rem' }}>{t(isReadOnly ? 'This account is read-only.' : 'This meeting belongs to another user. It is view-only.')}</Alert>}
        {t([
          ['Meeting', viewTarget.title], ['Booked By', viewTarget.user], ['Department', viewTarget.department],
          ['Room', viewTarget.room], ['Date', formatDate(viewTarget.date)], ['Time', viewTarget.time], ['People', viewTarget.participants]
        ].map(([label, value]) => <Stack key={label} direction="row" justifyContent="space-between" spacing={2}><Typography sx={{ fontSize: '.72rem', color: '#71849A' }}>{t(label)}</Typography><Typography sx={{ fontSize: '.72rem', color: '#314A65', fontWeight: 700, textAlign: 'right' }}>{value}</Typography></Stack>))}
        <Stack direction="row" justifyContent="space-between" alignItems="center"><Typography sx={{ fontSize: '.72rem', color: '#71849A' }}>{t("Status")}</Typography><StatusChip value={viewTarget.status} /></Stack>
        {viewTarget.status === BOOKING_STATUS.APPROVED && <Alert severity="info" sx={{ py: .15, fontSize: '.7rem' }}>{t("Approved bookings cannot be edited. Only Admin or Room Manager can cancel them.")}</Alert>}
        {(isOwner(viewTarget) || canManageBookings) && <BookingHistory bookingId={viewTarget.id} />}
        {viewTarget.rejectReason && <Stack direction="row" justifyContent="space-between" spacing={2}><Typography sx={{ fontSize: '.72rem', color: '#71849A' }}>{t(viewTarget.status === BOOKING_STATUS.CANCELLED ? 'Cancellation reason' : 'Reject reason')}</Typography><Typography sx={{ fontSize: '.72rem', color: '#B42318', fontWeight: 700, textAlign: 'right' }}>{systemNote(viewTarget.rejectReason)}</Typography></Stack>}
      </Stack>}</DialogContent>
      <DialogActions sx={{
        display: 'flex',
        flexWrap: 'nowrap',
        justifyContent: { xs: 'flex-start', md: 'flex-end' },
        alignItems: 'center',
        gap: .75,
        px: 2,
        py: 1.25,
        overflowX: 'auto',
        overflowY: 'hidden',
        '&::-webkit-scrollbar': { height: 6 },
        '&::-webkit-scrollbar-thumb': { backgroundColor: 'rgba(120, 139, 163, 0.35)', borderRadius: 999 }
      }}>
        <Button sx={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => setViewTarget(null)}>{t("Close")}</Button>
        {viewTarget && canEdit(viewTarget) && BOOKING_STATUS_GROUPS.EDITABLE.includes(viewTarget.status) && <Button sx={{ whiteSpace: 'nowrap', flexShrink: 0 }} startIcon={<EditOutlined />} variant="outlined" onClick={() => showEdit(viewTarget)}>{t("Edit")}</Button>}
        {viewTarget && canCancel(viewTarget) && BOOKING_STATUS_GROUPS.CANCELLABLE.includes(viewTarget.status) && <Button sx={{ whiteSpace: 'nowrap', flexShrink: 0 }} startIcon={<CancelOutlined />} color="warning" variant="outlined" onClick={() => showCancel(viewTarget)}>{t("Cancel")}</Button>}
        {viewTarget && canDelete(viewTarget) && <Button sx={{ whiteSpace: 'nowrap', flexShrink: 0 }} startIcon={<DeleteOutlineOutlined />} color="error" variant="outlined" onClick={() => { setDeleteTarget(viewTarget); setViewTarget(null); }}>{t("Delete")}</Button>}
        {canManageBookings && viewTarget?.status === BOOKING_STATUS.PENDING && <Button sx={{ whiteSpace: 'nowrap', flexShrink: 0 }} startIcon={<CloseOutlined />} color="error" variant="outlined" onClick={() => showReject(viewTarget)}>{t("Reject")}</Button>}
        {canManageBookings && viewTarget?.status === BOOKING_STATUS.PENDING && canApproveBooking(viewTarget, { isAdmin }) && <Button sx={{ whiteSpace: 'nowrap', flexShrink: 0 }} startIcon={<CheckOutlined />} color="success" variant="contained" onClick={async () => { if (await approveBooking(viewTarget.id)) setViewTarget(null); }}>{t("Approve")}</Button>}
      </DialogActions>
    </Dialog>

    <Dialog open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontSize: '.95rem', fontWeight: 800 }}>{t("Reject Booking")}</DialogTitle>
      <DialogContent><Typography sx={{ mb: 1, fontSize: '.72rem', color: '#61758B' }}>{rejectTarget ? `${rejectTarget.id} - ${rejectTarget.title}` : ''}</Typography><TextField autoFocus label={t("Reject reason")} multiline minRows={3} fullWidth value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} /></DialogContent>
      <DialogActions><Button onClick={() => setRejectTarget(null)}>{t("Cancel")}</Button><Button color="error" variant="contained" disabled={!rejectReason.trim()} onClick={async () => { if (await rejectBooking(rejectTarget.id, rejectReason)) { setRejectTarget(null); setRejectReason(''); } }}>{t("Reject")}</Button></DialogActions>
    </Dialog>

    <ConfirmDialog open={Boolean(cancelTarget)} title={t("Cancel Booking")} message={t(cancelTarget ? `Cancel ${cancelTarget.id} - ${cancelTarget.title}?` : '')} confirmText={t("Cancel Booking")} confirmColor="warning" onClose={() => setCancelTarget(null)} onConfirm={async () => { if (await cancelBooking(cancelTarget.id)) setCancelTarget(null); }} />
    <ConfirmDialog open={Boolean(deleteTarget)} title={t("Delete Booking")} message={t(deleteTarget ? `Permanently delete “${deleteTarget.title}” (${t(deleteTarget.status)}) on ${formatDate(deleteTarget.date)}? The booking and its history will be removed. This cannot be undone. No email will be sent.` : '')} confirmText={t("Delete")} onClose={() => setDeleteTarget(null)} onConfirm={async () => { if (await deleteBooking(deleteTarget.id)) setDeleteTarget(null); }} />
  </Box>;
}
