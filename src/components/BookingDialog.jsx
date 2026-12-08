import { t, useLanguage, locationLabel } from '../i18n/language';
import TimeSelect from './TimeSelect.jsx';
import { formatTime } from '../utils/date.js';
import { BOOKING_DEFAULTS } from '../constants/booking.js';
import { BOOKING_STATUS, BOOKING_STATUS_GROUPS, ROOM_STATUS } from '../constants/statuses.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import globalApi from '../routes/globalApi';
import { BOOKING_LIMITS, minutesOf, overlaps } from '../utils/bookingRules';
import { bookingDateBounds, firstSelectableBookingDate, isBookableDate, isFutureBookingStart, minimumStartTime, minimumEndTime, nextBookingSlot, timeFromMinutes, bookingDateNotice, bookingStartNotice } from '../utils/bookingDate.js';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import bookingBackground from '../assets/booking-background.png';
import { useAuth } from '../context/AuthContext';
import { useAppData } from '../context/AppDataContext';
import { EquipmentPills } from './EquipmentDisplay';
import ConfirmDialog from './ConfirmDialog';
import BookingTimeNotice from './BookingTimeNotice';

const BUSINESS_START = BOOKING_LIMITS.start;
const BUSINESS_END = BOOKING_LIMITS.end;
const defaultForm = () => ({ title: '', roomId: '', ...nextBookingSlot(), participants: BOOKING_DEFAULTS.participants, note: '' });

