import { t, useLanguage, equipmentLabel, locationLabel, roomDescription } from '../i18n/language';
import { BOOKING_DEFAULTS } from '../constants/booking.js';
import TimeSelect from '../components/TimeSelect.jsx';
import { formatDate, formatTime } from '../utils/date.js';
import { BOOKING_STATUS_GROUPS, ROOM_STATUS } from '../constants/statuses.js';
import { ROOM_FILTER_DEFAULTS, ROOM_SLOT_DEFAULTS, ALL_FILTER_VALUE } from '../constants/rooms.js';
import { TABLE_PAGE_SIZES } from '../constants/ui.js';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import globalApi from '../routes/globalApi';
import { overlaps, minutesOf, BOOKING_LIMITS } from '../utils/bookingRules';
import { minimumStartTime, minimumEndTime, timeFromMinutes, nextBookingSlot, isBookableDate, bookingDateNotice, bookingStartNotice } from '../utils/bookingDate';
import { Alert, Box, Button, Chip, InputAdornment, MenuItem, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import GroupsOutlined from '@mui/icons-material/GroupsOutlined';
import MeetingRoomOutlined from '@mui/icons-material/MeetingRoomOutlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import FilterAltOffRounded from '@mui/icons-material/FilterAltOffRounded';
import { EquipmentPills } from '../components/EquipmentDisplay';
import PageHeader from '../components/PageHeader';
import FilterToolbar from '../components/FilterToolbar';
import DataTable from '../components/DataTable';
import BookingDialog from '../components/BookingDialog';
import BookingTimeNotice from '../components/BookingTimeNotice';
import { useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';

const card = { border: '1px solid #E4EBF4', borderRadius: 1.5, boxShadow: '0 8px 24px rgba(31,54,86,.045)' };

export default function RoomsPage() {
  useLanguage();
  const { canCreateBooking, isReadOnly } = useAuth();
  const navigate = useNavigate();
  const { rooms, equipment, addBooking } = useAppData();
  const [open, setOpen] = useState(false);
  const [defaultRoom, setDefaultRoom] = useState('');
  const [bookingDefaults, setBookingDefaults] = useState(null);
  const [availableDate, setAvailableDate] = useState('');
  const [startTime, setStartTime] = useState(ROOM_SLOT_DEFAULTS.startTime);
  const [endTime, setEndTime] = useState(ROOM_SLOT_DEFAULTS.endTime);
  const [appliedSlot, setAppliedSlot] = useState(null);
  const [slotLoading, setSlotLoading] = useState(false);
  const searchVersion = useRef(0);
  const [slotError, setSlotError] = useState('');
  const [bookingTimeNotice, setBookingTimeNotice] = useState('');
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState(ALL_FILTER_VALUE);
  const [status, setStatus] = useState(ROOM_STATUS.ACTIVE);
  const [deviceId, setDeviceId] = useState(ALL_FILTER_VALUE);
  const [minCapacity, setMinCapacity] = useState('');
  const defaults = ROOM_FILTER_DEFAULTS;
  const [applied, setApplied] = useState(defaults);
  const visible = useMemo(() => rooms.filter((room) => {
    const search = `${room.code} ${room.name} ${room.location} ${(room.equipmentIds || []).map((id) => equipment.find((x) => x.id === id)?.name || '').join(' ')}`.toLowerCase();
    const unavailable = appliedSlot && appliedSlot.rows.some((item) => BOOKING_STATUS_GROUPS.BLOCKING_ROOM.includes(item.status) && item.roomId === room.id && overlaps(minutesOf(appliedSlot.start), minutesOf(appliedSlot.end), minutesOf(formatTime(item.startAt)), minutesOf(formatTime(item.endAt))));
    return !unavailable && search.includes(applied.query.trim().toLowerCase()) && (applied.location === 'ALL' || room.location === applied.location) && (applied.status === 'ALL' || room.status === applied.status) && (applied.deviceId === 'ALL' || (room.equipmentIds || []).includes(applied.deviceId)) && (!applied.minCapacity || room.capacity >= Number(applied.minCapacity));
  }), [rooms, equipment, applied, appliedSlot]);
  const tableRows = useMemo(() => visible.map((room) => ({ ...room, equipmentCount: (room.equipmentIds || []).length })), [visible]);
  const allLocations = [...new Set(rooms.map((room) => room.location).filter(Boolean))].sort();
  const applyFilters = async () => {
    const requestId = ++searchVersion.current;
    if (availableDate) {
      const duration = minutesOf(endTime) - minutesOf(startTime);
      const dateNotice = bookingDateNotice(availableDate);
      if (dateNotice) { setBookingTimeNotice(dateNotice); return; }
      if (duration < BOOKING_LIMITS.minMinutes || duration > BOOKING_LIMITS.maxMinutes || startTime < BOOKING_LIMITS.start || endTime > BOOKING_LIMITS.end) {
        setSlotError('Choose a valid slot between 07:00 and 18:00, lasting 15 minutes to 11 hours.'); return;
      }
      const startNotice = bookingStartNotice(availableDate, startTime);
      if (startNotice) { setBookingTimeNotice(startNotice); return; }
      setSlotLoading(true); setSlotError(''); setAppliedSlot(null);
      try {
        const rows = await globalApi.bookings.occupied(availableDate);
        if (requestId === searchVersion.current) setAppliedSlot({ date: availableDate, start: startTime, end: endTime, rows: rows || [] });
      } catch (error) { if (requestId === searchVersion.current) setSlotError(error.message || 'Could not check availability.'); }
      finally { if (requestId === searchVersion.current) setSlotLoading(false); }
    } else { setAppliedSlot(null); setSlotError(''); }
    setApplied({ query, location, status, deviceId, minCapacity });
  };
  const changeAvailableDate = (event) => {
    const date = event.target.value;
    const notice = date ? bookingDateNotice(date) : '';
    if (notice) { setBookingTimeNotice(notice); return; }
    setAvailableDate(date);
    if (isBookableDate(date)) {
      const minStart = minimumStartTime(date);
      const nextStart = minStart > BOOKING_DEFAULTS.latestStartTime ? nextBookingSlot().startTime : minStart;
      if (startTime < nextStart) {
        setStartTime(nextStart);
        setEndTime(timeFromMinutes(Math.min(minutesOf(nextStart) + BOOKING_DEFAULTS.slotMinutes, minutesOf(BOOKING_LIMITS.end))));
      }
    }
  };
  const reset = () => { ++searchVersion.current; setSlotLoading(false); setAvailableDate(''); setStartTime(ROOM_SLOT_DEFAULTS.startTime); setEndTime(ROOM_SLOT_DEFAULTS.endTime); setAppliedSlot(null); setSlotError(''); setQuery(''); setLocation(ALL_FILTER_VALUE); setStatus(ROOM_STATUS.ACTIVE); setDeviceId(ALL_FILTER_VALUE); setMinCapacity(''); setApplied({ ...ROOM_FILTER_DEFAULTS }); };
  const startBooking = (roomId = '') => { setDefaultRoom(roomId); setBookingDefaults(appliedSlot); setOpen(true); };
  const saveBooking = async (form) => {
    const created = await addBooking(form);
    if (!created) return; // Stay in the dialog if the server rejected the request.
    setOpen(false);
    const params = new URLSearchParams({
      date: created.date || form.date,
      roomId: created.roomId || form.roomId,
      bookingId: String(created.id || '')
    });
    navigate(`/calendar?${params.toString()}`);
  };
  return <Box sx={{ p: { xs: .7, md: 1.2 } }}>
    <PageHeader title={t("Meeting Rooms")}
      actions={canCreateBooking && <Button variant="contained" onClick={() => startBooking()} startIcon={<AddRounded />}>{t("New booking")}</Button>} />
    <Stack direction="row" flexWrap="wrap" useFlexGap gap={1} sx={{ mb: 1.6 }}>
      <Chip icon={<MeetingRoomOutlined />} label={t(`${rooms.filter((r) => r.status === ROOM_STATUS.ACTIVE).length} active rooms`)} size="small" variant="outlined" />
      <Chip icon={<GroupsOutlined />} label={t(`${rooms.reduce((a, r) => a + (r.status === ROOM_STATUS.ACTIVE ? Number(r.capacity) : 0), 0)} seats`)} size="small" variant="outlined" />
    </Stack>
    <Paper sx={{ ...card, mb: 2, p: { xs: 1.45, md: 1.9 } }}>
      <FilterToolbar
        actions={<><Button startIcon={<SearchRounded />} variant="contained" size="small" disabled={slotLoading} onClick={applyFilters}>{t(slotLoading ? 'Checking...' : 'Search')}</Button><Button startIcon={<FilterAltOffRounded />} variant="outlined" size="small" onClick={reset}>{t("Reset")}</Button></>}
        summary={<Typography sx={{ color: '#7489A4', fontSize: '.73rem' }}>{t("Showing ")}<strong>{visible.length}</strong>{t(" of ")}{rooms.length}{t(" rooms")}</Typography>}>
        <TextField placeholder={t("Search rooms or equipment...")} size="small" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') applyFilters(); }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded sx={{ color: '#92A7BF', fontSize: 20 }} /></InputAdornment> }} />
        <TextField select label={t("Floor / location")} size="small" value={location} onChange={(e) => setLocation(e.target.value)}><MenuItem value="ALL">{t("All locations")}</MenuItem>{allLocations.map((v) => <MenuItem key={v} value={v}>{locationLabel(v)}</MenuItem>)}</TextField>
        <TextField select label={t("Equipment")} size="small" value={deviceId} onChange={(e) => setDeviceId(e.target.value)}><MenuItem value="ALL">{t("Any equipment")}</MenuItem>{t(equipment.filter((x) => x.status !== 'INACTIVE').map((v) => <MenuItem value={v.id} key={v.id}>{equipmentLabel(v.name)}</MenuItem>))}</TextField>
        <TextField select label={t("Status")} size="small" value={status} onChange={(e) => setStatus(e.target.value)}><MenuItem value="ALL">{t("All statuses")}</MenuItem><MenuItem value="ACTIVE">{t("Active / bookable")}</MenuItem><MenuItem value="MAINTENANCE">{t("Maintenance")}</MenuItem><MenuItem value="DISABLED">{t("Disabled")}</MenuItem></TextField>
        <TextField label={t("Free on date (optional)")} type="date" size="small" value={availableDate} onChange={changeAvailableDate} InputLabelProps={{ shrink: true }}  />
        {availableDate && <><TimeSelect label={t("From")} size="small" value={startTime} onChange={(e) => { const value = e.target.value; const notice = bookingStartNotice(availableDate, value); if (notice) { setBookingTimeNotice(notice); return; } setStartTime(value); if (endTime <= value) setEndTime(timeFromMinutes(Math.min(minutesOf(value) + BOOKING_DEFAULTS.slotMinutes, minutesOf(BOOKING_LIMITS.end)))); }} min={BOOKING_LIMITS.start} max={BOOKING_DEFAULTS.latestStartTime} preserveCurrentValue={false} /><TimeSelect label={t("To")} size="small" value={endTime} onChange={(e) => setEndTime(e.target.value)} min={minimumEndTime(startTime)} preserveCurrentValue={false} /></>}
        <TextField label={t("Min. seats")} size="small" type="number" value={minCapacity} onChange={(e) => setMinCapacity(e.target.value)} inputProps={{ min: 1, step: 1 }} sx={{ maxWidth: { md: 135 } }} />
      </FilterToolbar>
    </Paper>
    {slotError && <Alert severity="error" sx={{ mb: 1.5 }}>{t(slotError)}</Alert>}
    {appliedSlot && <Alert severity="info" sx={{ mb: 1.5 }}>{t("Only rooms without approved meetings on ")}{formatDate(appliedSlot.date)}, {appliedSlot.start}–{appliedSlot.end}{t(" are shown. Pending requests may still be awaiting approval.")}</Alert>}
    <Paper sx={{ ...card, overflow: 'hidden' }}>
      <Box sx={{ px: 2, py: 1.4, borderBottom: '1px solid #E7ECF4' }}>
        <Typography sx={{ fontSize: '.9rem', fontWeight: 850, color: '#17345A' }}>{t("Meeting room list")}</Typography>
        <Typography sx={{ fontSize: '.72rem', color: '#7A8CA5', mt: .3 }}>{t("Booking requests require approval.")}</Typography>
      </Box>
      <DataTable
        rows={tableRows}
        searchable={false}
        getKey={(room) => room.id}
        initialPageSize={10}
        pageSizeOptions={TABLE_PAGE_SIZES}
        columns={[
          {
            key: 'name', label: 'Room name',
            render: (room) => <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 150 }}>
              <Box sx={{ width: 32, height: 32, flexShrink: 0, borderRadius: 1.25, bgcolor: '#EEF5FF', display: 'grid', placeItems: 'center' }}>
                <MeetingRoomOutlined sx={{ fontSize: 20, color: '#3275CC' }} />
              </Box>
              <Typography sx={{ fontWeight: 800, fontSize: '.77rem', color: '#17365D' }}>{room.name}</Typography>
            </Stack>
          },
          { key: 'location', label: 'Floor / location', render: (room) => <Typography sx={{ fontSize: '.74rem', color: '#526C87' }}>{locationLabel(room.location) || '—'}</Typography> },
          { key: 'capacity', label: 'Seats', align: 'center', render: (room) => <Chip size="small" icon={<GroupsOutlined />} label={room.capacity} variant="outlined" sx={{ fontWeight: 750, bgcolor: '#F7FAFF', borderColor: '#E3EBF7' }} /> },
          {
            key: 'equipmentCount', label: 'Equipment', sortable: true,
            render: (room) => <Box sx={{ minWidth: 170, maxWidth: 310 }}>
              <EquipmentPills ids={room.equipmentIds || []} equipment={equipment} limit={3} small roomName={room.name} />
            </Box>
          },
          {
            key: 'status', label: appliedSlot ? 'Room / time status' : 'Room status',
            render: (room) => <Chip size="small" variant="outlined"
              label={t(room.status === ROOM_STATUS.ACTIVE ? (appliedSlot ? 'Free for selected time' : 'Active') : room.status === ROOM_STATUS.MAINTENANCE ? 'Maintenance' : 'Disabled')}
              sx={{ height: 26, fontSize: '.69rem', fontWeight: 750,
                bgcolor: room.status === ROOM_STATUS.ACTIVE ? '#EAF8F1' : '#FFFAEC',
                borderColor: room.status === ROOM_STATUS.ACTIVE ? '#BCEAD5' : '#F3DBAB',
                color: room.status === ROOM_STATUS.ACTIVE ? '#047857' : '#99631C' }} />
          },
          {
            key: 'description', label: 'Description', sortable: false,
            render: (room) => <Tooltip title={roomDescription(room.description, room.name) || t('No description')} arrow>
              <Typography noWrap sx={{ maxWidth: 180, color: '#72869B', fontSize: '.73rem' }}>{roomDescription(room.description, room.name) || '—'}</Typography>
            </Tooltip>
          },
          {
            key: 'actions', label: 'Action', align: 'center', sortable: false,
            render: (room) => canCreateBooking
              ? <Button size="small" variant="contained" disabled={room.status !== ROOM_STATUS.ACTIVE} onClick={() => startBooking(room.id)} sx={{ minWidth: 108, textTransform: 'none', fontWeight: 750 }}>{t("Book room")}</Button>
              : <Typography sx={{ color: '#8294A8', fontSize: '.72rem' }}>{t(isReadOnly ? 'View only' : 'Unavailable')}</Typography>
          }
        ]}
      />
    </Paper>
    {!visible.length && <Alert severity="info" sx={{ mt: 1.5 }}>{t("No meeting rooms match your filters. Change the search criteria or select Reset.")}</Alert>}
    <BookingTimeNotice message={t(bookingTimeNotice)} onClose={() => setBookingTimeNotice('')} />
    <BookingDialog open={open} onClose={() => setOpen(false)} onSave={saveBooking} rooms={rooms} defaultRoom={defaultRoom} defaultDate={bookingDefaults?.date} defaultStartTime={bookingDefaults?.start} defaultEndTime={bookingDefaults?.end} />
  </Box>;
}
