/**
 * 语音日历 - 主应用
 */

import {
  loadEvents, addEvent, updateEvent, deleteEvent, deleteEventsByTitle,
  createEvent, getEventsByDate, getEventsInRange,
  formatDateStr, formatDateDisplay, formatTimeDisplay,
} from './storage.js';
import { parseCommand } from './nlp.js';
import { SpeechManager } from './speech.js';

class VoiceCalendarApp {
  constructor() {
    this.events = loadEvents();
    this.selectedDate = formatDateStr(new Date());
    this.viewMonth = new Date();
    this.editingEventId = null;
    this.reminderTimer = null;

    this.speech = new SpeechManager();
    this._bindElements();
    this._bindEvents();
    this._setupSpeech();
    this._render();
    this._startReminderCheck();
    this._preloadVoices();
  }

  _bindElements() {
    this.el = {
      voiceVisual: document.getElementById('voice-visual'),
      btnVoice: document.getElementById('btn-voice'),
      voiceStatus: document.getElementById('voice-status'),
      voiceTranscript: document.getElementById('voice-transcript'),
      textForm: document.getElementById('text-form'),
      textInput: document.getElementById('text-input'),
      feedbackCard: document.getElementById('feedback-card'),
      feedbackText: document.getElementById('feedback-text'),
      calendarTitle: document.getElementById('calendar-title'),
      calendarGrid: document.getElementById('calendar-grid'),
      btnPrevMonth: document.getElementById('btn-prev-month'),
      btnNextMonth: document.getElementById('btn-next-month'),
      eventsTitle: document.getElementById('events-title'),
      eventsCount: document.getElementById('events-count'),
      eventsList: document.getElementById('events-list'),
      eventsEmpty: document.getElementById('events-empty'),
      eventDialog: document.getElementById('event-dialog'),
      eventForm: document.getElementById('event-form'),
      dialogTitle: document.getElementById('dialog-title'),
      eventTitle: document.getElementById('event-title'),
      eventDate: document.getElementById('event-date'),
      eventTime: document.getElementById('event-time'),
      eventRemind: document.getElementById('event-remind'),
      btnDeleteEvent: document.getElementById('btn-delete-event'),
      btnCancelDialog: document.getElementById('btn-cancel-dialog'),
      btnNotify: document.getElementById('btn-notify'),
    };
  }