export default function BookingDialog({
  open,
  onClose,
  onSave,
  rooms = [],
  booking = null,
  defaultRoom = '',
  defaultDate = '',
  defaultStartTime = '',
  defaultEndTime = ''
}) {
  const language = useLanguage();
  const { user: sessionUser } = useAuth();
  const { equipment } = useAppData();
  const [availability, setAvailability] = useState({ date: '', rows: [], loading: false, error: '' });
  const [form, setForm] = useState(defaultForm);
  const originalFormRef = useRef(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmPendingOverlap, setConfirmPendingOverlap] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dateTouched, setDateTouched] = useState(false);
  const [bookingTimeNotice, setBookingTimeNotice] = useState('');
  const activeRooms = useMemo(() => rooms.filter((room) => room.status === ROOM_STATUS.ACTIVE), [rooms]);
  const activeRoomKeys = activeRooms.map((room) => room.id).join('|');
  const selectedRoom = activeRooms.find((room) => room.id === form.roomId);
  const bookedByName = booking?.user || sessionUser?.fullName || sessionUser?.name || '';
  const bookedByAccount = booking?.account || sessionUser?.domainAccount || sessionUser?.username || '';
  const bookedByEmail = booking?.email || sessionUser?.email || '';

  useEffect(() => {
    if (!open) return;
    setSaving(false);
    setConfirmDiscard(false);
    setConfirmPendingOverlap(false);
    setDateTouched(false);
    setBookingTimeNotice('');
    const [bookingStart = BOOKING_DEFAULTS.startTime, bookingEnd = BOOKING_DEFAULTS.endTime] = String(booking?.time || '').split(' - ');
    // Never carry a historic calendar date or time into a new booking.
    const suggested = nextBookingSlot();
    const safeDefault = !booking && isFutureBookingStart(defaultDate, defaultStartTime)
      ? { date: defaultDate, startTime: defaultStartTime, endTime: defaultEndTime || suggested.endTime }
      : suggested;
    const startingForm = booking ? {
      title: booking.title || '', roomId: activeRooms.find((room) => room.id === booking.roomId || room.name === booking.room)?.id || '', date: booking.date || '', startTime: bookingStart, endTime: bookingEnd,
      participants: booking.participants || 1, note: booking.note || ''
    } : {
      ...defaultForm(),
      roomId: activeRooms.find((room) => room.id === defaultRoom || room.name === defaultRoom)?.id || activeRooms[0]?.id || '',
      ...safeDefault
    };
    originalFormRef.current = JSON.stringify(startingForm);
    setForm(startingForm);
  }, [open, booking?.id, defaultRoom, defaultDate, defaultStartTime, defaultEndTime, activeRoomKeys]);

  const requestClose = () => {
    if (saving) return;
    if (JSON.stringify(form) !== originalFormRef.current) setConfirmDiscard(true);
    else onClose();
  };

  useEffect(() => {
    if (!open || !form.date) return undefined;
    let active = true;
    setAvailability({ date: form.date, rows: [], loading: true, error: '' });
    globalApi.bookings.occupied(form.date, booking?.id || '').then((rows) => {
      if (active) setAvailability({ date: form.date, rows: rows || [], loading: false, error: '' });
    }).catch((error) => {
      if (active) setAvailability({ date: form.date, rows: [], loading: false, error: error.message || 'Unable to check room schedule.' });
    });
    return () => { active = false; };
  }, [open, form.date, booking?.id]);

  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const changeDate = (event) => {
    const date = event.target.value;
    setDateTouched(true);
    // Keep dates clickable: show a friendly popup instead of native disabled days or an inline error.
    const notice = date ? bookingDateNotice(date) : '';
    if (notice) { setBookingTimeNotice(notice); return; }
    const suggested = nextBookingSlot();
    setForm((current) => {
      if (!isBookableDate(date)) return { ...current, date };
      const earliest = minimumStartTime(date);
      const startTime = date === suggested.date && current.startTime < earliest ? suggested.startTime :
        current.startTime < earliest ? earliest : current.startTime;
      const safeStart = startTime > BOOKING_DEFAULTS.latestStartTime ? BOOKING_DEFAULTS.startTime : startTime;
      const endTime = current.endTime <= safeStart ? timeFromMinutes(Math.min(minutesOf(safeStart) + BOOKING_DEFAULTS.slotMinutes, minutesOf(BUSINESS_END))) : current.endTime;
      return { ...current, date, startTime: safeStart, endTime };
    });
  };
  const changeStart = (event) => {
    const startTime = event.target.value;
    const notice = bookingStartNotice(form.date, startTime);
    if (notice) { setBookingTimeNotice(notice); return; }
    setForm((current) => ({
      ...current, startTime,
      endTime: current.endTime <= startTime
        ? timeFromMinutes(Math.min(minutesOf(startTime) + BOOKING_DEFAULTS.slotMinutes, minutesOf(BUSINESS_END)))
        : current.endTime
    }));
  };
  const people = Number(form.participants);
  const timeValid = form.startTime && form.endTime && form.startTime < form.endTime;
  const businessHoursValid = form.startTime >= BUSINESS_START && form.endTime <= BUSINESS_END;
  const sundaySelected = Boolean(form.date) && new Date(`${form.date}T00:00:00`).getDay() === 0;
  const capacityValid = !selectedRoom || (people > 0 && Number.isInteger(people) && people <= selectedRoom.capacity);
  const { max: maxDate } = bookingDateBounds();
  const minDate = booking ? bookingDateBounds().min : firstSelectableBookingDate();
  const dateValid = isBookableDate(form.date) && (Boolean(booking) || form.date >= minDate);
  const durationMinutes = minutesOf(form.endTime) - minutesOf(form.startTime);
  const durationValid = timeValid && durationMinutes >= BOOKING_LIMITS.minMinutes && durationMinutes <= BOOKING_LIMITS.maxMinutes;
  const futureValid = isFutureBookingStart(form.date, form.startTime);
  // Show all business-hour choices; clicking a past start time explains why it cannot be booked.
  const minStartTime = BUSINESS_START;
  const minEndTime = form.startTime ? minimumEndTime(form.startTime) : BOOKING_DEFAULTS.earliestEndTime;
  const roomSlots = availability.date === form.date ? availability.rows.filter((row) => row.roomId === form.roomId) : [];
  const busyBookings = roomSlots.filter((row) => BOOKING_STATUS_GROUPS.BLOCKING_ROOM.includes(row.status));
  const conflictingSlot = (row) => timeValid && row.roomId === form.roomId && overlaps(
    minutesOf(form.startTime), minutesOf(form.endTime),
    minutesOf(formatTime(row.startAt)), minutesOf(formatTime(row.endAt))
  );
  const approvedConflicts = busyBookings.filter(conflictingSlot);
  const roomConflict = approvedConflicts.length > 0;
  const competingPending = roomSlots.filter((row) =>
    row.status === BOOKING_STATUS.PENDING && conflictingSlot(row)
  );
  const slotText = (row) => `${formatTime(row.startAt)}–${formatTime(row.endAt)}`;
  const roomHasSelectedOverlap = roomSlots.some(conflictingSlot);
  const pendingTimeRanges = competingPending.map(slotText).join(', ');
  const approvedTimeRanges = approvedConflicts.map(slotText).join(', ');
  const selectedTimeRange = timeValid ? `${form.startTime}–${form.endTime}` : '';
  const valid = (!booking || booking.status === BOOKING_STATUS.PENDING) && form.title.trim() && selectedRoom && dateValid && futureValid && timeValid && durationValid &&
    businessHoursValid && !sundaySelected && people > 0 && capacityValid && !roomConflict &&
    availability.date === form.date && !availability.loading;
  const saveBooking = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try { await onSave(form); } finally { setSaving(false); }
  };
  const submit = () => {
    if (!valid || saving) return;
    if (competingPending.length) { setConfirmPendingOverlap(true); return; }
    return saveBooking();
  };

  return <><Dialog open={open} onClose={requestClose} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: 1.5, overflow: 'hidden' } }}>
    <Box sx={{ backgroundImage: `linear-gradient(90deg,rgba(255,255,255,.94),rgba(255,255,255,.72)),url(${bookingBackground})`, backgroundSize: 'cover', backgroundPosition: 'center', borderBottom: '1px solid #E3EAF1' }}>
      <DialogTitle sx={{ pb: .4, fontSize: '1.1rem', fontWeight: 850, color: '#173B63' }}>{t(booking ? 'Edit Meeting Booking' : 'New Meeting Room Booking')}</DialogTitle>
      <Typography sx={{ px: 3, pb: 1.4, fontSize: '.68rem', color: '#61758B' }}>{t(booking ? 'Only pending booking requests can be edited.' : 'Create a request and send it to Admin for approval.')}</Typography>
    </Box>
    <DialogContent dividers>
      <Stack spacing={1.5} sx={{ pt: .4 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.1}>
          <TextField label={t("Booked by")} size="small" fullWidth value={bookedByName} InputProps={{ readOnly: true }} />
          <TextField label={t("Domain / account")} size="small" fullWidth value={bookedByAccount || bookedByEmail} InputProps={{ readOnly: true }} />
        </Stack>
        <Typography sx={{ mt: -1, fontSize: '.64rem', color: '#71849A' }}>{t("The booking owner is taken from the authenticated account and cannot be edited.")}</Typography>
        <TextField label={t("Meeting title")} size="small" fullWidth value={form.title} onChange={change('title')} />
        <TextField label={t("Meeting room")} select size="small" fullWidth value={form.roomId} onChange={change('roomId')}>{activeRooms.map((room) => <MenuItem key={room.id} value={room.id}>{room.name} · {room.capacity}{t(" seats · ")}{locationLabel(room.location)}</MenuItem>)}</TextField>
        <Box sx={{ borderRadius: 1.5, p: 1.6, bgcolor: '#F5F8FE', border: '1px solid #E1EAF6' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1} sx={{ mb: 1 }}><Typography sx={{ fontWeight: 800, fontSize: '.75rem', color: '#224A78' }}>{t("Equipment in this room")}</Typography><Typography sx={{ fontSize: '.69rem', color: '#8296B0' }}>{t(selectedRoom ? `${selectedRoom.capacity} seats` : 'Choose a room')}</Typography></Stack>
          <EquipmentPills ids={selectedRoom?.equipmentIds} equipment={equipment} limit={0} emptyLabel={selectedRoom ? 'No equipment assigned to this room' : 'Select a meeting room to see its equipment'} />
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.1}>
          <TextField label={t("Date")} type="date" size="small" fullWidth value={form.date} onChange={changeDate} InputLabelProps={{ shrink: true }} error={dateTouched && !dateValid} helperText={t(dateTouched && !dateValid ? (sundaySelected ? 'Sunday is not available for booking.' : `Choose a date from ${minDate} to ${maxDate}.`) : '')} />
          <TimeSelect label={t("Start time")} size="small" fullWidth value={form.startTime} onChange={changeStart} min={minStartTime} max={BOOKING_DEFAULTS.latestStartTime} preserveCurrentValue={Boolean(booking)} />
          <TimeSelect label={t("End time")} size="small" fullWidth value={form.endTime} onChange={change('endTime')} min={minEndTime} max={BUSINESS_END} preserveCurrentValue={Boolean(booking)} />
        </Stack>
        <TextField label={t("Participants")} type="number" size="small" fullWidth value={form.participants} onChange={change('participants')} error={!capacityValid} helperText={t(!capacityValid ? `Room capacity is ${selectedRoom?.capacity || 0} people.` : selectedRoom ? `Capacity: ${selectedRoom.capacity} people` : '')} inputProps={{ min: 1, max: selectedRoom?.capacity }} />
        {!timeValid && form.startTime && form.endTime && <Typography sx={{ fontSize: '.68rem', color: '#D32F2F' }}>{t("End time must be later than start time.")}</Typography>}
        {timeValid && !businessHoursValid && <Typography sx={{ fontSize: '.72rem', color: '#D32F2F' }}>{t("Bookings are allowed only from 07:00 to 18:00.")}</Typography>}
        {timeValid && !durationValid && <Alert severity="warning" sx={{ py: .2 }}>{t("Duration must be between 15 minutes and 11 hours (full working day).")}</Alert>}
        {dateValid && !futureValid && <Alert severity="warning" sx={{ py: .2 }}>{t("Choose a future start time.")}</Alert>}
        {roomConflict && <Alert severity="error" sx={{ py: .4 }}>
          <Stack spacing={.5}>
            <Typography sx={{ fontSize: '.8rem', fontWeight: 800 }}>{t("This room is already booked")}</Typography>
            <Typography sx={{ fontSize: '.76rem' }}><strong>{t("Booked time:")}</strong> {approvedTimeRanges}</Typography>
            <Typography sx={{ fontSize: '.76rem' }}><strong>{t("Your time:")}</strong> {selectedTimeRange}</Typography>
            <Typography sx={{ fontSize: '.76rem' }}>{t("You cannot book an overlapping time. Please choose another time or room.")}</Typography>
          </Stack>
        </Alert>}
        {competingPending.length > 0 && !roomConflict && <Alert severity="warning" sx={{ py: .4 }}>
          <Stack spacing={.5}>
            <Typography sx={{ fontSize: '.8rem', fontWeight: 800 }}>{t("Another request is waiting for approval")}</Typography>
            <Typography sx={{ fontSize: '.76rem' }}><strong>{t("Requested time:")}</strong> {pendingTimeRanges}</Typography>
            <Typography sx={{ fontSize: '.76rem' }}>{t("You can still request this time. The Admin or room manager can approve only one overlapping request.")}</Typography>
          </Stack>
        </Alert>}
        {availability.loading && availability.date === form.date && <Typography variant="caption" color="text.secondary">{t("Checking room availability...")}</Typography>}
        {availability.error && availability.date === form.date && <Alert severity="warning" sx={{ py: .2 }}>{t("Live availability could not be checked. The server will check when you submit.")}</Alert>}
        {roomSlots.length > 0 && !availability.loading && <Box sx={{ p: 1.5, bgcolor: '#F7F9FC', borderRadius: '5px', border: '1px solid #E2E9F1' }}>
          <Typography sx={{ fontSize: '.82rem', fontWeight: 800, color: '#224A78' }}>{t("Room bookings on ")}{dayjs(form.date).locale(language).format(language === 'vi' ? 'DD/MM/YYYY' : 'DD MMM YYYY')}
          </Typography>
          <Typography sx={{ mt: .35, fontSize: '.76rem', color: '#607890' }}>{t("The following times are already booked or waiting for approval.")}</Typography>
          <Stack spacing={1} sx={{ mt: 1.25 }}>
            {roomSlots.map((row, i) => {
              const pending = row.status === BOOKING_STATUS.PENDING;
              const overlapsSelectedTime = conflictingSlot(row);
              return <Box key={`${row.roomId}-${row.startAt}-${i}`} sx={{ pl: 1.25, py: .3, borderLeft: `3px solid ${pending ? '#D18B15' : '#268065'}` }}>
                <Typography sx={{ fontSize: '.79rem', color: '#244567', fontWeight: 750 }}>{slotText(row)}</Typography>
                <Typography sx={{ mt: .2, fontSize: '.76rem', fontWeight: 650, color: pending ? '#91610B' : '#24724F' }}>
                  {t(pending ? 'Waiting for approval — not confirmed yet' : 'Already booked — confirmed')}
                </Typography>
                {overlapsSelectedTime && <Typography sx={{ mt: .3, fontSize: '.75rem', lineHeight: 1.5, color: pending ? '#805A18' : '#B42318' }}>
                  {t(pending
                    ? 'This overlaps with your chosen time. You can still send a request, but only one can be approved.'
                    : 'This overlaps with your chosen time. Please choose another time or room.')}
                </Typography>}
              </Box>;
            })}
          </Stack>
          {timeValid && !roomHasSelectedOverlap && <Typography sx={{ mt: 1.25, fontSize: '.76rem', fontWeight: 600, color: '#277251' }}>{t("Your selected time does not overlap with any of these bookings.")}</Typography>}
        </Box>}
        <TextField label={t("Purpose / Note")} size="small" multiline minRows={3} fullWidth value={form.note} onChange={change('note')} />
      </Stack>
    </DialogContent>
    <DialogActions sx={{ px: 2.4, py: 1.4 }}><Button disabled={saving} onClick={requestClose}>{t("Cancel")}</Button><Button disabled={!valid || saving} variant="contained" onClick={submit}>{t(saving ? 'Saving...' : (booking ? 'Save Changes' : 'Submit Booking'))}</Button></DialogActions>
  </Dialog>
  <BookingTimeNotice message={t(bookingTimeNotice)} onClose={() => setBookingTimeNotice('')} />
  <ConfirmDialog open={confirmPendingOverlap} title={t("Another request is waiting for approval")}
    content={<Stack spacing={1.3}>
      <Box sx={{ px: 1.35, py: 1.1, bgcolor: '#F4F7FB', border: '1px solid #E3EAF3', borderRadius: '5px' }}>
        <Typography sx={{ fontSize: '.73rem', color: '#61758B' }}>{t("Existing request for this room")}</Typography>
        <Typography sx={{ mt: .2, fontSize: '.88rem', fontWeight: 800, color: '#224A78' }}>{pendingTimeRanges}</Typography>
        <Typography sx={{ mt: .25, fontSize: '.74rem', color: '#99610A' }}>{t("Waiting for approval")}</Typography>
      </Box>
      <Box>
        <Typography sx={{ fontSize: '.8rem', fontWeight: 800, color: '#243C57' }}>{t("1. You can still send your request")}</Typography>
        <Typography sx={{ mt: .25, fontSize: '.78rem', lineHeight: 1.55, color: '#536B82' }}>{t("Your selected time is ")}{selectedTimeRange}{t(". Your request will also wait for approval.")}</Typography>
      </Box>
      <Box>
        <Typography sx={{ fontSize: '.8rem', fontWeight: 800, color: '#243C57' }}>{t("2. Only one request can be approved")}</Typography>
        <Typography sx={{ mt: .25, fontSize: '.78rem', lineHeight: 1.55, color: '#536B82' }}>{t("The Admin or room manager will choose one. If another overlapping request is approved, yours will be rejected.")}</Typography>
      </Box>
      <Typography sx={{ pt: .2, fontSize: '.82rem', fontWeight: 750, color: '#243C57' }}>{t("Do you want to submit your request?")}</Typography>
    </Stack>}
    confirmText={t("Submit My Request")} confirmColor="warning"
    onClose={() => setConfirmPendingOverlap(false)}
    onConfirm={() => { setConfirmPendingOverlap(false); saveBooking(); }} />
  <ConfirmDialog open={confirmDiscard} title={t("Discard changes?")} message={t("Any changes to this booking form will be lost.")} confirmText={t("Discard changes")} confirmColor="warning" onClose={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); onClose(); }} />
  </>;
}
