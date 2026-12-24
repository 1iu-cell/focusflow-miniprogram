const TASKS_KEY = 'ff_tasks';
const RECORDS_KEY = 'ff_records';

function formatDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTime(timestamp) {
  const date = new Date(timestamp);
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function getTasks() {
  return wx.getStorageSync(TASKS_KEY) || [];
}

function saveTasks(tasks) {
  wx.setStorageSync(TASKS_KEY, tasks);
}

function getRecords() {
  return wx.getStorageSync(RECORDS_KEY) || [];
}

function addRecord({ taskId = '', taskTitle = '自由专注', minutes = 25, mode = 'focus' }) {
  const records = getRecords();
  const now = Date.now();
  const item = {
    id: `rec-${now}-${Math.floor(Math.random() * 1000)}`,
    taskId,
    taskTitle,
    minutes,
    mode,
    dateKey: formatDateKey(new Date(now)),
    timeText: formatTime(now),
    createdAt: now
  };
  records.unshift(item);
  wx.setStorageSync(RECORDS_KEY, records);

  if (taskId && mode === 'focus') {
    const tasks = getTasks().map((t) => {
      if (t.id === taskId) {
        return { ...t, pomodoros: (t.pomodoros || 0) + 1 };
      }
      return t;
    });
    saveTasks(tasks);
  }
  return item;
}

function clearAllRecords() {
  wx.setStorageSync(RECORDS_KEY, []);
}

module.exports = {
  formatDateKey,
  formatTime,
  getTasks,
  saveTasks,
  getRecords,
  addRecord,
  clearAllRecords
};