  _bindEvents() {
    this.el.btnVoice.addEventListener('click', () => this._toggleVoice());
    this.el.textForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.el.textInput.value.trim();
      if (text) {
        this._handleCommand(text);
        this.el.textInput.value = '';
      }
    });

    document.querySelectorAll('.chip').forEach(chip => {
      chip.addEventListener('click', () => {
        this._handleCommand(chip.dataset.cmd);
      });
    });

    this.el.btnPrevMonth.addEventListener('click', () => {
      this.viewMonth.setMonth(this.viewMonth.getMonth() - 1);
      this._renderCalendar();
    });

    this.el.btnNextMonth.addEventListener('click', () => {
      this.viewMonth.setMonth(this.viewMonth.getMonth() + 1);
      this._renderCalendar();
    });

    this.el.eventForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this._saveEventFromDialog();
    });

    this.el.btnCancelDialog.addEventListener('click', () => {
      this.el.eventDialog.close();
    });

    this.el.btnDeleteEvent.addEventListener('click', () => {
      if (this.editingEventId) {
        this.events = deleteEvent(this.events, this.editingEventId);
        this.el.eventDialog.close();
        this._render();
        this._showFeedback('事件已删除', 'success');
      }
    });

    this.el.btnNotify.addEventListener('click', () => this._requestNotificationPermission());
  }

  _setupSpeech() {
    this.speech.onStatusChange = (status) => {
      this.el.voiceStatus.textContent = status;
      this.el.voiceVisual.classList.toggle('listening', this.speech.isListening);
    };

    this.speech.onResult = (transcript, isFinal) => {
      this.el.voiceTranscript.textContent = transcript;
      if (isFinal) {
        this._handleCommand(transcript);
      }
    };

    this.speech.onError = (msg) => {
      this._showFeedback(msg, 'error');
    };
  }

  _preloadVoices() {
    if (window.speechSynthesis) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
      };
    }
  }

  _toggleVoice() {
    this.speech.start();
  }

  async _requestNotificationPermission() {
    if (!('Notification' in window)) {
      this._showFeedback('当前浏览器不支持通知', 'error');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      this._showFeedback('通知已开启，到时会提醒你', 'success');
      this.el.btnNotify.textContent = '🔔';
    } else {
      this._showFeedback('请允许通知权限以接收提醒', 'error');
    }
  }

  _handleCommand(text) {
    const cmd = parseCommand(text);
    let response = '';

    switch (cmd.intent) {
      case 'add': {
        const event = createEvent({
          title: cmd.title,
          date: cmd.date,
          time: cmd.time,
          remindMinutes: cmd.remindMinutes,
        });
        this.events = addEvent(this.events, event);
        this.selectedDate = cmd.date;
        response = `已添加：${formatDateDisplay(cmd.date)} ${formatTimeDisplay(cmd.time)} ${cmd.title}`;
        this._showFeedback(response, 'success');
        break;
      }

      case 'delete': {
        const { events, removed } = deleteEventsByTitle(this.events, cmd.title);
        this.events = events;
        if (removed > 0) {
          response = `已删除 ${removed} 个包含「${cmd.title}」的事件`;
          this._showFeedback(response, 'success');
        } else {
          response = `没有找到包含「${cmd.title}」的事件`;
          this._showFeedback(response, 'error');
        }
        break;
      }

      case 'query': {
        const result = this._queryEvents(cmd);
        response = result.text;
        this._showFeedback(result.text, result.events.length ? 'info' : 'error');
        if (result.selectDate) this.selectedDate = result.selectDate;
        break;
      }

      default:
        response = '抱歉，我没有理解你的指令。你可以说"明天下午3点开会"或"今天有什么安排"';
        this._showFeedback(response, 'error');
    }

    this.speech.speak(response);
    this._render();
  }

  _queryEvents(cmd) {
    const today = new Date();
    let events = [];
    let label = '';
    let selectDate = null;

    switch (cmd.queryRange) {
      case 'today':
        selectDate = formatDateStr(today);
        events = getEventsByDate(this.events, selectDate);
        label = '今天';
        break;
      case 'tomorrow': {
        const d = new Date(today);
        d.setDate(d.getDate() + 1);
        selectDate = formatDateStr(d);
        events = getEventsByDate(this.events, selectDate);
        label = '明天';
        break;
      }
      case 'week': {
        const start = formatDateStr(today);
        const end = new Date(today);
        end.setDate(end.getDate() + 6);
        events = getEventsInRange(this.events, start, formatDateStr(end));
        label = '本周';
        break;
      }
      case 'month': {
        const start = formatDateStr(new Date(today.getFullYear(), today.getMonth(), 1));
        const end = formatDateStr(new Date(today.getFullYear(), today.getMonth() + 1, 0));
        events = getEventsInRange(this.events, start, end);
        label = '本月';
        break;
      }
      case 'date':
        selectDate = cmd.queryDate;
        events = getEventsByDate(this.events, selectDate);
        label = formatDateDisplay(cmd.queryDate);
        break;
      case 'all':
        events = [...this.events].sort((a, b) =>
          (a.date + a.time).localeCompare(b.date + b.time)
        );
        label = '全部';
        break;
    }

    if (events.length === 0) {
      return { text: `${label}没有安排`, events: [], selectDate };
    }

    const lines = events.map(e =>
      `${formatDateDisplay(e.date)} ${formatTimeDisplay(e.time)} ${e.title}`
    );
    const text = `${label}有 ${events.length} 个安排：${lines.join('；')}`;
    return { text, events, selectDate };
  }

  _showFeedback(text, type = 'info') {
    this.el.feedbackText.textContent = text;
    this.el.feedbackCard.className = `feedback-card ${type}`;
  }

  _render() {
    this._renderCalendar();
    this._renderEventsList();
  }

  _renderCalendar() {
    const year = this.viewMonth.getFullYear();
    const month = this.viewMonth.getMonth();
    this.el.calendarTitle.textContent = `${year}年${month + 1}月`;

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startPad = firstDay.getDay();
    const totalDays = lastDay.getDate();

    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    let html = weekdays.map(d => `<div class="cal-weekday">${d}</div>`).join('');

    const prevMonthLast = new Date(year, month, 0).getDate();
    for (let i = startPad - 1; i >= 0; i--) {
      const day = prevMonthLast - i;
      html += `<button class="cal-day other-month" disabled>${day}</button>`;
    }

    const todayStr = formatDateStr(new Date());
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = formatDateStr(new Date(year, month, d));
      const hasEvents = this.events.some(e => e.date === dateStr);
      const classes = ['cal-day'];
      if (dateStr === todayStr) classes.push('today');
      if (dateStr === this.selectedDate) classes.push('selected');
      const dot = hasEvents ? '<span class="dot"></span>' : '';
      html += `<button class="${classes.join(' ')}" data-date="${dateStr}">${d}${dot}</button>`;
    }

    const remaining = 42 - (startPad + totalDays);
    for (let d = 1; d <= remaining; d++) {
      html += `<button class="cal-day other-month" disabled>${d}</button>`;
    }

    this.el.calendarGrid.innerHTML = html;

    this.el.calendarGrid.querySelectorAll('.cal-day[data-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.selectedDate = btn.dataset.date;
        this._render();
      });
    });
  }

  _renderEventsList() {
    const events = getEventsByDate(this.events, this.selectedDate);
    this.el.eventsTitle.textContent = `${formatDateDisplay(this.selectedDate)}日程`;
    this.el.eventsCount.textContent = `${events.length} 项`;
    this.el.eventsEmpty.classList.toggle('hidden', events.length > 0);

    if (events.length === 0) {
      this.el.eventsList.innerHTML = '';
      return;
    }

    this.el.eventsList.innerHTML = events.map(e => {
      const remindText = e.remindMinutes > 0
        ? `提前${e.remindMinutes >= 60 ? e.remindMinutes / 60 + '小时' : e.remindMinutes + '分钟'}`
        : '';
      return `
        <li class="event-item" data-id="${e.id}">
          <div class="event-time">${e.time}</div>
          <div class="event-info">
            <div class="event-title">${this._escapeHtml(e.title)}</div>
            <div class="event-meta">${formatDateDisplay(e.date)}</div>
          </div>
          ${remindText ? `<span class="event-remind-badge">${remindText}</span>` : ''}
        </li>
      `;
    }).join('');

    this.el.eventsList.querySelectorAll('.event-item').forEach(item => {
      item.addEventListener('click', () => {
        this._openEventDialog(item.dataset.id);
      });
    });
  }

  _openEventDialog(id) {
    const event = this.events.find(e => e.id === id);
    if (!event) return;

    this.editingEventId = id;
    this.el.dialogTitle.textContent = '编辑事件';
    this.el.eventTitle.value = event.title;
    this.el.eventDate.value = event.date;
    this.el.eventTime.value = event.time;
    this.el.eventRemind.value = String(event.remindMinutes);
    this.el.btnDeleteEvent.style.display = '';
    this.el.eventDialog.showModal();
  }

  _saveEventFromDialog() {
    if (!this.editingEventId) return;

    this.events = updateEvent(this.events, this.editingEventId, {
      title: this.el.eventTitle.value,
      date: this.el.eventDate.value,
      time: this.el.eventTime.value,
      remindMinutes: parseInt(this.el.eventRemind.value),
    });

    this.selectedDate = this.el.eventDate.value;
    this.el.eventDialog.close();
    this._render();
    this._showFeedback('事件已更新', 'success');
  }

  _escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  _startReminderCheck() {
    this._checkReminders();
    this.reminderTimer = setInterval(() => this._checkReminders(), 30000);
  }

  _checkReminders() {
    const now = new Date();

    this.events.forEach(event => {
      if (event.remindMinutes <= 0 || event.reminded) return;

      const [y, m, d] = event.date.split('-').map(Number);
      const [h, min] = event.time.split(':').map(Number);
      const eventTime = new Date(y, m - 1, d, h, min);
      const remindTime = new Date(eventTime.getTime() - event.remindMinutes * 60000);

      if (now >= remindTime && now < eventTime) {
        this._triggerReminder(event);
        this.events = updateEvent(this.events, event.id, { reminded: true });
      }
    });
  }

  _triggerReminder(event) {
    const msg = `提醒：${formatTimeDisplay(event.time)} ${event.title}`;
    this.speech.speak(msg);
    this._showFeedback(msg, 'info');

    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('语音日历提醒', {
        body: `${formatDateDisplay(event.date)} ${formatTimeDisplay(event.time)} ${event.title}`,
        icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">📅</text></svg>',
      });
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new VoiceCalendarApp();
});
