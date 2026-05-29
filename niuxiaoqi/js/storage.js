/**
 * 日历事件本地存储
 */

const STORAGE_KEY = 'voice-calendar-events';

export function loadEvents() {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveEvents(events) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
}

export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/**
 * @typedef {Object} CalendarEvent
 * @property {string} id
 * @property {string} title
 * @property {string} date - YYYY-MM-DD
 * @property {string} time - HH:mm
 * @property {number} remindMinutes - 提前提醒分钟数
 * @property {boolean} reminded
 * @property {number} createdAt
 */

/**
 * @param {Partial<CalendarEvent>} data
 * @returns {CalendarEvent}
 */
export function createEvent(data) {
  return {
    id: generateId(),
    title: data.title || '未命名事件',
    date: data.date,
    time: data.time || '09:00',
    remindMinutes: data.remindMinutes ?? 15,
    reminded: false,
    createdAt: Date.now(),
  };
}

export function addEvent(events, event) {
  const updated = [...events, event];
  saveEvents(updated);
  return updated;
}

export function updateEvent(events, id, changes) {
  const updated = events.map(e =>
    e.id === id ? { ...e, ...changes, reminded: false } : e
  );
  saveEvents(updated);
  return updated;
}

export function deleteEvent(events, id) {
  const updated = events.filter(e => e.id !== id);
  saveEvents(updated);
  return updated;
}

export function deleteEventsByTitle(events, title) {
  const lower = title.toLowerCase();
  const updated = events.filter(e => !e.title.toLowerCase().includes(lower));
  const removed = events.length - updated.length;
  saveEvents(updated);
  return { events: updated, removed };
}

export function getEventsByDate(events, dateStr) {
  return events
    .filter(e => e.date === dateStr)
    .sort((a, b) => a.time.localeCompare(b.time));
}

export function getEventsInRange(events, startDate, endDate) {
  return events
    .filter(e => e.date >= startDate && e.date <= endDate)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

export function formatDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateStr(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatTimeDisplay(time) {
  const [h, m] = time.split(':').map(Number);
  const period = h < 12 ? '上午' : '下午';
  const hour12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${period}${hour12}点${m > 0 ? m + '分' : ''}`;
}

export function formatDateDisplay(dateStr) {
  const date = parseDateStr(dateStr);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (formatDateStr(today) === dateStr) return '今天';
  if (formatDateStr(tomorrow) === dateStr) return '明天';

  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return `${date.getMonth() + 1}月${date.getDate()}日 ${weekdays[date.getDay()]}`;
}
