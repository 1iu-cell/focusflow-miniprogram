const storage = require('./storage');

const BASE_URL = 'http://127.0.0.1:3000';
const TOKEN_KEY = 'ff_token';
const DEVICE_ID_KEY = 'ff_device_id';

function getDeviceId() {
  let id = wx.getStorageSync(DEVICE_ID_KEY);
  if (!id) {
    id = `dev-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    wx.setStorageSync(DEVICE_ID_KEY, id);
  }
  return id;
}

function rawRequest(path, { method = 'GET', data, token } = {}) {
  return new Promise((resolve, reject) => {
    const header = { 'Content-Type': 'application/json' };
    if (token) {
      header.Authorization = `Bearer ${token}`;
    }
    wx.request({
      url: `${BASE_URL}${path}`,
      method,
      data,
      header,
      timeout: 4000,
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
        } else {
          const err = new Error((res.data && res.data.error) || `HTTP ${res.statusCode}`);
          err.statusCode = res.statusCode;
          reject(err);
        }
      },
      fail: reject
    });
  });
}

let loginPromise = null;

async function ensureLogin() {
  const cached = wx.getStorageSync(TOKEN_KEY);
  if (cached) return cached;
  if (loginPromise) return loginPromise;

  loginPromise = (async () => {
    try {
      const code = await new Promise((resolve) => {
        wx.login({
          success: (res) => resolve(res.code || ''),
          fail: () => resolve('')
        });
      });
      const res = await rawRequest('/api/auth/login', {
        method: 'POST',
        data: {
          code,
          deviceId: getDeviceId(),
          nickname: '微信专注用户'
        }
      });
      wx.setStorageSync(TOKEN_KEY, res.token);
      return res.token;
    } finally {
      loginPromise = null;
    }
  })();

  return loginPromise;
}

async function authRequest(path, options = {}) {
  let token = await ensureLogin();
  try {
    return await rawRequest(path, { ...options, token });
  } catch (err) {
    if (err && err.statusCode === 401) {
      wx.removeStorageSync(TOKEN_KEY);
      token = await ensureLogin();
      return rawRequest(path, { ...options, token });
    }
    throw err;
  }
}

async function fetchTasks() {
  try {
    const data = await authRequest('/api/tasks');
    storage.saveTasks(data.tasks);
    return { tasks: data.tasks, synced: true };
  } catch {
    return { tasks: storage.getTasks(), synced: false };
  }
}

async function createTask(title, tag) {
  try {
    const data = await authRequest('/api/tasks', {
      method: 'POST',
      data: { title, tag }
    });
    return { task: data.task, synced: true };
  } catch {
    const tasks = storage.getTasks();
    const task = {
      id: `task-${Date.now()}`,
      title,
      tag,
      done: false,
      pomodoros: 0,
      createdAt: Date.now()
    };
    tasks.unshift(task);
    storage.saveTasks(tasks);
    return { task, synced: false };
  }
}

async function toggleTaskDone(id, done) {
  try {
    await authRequest(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      data: { done }
    });
    return true;
  } catch {
    const tasks = storage.getTasks().map((t) => (t.id === id ? { ...t, done } : t));
    storage.saveTasks(tasks);
    return false;
  }
}

async function removeTask(id) {
  try {
    await authRequest(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return true;
  } catch {
    storage.saveTasks(storage.getTasks().filter((t) => t.id !== id));
    return false;
  }
}

async function clearDoneTasks() {
  try {
    await authRequest('/api/tasks?done=1', { method: 'DELETE' });
    return true;
  } catch {
    storage.saveTasks(storage.getTasks().filter((t) => !t.done));
    return false;
  }
}

async function submitRecord(payload) {
  try {
    const data = await authRequest('/api/records', {
      method: 'POST',
      data: payload
    });
    return { record: data.record, synced: true };
  } catch {
    return { record: storage.addRecord(payload), synced: false };
  }
}

async function fetchStatsAndRecords() {
  try {
    const [stats, recData] = await Promise.all([
      authRequest('/api/stats'),
      authRequest('/api/records')
    ]);
    return { stats, records: recData.records, synced: true };
  } catch {
    const allRecords = storage.getRecords();
    const focusRecords = allRecords.filter((r) => r.mode === 'focus');
    const todayKey = storage.formatDateKey();
    const dayMap = {};
    let totalMinutes = 0;
    let todayMinutes = 0;
    let todayCount = 0;

    focusRecords.forEach((r) => {
      totalMinutes += r.minutes || 0;
      dayMap[r.dateKey] = (dayMap[r.dateKey] || 0) + (r.minutes || 0);
      if (r.dateKey === todayKey) {
        todayMinutes += r.minutes || 0;
        todayCount += 1;
      }
    });

    const days = [];
    let maxMinutes = 60;
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateKey = storage.formatDateKey(d);
      const minutes = dayMap[dateKey] || 0;
      if (minutes > maxMinutes) maxMinutes = minutes;
      days.push({
        dateKey,
        label: i === 0 ? '今天' : `${d.getMonth() + 1}/${d.getDate()}`,
        minutes
      });
    }

    const weeklyBars = days.map((item) => ({
      ...item,
      heightPct: item.minutes > 0 ? Math.max(8, Math.round((item.minutes / maxMinutes) * 100)) : 0
    }));

    return {
      stats: {
        totalCount: focusRecords.length,
        totalMinutes,
        todayCount,
        todayMinutes,
        weeklyBars
      },
      records: allRecords.slice(0, 30),
      synced: false
    };
  }
}

async function clearAllRecords() {
  try {
    await authRequest('/api/records', { method: 'DELETE' });
    storage.clearAllRecords();
    return true;
  } catch {
    storage.clearAllRecords();
    return false;
  }
}

module.exports = {
  BASE_URL,
  ensureLogin,
  fetchTasks,
  createTask,
  toggleTaskDone,
  removeTask,
  clearDoneTasks,
  submitRecord,
  fetchStatsAndRecords,
  clearAllRecords
};
