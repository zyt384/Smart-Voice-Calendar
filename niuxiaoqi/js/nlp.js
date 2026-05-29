/**
 * 中文自然语言指令解析
 * 支持：添加事件、删除事件、查看日程
 */

import { formatDateStr } from './storage.js';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/**
 * @typedef {'add'|'delete'|'query'|'unknown'} Intent
 */

/**
 * @typedef {Object} ParsedCommand
 * @property {Intent} intent
 * @property {string} [title]
 * @property {string} [date] - YYYY-MM-DD
 * @property {string} [time] - HH:mm
 * @property {number} [remindMinutes]
 * @property {'today'|'tomorrow'|'week'|'month'|'date'|'all'} [queryRange]
 * @property {string} [queryDate]
 * @property {string} raw
 */

export function parseCommand(text) {
  const raw = text.trim();
  if (!raw) return { intent: 'unknown', raw };

  const normalized = raw
    .replace(/[，。！？、；：""''【】（）\(\)]/g, '')
    .replace(/\s+/g, '');

  // 删除意图
  if (/^(删除|取消|移除|去掉)/.test(normalized)) {
    const title = normalized
      .replace(/^(删除|取消|移除|去掉)/, '')
      .replace(/(的)?(日程|事件|安排|提醒)$/, '')
      .trim();
    if (title) return { intent: 'delete', title, raw };
  }

  // 含具体时间 + 事件标题 → 优先判定为添加
  if (hasEventContent(normalized)) {
    return parseAddIntent(normalized, raw);
  }

  // 查看意图
  const queryResult = parseQueryIntent(normalized, raw);
  if (queryResult) return queryResult;

  // 默认添加
  return parseAddIntent(normalized, raw);
}

/** 判断是否包含可添加的事件内容（时间 + 标题） */
function hasEventContent(text) {
  const hasTime = /(\d{1,2}[点时:：]|\d{1,2}点半|(上午|下午|早上|晚上|中午|凌晨|傍晚)\d)/.test(text);
  const isPureQuery = /有什么|有哪些|查看|看看|显示|列出|查询/.test(text);
  if (isPureQuery && !/(添加|新增|新建|创建|安排|设置|提醒)/.test(text)) return false;
  if (hasTime) {
    const stripped = stripTimeFromText(stripDateFromText(text))
      .replace(/^(添加|新增|新建|创建|安排|设置|提醒我?|帮我?)/, '')
      .replace(/(的)?(日程|事件|安排|提醒)$/, '')
      .trim();
    return stripped.length >= 1;
  }
  return /^(添加|新增|新建|创建|安排|设置|提醒我)/.test(text);
}

function parseQueryIntent(normalized, raw) {
  const isQuery = /有什么|有哪些|查看|看看|显示|列出|查询/.test(normalized);
  const isDateOnly = /^(今天|今日|明天|明日|后天|本周|这周|本月|这个月)(的)?(安排|日程|事件)?$/.test(normalized);

  if (!isQuery && !isDateOnly) return null;

  let queryRange = 'today';
  let queryDate = null;

  if (/全部|所有/.test(normalized)) {
    queryRange = 'all';
  } else if (/本周|这周/.test(normalized)) {
    queryRange = 'week';
  } else if (/本月|这个月/.test(normalized)) {
    queryRange = 'month';
  } else if (/后天/.test(normalized)) {
    queryRange = 'date';
    const d = new Date();
    d.setDate(d.getDate() + 2);
    queryDate = formatDateStr(d);
  } else if (/明天|明日/.test(normalized)) {
    queryRange = 'tomorrow';
  } else if (/今天|今日/.test(normalized)) {
    queryRange = 'today';
  } else {
    const dateMatch = parseDateFromText(normalized);
    if (dateMatch) {
      queryRange = 'date';
      queryDate = dateMatch;
    }
  }

  return { intent: 'query', queryRange, queryDate, raw };
}

function parseAddIntent(normalized, raw) {
  let working = normalized;

  working = working.replace(/^(添加|新增|新建|创建|安排|设置|提醒我?|帮我?)/, '');

  let remindMinutes = 15;
  const remindMatch = working.match(/提前(\d+)(分钟|小时|天)/);
  if (remindMatch) {
    const num = parseInt(remindMatch[1]);
    const unit = remindMatch[2];
    remindMinutes = unit === '小时' ? num * 60 : unit === '天' ? num * 1440 : num;
    working = working.replace(remindMatch[0], '');
  }

  const date = parseDateFromText(working) || formatDateStr(new Date());
  working = stripDateFromText(working);

  const time = parseTimeFromText(working) || '09:00';
  working = stripTimeFromText(working);

  let title = working
    .replace(/(的)?(日程|事件|安排|提醒)$/, '')
    .replace(/^(在|于)/, '')
    .trim();

  if (!title) title = '新事件';

  return { intent: 'add', title, date, time, remindMinutes, raw };
}

