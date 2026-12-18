import { useSyncExternalStore } from 'react';
import vi from './vi.json';

const STORAGE_KEY = 'meeting-room.language';
function readLanguage() {
  try { return localStorage.getItem(STORAGE_KEY) === 'vi' ? 'vi' : 'en'; }
  catch { return 'en'; }
}
let language = readLanguage();
const listeners = new Set();
function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
export function getLanguage() { return language; }
export function useLanguage() { return useSyncExternalStore(subscribe, getLanguage, () => 'en'); }
function applyLanguage(next) {
  if (next !== 'en' && next !== 'vi') return;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
    document.title = next === 'vi' ? 'Hệ thống đặt phòng họp' : 'Meeting Room Booking System';
  }
  if (language === next) return;
  language = next;
  listeners.forEach(listener => listener());
}
export function setLanguage(next) {
  if (next !== 'en' && next !== 'vi') return;
  try { localStorage.setItem(STORAGE_KEY, next); } catch { /* private mode */ }
  applyLanguage(next);
}
if (typeof window !== 'undefined') {
  document.documentElement.lang = language;
  document.title = language === 'vi' ? 'Hệ thống đặt phòng họp' : 'Meeting Room Booking System';
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY || event.key === null) applyLanguage(readLanguage());
  });
}
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const templates = Object.entries(vi).filter(([key]) => /\{\d+\}/.test(key)).sort(([a], [b]) => b.replace(/\{\d+\}/g, '').length - a.replace(/\{\d+\}/g, '').length).map(([key, translated]) => {
  const indices = [];
  const pattern = key.split(/(\{\d+\})/g).map(part => {
    if (/^\{\d+\}$/.test(part)) { indices.push(Number(part.slice(1, -1))); return '([\\s\\S]*?)'; }
    return escapeRegex(part);
  }).join('');
  return { key, pattern: new RegExp(`^${pattern}$`), indices, translated };
});
// Translate presentation only. Unknown server messages and user-entered content remain unchanged.
// API errors are stored by their stable English text, with the server's Vietnamese
// counterpart retained for the session. Switching language re-renders existing errors.
const apiTranslations = new Map();
export function rememberApiMessage(english, vietnamese) {
  if (typeof english === 'string' && typeof vietnamese === 'string' && english !== vietnamese) {
    apiTranslations.set(english, vietnamese);
  }
  return english;
}
export function t(value) {
  if (language !== 'vi' || typeof value !== 'string' || !value) return value;
  if (apiTranslations.has(value)) return apiTranslations.get(value);
  const key = value.trim();
  if (Object.prototype.hasOwnProperty.call(vi, key)) {
    return value.slice(0, value.length - value.trimStart().length) + vi[key] + value.slice(value.trimEnd().length);
  }
  for (const { key: templateKey, pattern, indices, translated } of templates) {
    const match = pattern.exec(key);
    if (match) return translated.replace(/\{(\d+)\}/g, (_, i) => {
      const captured = match[indices.indexOf(Number(i)) + 1] ?? '';
      return templateKey === '{0} updated {1} ({2}).' && Number(i) === 2 ? (vi[captured] || captured) : captured;
    });
  }
  return value;
}

// Localize common equipment names and default floor labels at presentation time only.
const EQUIPMENT_NAMES = new Set(['Whiteboard','Projector','Teams Camera','Speaker','4K Display','Video Conference','TV','HDMI','Microphone','Webcam','Wireless','Wi-Fi']);
export function equipmentLabel(value) { return EQUIPMENT_NAMES.has(value) ? t(value) : value; }
export function locationLabel(value) {
  if (language !== 'vi' || typeof value !== 'string') return value;
  const floor = /^Floor (\d+)$/i.exec(value);
  return floor ? `Tầng ${floor[1]}` : value;
}
export function roomDescription(value, roomName) {
  return language === 'vi' && roomName && value === `Meeting room ${roomName}` ? `Phòng họp ${roomName}` : value;
}

const SYSTEM_NOTES = new Set([
  'Booking automatically approved', 'Booking request created', 'Pending booking updated', 'Booking approved', 'Booking cancelled',
  'Another booking for this room and overlapping time was approved.',
  'Automatically cancelled because the meeting date passed without approval.'
]);
export function systemNote(value) { return SYSTEM_NOTES.has(value) ? t(value) : value; }
