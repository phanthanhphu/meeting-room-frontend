import { getLanguage, rememberApiMessage } from '../i18n/language';
import { AUTH_STORAGE_KEYS } from '../constants/ui.js';
import { RUNTIME_NETWORK } from '../config/network.js';

export const API_BASE_URL = RUNTIME_NETWORK.apiBaseUrl;
export const APP_EVENT_WS_URL = RUNTIME_NETWORK.appEventWsUrl;
const TOKEN_KEY = AUTH_STORAGE_KEYS.token;

export const authStorage = {
  getToken: () => localStorage.getItem(TOKEN_KEY),
  setToken: (token) => token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY),
  clear: () => localStorage.removeItem(TOKEN_KEY)
};

export async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Accept-Language')) headers.set('Accept-Language', getLanguage());
  if (options.body !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = authStorage.getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response;
  try { response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers }); }
  catch (error) { if (error?.name === 'AbortError') throw error; throw new Error('Unable to connect to the server.', { cause: error }); }
  if (response.status === 401) {
    authStorage.clear();
    window.dispatchEvent(new CustomEvent('meeting-room:unauthorized'));
  }

  if (!response.ok) {
    let payload = null;
    try { payload = await response.json(); } catch { /* no json body */ }
    const joinMessage = (message, details) => `${message}${Array.isArray(details) && details.length ? `: ${details.join('; ')}` : ''}`;
    const fallback = `Request failed (${response.status})`;
    const canonical = joinMessage(payload?.messageEn || payload?.message || fallback, payload?.detailsEn || payload?.details);
    if (typeof payload?.messageVi === 'string') {
      rememberApiMessage(canonical, joinMessage(payload.messageVi, payload.detailsVi || payload.details));
    }
    const error = new Error(canonical);
    error.status = response.status;
    error.code = payload?.code || 'HTTP_ERROR';
    error.details = payload?.details || [];
    throw error;
  }

  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

const jsonBody = (value) => JSON.stringify(value);

export const globalApi = {
  auth: {
    login: (identifier, password, loginType = 'DOMAIN') => request('/api/auth/login', { method: 'POST', body: jsonBody({ loginType, identifier, username: identifier, password }) }),
    me: () => request('/api/auth/me'),
    wsTicket: () => request('/api/auth/ws-ticket', { method: 'POST' })
  },
  rooms: {
    list: () => request('/api/rooms'),
    create: (payload) => request('/api/rooms', { method: 'POST', body: jsonBody(payload) }),
    update: (id, payload) => request(`/api/rooms/${id}`, { method: 'PUT', body: jsonBody(payload) }),
    delete: (id) => request(`/api/rooms/${id}`, { method: 'DELETE' })
  },
  equipment: {
    list: () => request('/api/equipment'),
    create: (payload) => request('/api/equipment', { method: 'POST', body: jsonBody(payload) }),
    update: (id, payload) => request(`/api/equipment/${id}`, { method: 'PUT', body: jsonBody(payload) }),
    delete: (id) => request(`/api/equipment/${id}`, { method: 'DELETE' })
  },
  bookings: {
    mine: () => request('/api/bookings/mine'),
    get: (id) => request(`/api/bookings/${id}`),
    calendar: (from, to) => request(`/api/bookings/calendar/range?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    occupied: (date, excludeId = '') => request(`/api/bookings/occupied?date=${encodeURIComponent(date)}${excludeId ? `&excludeId=${encodeURIComponent(excludeId)}` : ''}`),
    create: (payload) => request('/api/bookings', { method: 'POST', body: jsonBody(payload) }),
    update: (id, payload) => request(`/api/bookings/${id}`, { method: 'PUT', body: jsonBody(payload) }),
    cancel: (id) => request(`/api/bookings/${id}/cancel`, { method: 'PATCH' }),
    delete: (id) => request(`/api/bookings/${id}`, { method: 'DELETE' }),
    history: (id) => request(`/api/bookings/${id}/history`)
  },
  admin: {
    bookings: {
      all: () => request('/api/admin/bookings'),
      pending: () => request('/api/admin/bookings/pending'),
      approve: (id) => request(`/api/admin/bookings/${id}/approve`, { method: 'PATCH' }),
      reject: (id, reason) => request(`/api/admin/bookings/${id}/reject`, { method: 'PATCH', body: jsonBody({ reason }) }),
      cancel: (id) => request(`/api/admin/bookings/${id}/cancel`, { method: 'PATCH' }),
      delete: (id) => request(`/api/admin/bookings/${id}`, { method: 'DELETE' }),
      report: ({ from = '', to = '', roomId = '', userId = '', status = '' } = {}) => {
        const params = new URLSearchParams();
        if (from) params.set('from', from);
        if (to) params.set('to', to);
        if (roomId) params.set('roomId', roomId);
        if (userId) params.set('userId', userId);
        if (status) params.set('status', status);
        return request(`/api/admin/bookings/report?${params.toString()}`);
      }
    },
    users: {
      list: () => request('/api/admin/users'),
      create: (payload) => request('/api/admin/users', { method: 'POST', body: jsonBody(payload) }),
      update: (id, payload) => request(`/api/admin/users/${id}`, { method: 'PUT', body: jsonBody(payload) }),
      setEnabled: (id, enabled) => request(`/api/admin/users/${id}/enabled`, { method: 'PATCH', body: jsonBody({ enabled }) }),
      resetPassword: (id) => request(`/api/admin/users/${id}/reset-password`, { method: 'POST' }),
      delete: (id) => request(`/api/admin/users/${id}`, { method: 'DELETE' })
    }
  },
  notifications: {
    list: () => request('/api/notifications'),
    unreadCount: () => request('/api/notifications/unread-count'),
    markRead: (id) => request(`/api/notifications/${id}/read`, { method: 'PATCH' }),
    markAllRead: () => request('/api/notifications/read-all', { method: 'PATCH' })
  },
  dashboard: {
    summary: () => request('/api/dashboard/summary')
  }
};

export default globalApi;