function parseDateFromText(text) {
  const today = new Date();

  if (/今天|今日/.test(text)) return formatDateStr(today);

  if (/明天|明日/.test(text)) {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    return formatDateStr(d);
  }

  if (/后天/.test(text)) {
    const d = new Date(today);
    d.setDate(d.getDate() + 2);
    return formatDateStr(d);
  }

  if (/大后天/.test(text)) {
    const d = new Date(today);
    d.setDate(d.getDate() + 3);
    return formatDateStr(d);
  }

  const weekMatch = text.match(/(?:本|这|下)?周([一二三四五六日天])/);
  if (weekMatch) {
    const targetDay = WEEKDAYS.indexOf(weekMatch[1] === '天' ? '日' : weekMatch[1]);
    const isNext = text.includes('下周');
    const d = new Date(today);
    let diff = targetDay - d.getDay();
    if (diff <= 0) diff += 7;
    if (isNext) diff += 7;
    d.setDate(d.getDate() + diff);
    return formatDateStr(d);
  }

  const mdMatch = text.match(/(\d{1,2})月(\d{1,2})[日号]/);
  if (mdMatch) {
    const month = parseInt(mdMatch[1]);
    const day = parseInt(mdMatch[2]);
    const year = today.getFullYear();
    const d = new Date(year, month - 1, day);
    if (d < today && month < today.getMonth() + 1) {
      d.setFullYear(year + 1);
    }
    return formatDateStr(d);
  }

  const slashMatch = text.match(/(\d{1,2})[-\/](\d{1,2})/);
  if (slashMatch) {
    const month = parseInt(slashMatch[1]);
    const day = parseInt(slashMatch[2]);
    const year = today.getFullYear();
    const d = new Date(year, month - 1, day);
    return formatDateStr(d);
  }

  return null;
}

function parseTimeFromText(text) {
  const periodMatch = text.match(/(上午|早上|凌晨|中午|下午|晚上|傍晚)?(\d{1,2})[点时:：](\d{1,2})?/);
  if (periodMatch) {
    let hour = parseInt(periodMatch[2]);
    const minute = periodMatch[3] ? parseInt(periodMatch[3]) : 0;
    const period = periodMatch[1] || '';

    const halfMatch = text.match(/(\d{1,2})点半/);
    if (halfMatch) {
      hour = parseInt(halfMatch[1]);
      if (/下午|晚上|傍晚/.test(period) && hour < 12) hour += 12;
      if (/上午|早上/.test(period) && hour === 12) hour = 0;
      return `${String(hour).padStart(2, '0')}:30`;
    }

    if (/下午|晚上|傍晚/.test(period) && hour < 12) hour += 12;
    if (/上午|早上/.test(period) && hour === 12) hour = 0;
    if (/中午/.test(period) && hour < 11) hour += 12;
    if (/凌晨/.test(period) && hour === 12) hour = 0;

    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }

  const simpleMatch = text.match(/(\d{1,2})点(半)?/);
  if (simpleMatch) {
    let hour = parseInt(simpleMatch[1]);
    const minute = simpleMatch[2] ? 30 : 0;
    if (hour >= 1 && hour <= 6) hour += 12;
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }

  return null;
}

function stripDateFromText(text) {
  return text
    .replace(/今天|今日|明天|明日|后天|大后天/g, '')
    .replace(/(?:本|这|下)?周[一二三四五六日天]/g, '')
    .replace(/\d{1,2}月\d{1,2}[日号]/g, '')
    .replace(/\d{1,2}[-\/]\d{1,2}/g, '');
}

function stripTimeFromText(text) {
  return text
    .replace(/(上午|早上|凌晨|中午|下午|晚上|傍晚)?\d{1,2}点半/g, '')
    .replace(/(上午|早上|凌晨|中午|下午|晚上|傍晚)?\d{1,2}[点时:：]\d{0,2}分?/g, '')
    .replace(/\d{1,2}点半/g, '')
    .replace(/\d{1,2}点/g, '');
}

export function describeCommand(cmd) {
  switch (cmd.intent) {
    case 'add':
      return `添加「${cmd.title}」，${cmd.date} ${cmd.time}`;
    case 'delete':
      return `删除包含「${cmd.title}」的事件`;
    case 'query':
      return `查看${cmd.queryRange === 'today' ? '今天' : cmd.queryRange === 'tomorrow' ? '明天' : cmd.queryRange === 'week' ? '本周' : '日程'}`;
    default:
      return '未能理解指令';
  }
}
