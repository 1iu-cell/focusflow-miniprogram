const storage = require('../../utils/storage');

const FOCUS_PRESETS = [15, 25, 45];
const BREAK_PRESETS = [5, 10];

Page({
  data: {
    mode: 'focus',
    focusPresets: FOCUS_PRESETS,
    breakPresets: BREAK_PRESETS,
    selectedMinutes: 25,
    remainingSeconds: 25 * 60,
    formattedTime: '25:00',
    isRunning: false,
    activeTaskId: '',
    activeTaskTitle: '',
    todayCount: 0,
    todayMinutes: 0
  },

  timer: null,
  endTime: 0,
  canvasCtx: null,
  canvasSize: 0,

  onReady() {
    this.initCanvas();
  },

  onShow() {
    this.syncActiveTask();
    this.refreshTodaySummary();
    if (this.data.isRunning && this.endTime > 0) {
      this.syncFromEndTime();
    } else {
      this.drawRing();
    }
  },

  onUnload() {
    this.clearTimer();
  },

  initCanvas() {
    const query = this.createSelectorQuery();
    query
      .select('#timerCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const dpr = info.pixelRatio || 2;
        const size = res[0].width;
        canvas.width = size * dpr;
        canvas.height = size * dpr;
        ctx.scale(dpr, dpr);
        this.canvasCtx = ctx;
        this.canvasSize = size;
        this.drawRing();
      });
  },

  drawRing() {
    const ctx = this.canvasCtx;
    const size = this.canvasSize;
    if (!ctx || !size) return;

    const total = this.data.selectedMinutes * 60;
    const progress = total > 0 ? this.data.remainingSeconds / total : 1;
    const center = size / 2;
    const radius = center - 14;
    const lineWidth = 10;

    ctx.clearRect(0, 0, size, size);

    // 底环
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#eef1f6';
    ctx.lineWidth = lineWidth;
    ctx.stroke();

    // 进度环
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + Math.PI * 2 * progress;
    ctx.beginPath();
    ctx.arc(center, center, radius, startAngle, endAngle);
    ctx.strokeStyle = this.data.mode === 'focus' ? '#ef5b4c' : '#1fb874';
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
  },

  formatSeconds(sec) {
    const safeSec = Math.max(0, sec);
    const m = String(Math.floor(safeSec / 60)).padStart(2, '0');
    const s = String(safeSec % 60).padStart(2, '0');
    return `${m}:${s}`;
  },

  syncActiveTask() {
    const app = getApp();
    const activeId = app.globalData.activeTaskId;
    if (!activeId) {
      this.setData({ activeTaskId: '', activeTaskTitle: '' });
      return;
    }
    const found = storage.getTasks().find((t) => t.id === activeId && !t.done);
    if (found) {
      this.setData({ activeTaskId: found.id, activeTaskTitle: found.title });
    } else {
      app.globalData.activeTaskId = '';
      this.setData({ activeTaskId: '', activeTaskTitle: '' });
    }
  },

  refreshTodaySummary() {
    const todayKey = storage.formatDateKey();
    const todayRecords = storage
      .getRecords()
      .filter((r) => r.dateKey === todayKey && r.mode === 'focus');
    const todayMinutes = todayRecords.reduce((sum, r) => sum + (r.minutes || 0), 0);
    this.setData({
      todayCount: todayRecords.length,
      todayMinutes
    });
  },

  switchMode(e) {
    if (this.data.isRunning) {
      wx.showToast({ title: '请先暂停当前计时', icon: 'none' });
      return;
    }
    const mode = e.currentTarget.dataset.mode;
    const defaultMinutes = mode === 'focus' ? 25 : 5;
    this.setData(
      {
        mode,
        selectedMinutes: defaultMinutes,
        remainingSeconds: defaultMinutes * 60,
        formattedTime: this.formatSeconds(defaultMinutes * 60)
      },
      () => this.drawRing()
    );
  },

  selectPreset(e) {
    if (this.data.isRunning) {
      wx.showToast({ title: '运行中不可切换时长', icon: 'none' });
      return;
    }
    const minutes = Number(e.currentTarget.dataset.minutes);
    this.setData(
      {
        selectedMinutes: minutes,
        remainingSeconds: minutes * 60,
        formattedTime: this.formatSeconds(minutes * 60)
      },
      () => this.drawRing()
    );
  },

  toggleTimer() {
    if (this.data.isRunning) {
      this.pauseTimer();
    } else {
      this.startTimer();
    }
  },

  startTimer() {
    this.endTime = Date.now() + this.data.remainingSeconds * 1000;
    this.setData({ isRunning: true });
    this.clearTimer();
    this.timer = setInterval(() => {
      this.syncFromEndTime();
    }, 300);
  },

  syncFromEndTime() {
    const left = Math.ceil((this.endTime - Date.now()) / 1000);
    if (left <= 0) {
      this.completeTimer();
      return;
    }
    if (left !== this.data.remainingSeconds) {
      this.setData(
        {
          remainingSeconds: left,
          formattedTime: this.formatSeconds(left)
        },
        () => this.drawRing()
      );
    }
  },

  pauseTimer() {
    this.clearTimer();
    this.setData({ isRunning: false });
  },

  resetTimer() {
    this.clearTimer();
    const total = this.data.selectedMinutes * 60;
    this.setData(
      {
        isRunning: false,
        remainingSeconds: total,
        formattedTime: this.formatSeconds(total)
      },
      () => this.drawRing()
    );
  },

  completeTimer() {
    this.clearTimer();
    wx.vibrateLong({ fail: () => {} });

    const { mode, selectedMinutes, activeTaskId, activeTaskTitle } = this.data;
    storage.addRecord({
      taskId: mode === 'focus' ? activeTaskId : '',
      taskTitle: activeTaskTitle || (mode === 'focus' ? '自由专注' : '短时休息'),
      minutes: selectedMinutes,
      mode
    });

    const total = selectedMinutes * 60;
    this.setData(
      {
        isRunning: false,
        remainingSeconds: total,
        formattedTime: this.formatSeconds(total)
      },
      () => this.drawRing()
    );

    this.refreshTodaySummary();

    wx.showModal({
      title: mode === 'focus' ? '专注完成' : '休息结束',
      content:
        mode === 'focus'
          ? `已完成 ${selectedMinutes} 分钟专注，要切换为短休吗？`
          : '休息结束，准备好开始下一轮专注了吗？',
      confirmText: mode === 'focus' ? '去休息' : '去专注',
      cancelText: '留在这里',
      success: (res) => {
        if (res.confirm) {
          const nextMode = mode === 'focus' ? 'break' : 'focus';
          const nextMin = nextMode === 'focus' ? 25 : 5;
          this.setData(
            {
              mode: nextMode,
              selectedMinutes: nextMin,
              remainingSeconds: nextMin * 60,
              formattedTime: this.formatSeconds(nextMin * 60)
            },
            () => this.drawRing()
          );
        }
      }
    });
  },

  clearTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  },

  goSelectTask() {
    wx.switchTab({
      url: '/pages/tasks/tasks'
    });
  }
});
