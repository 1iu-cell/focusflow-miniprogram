const storage = require('../../utils/storage');

Page({
  data: {
    inputValue: '',
    tags: ['工作', '学习', '生活'],
    selectedTag: '工作',
    tasks: [],
    pendingCount: 0,
    hasDone: false,
    activeTaskId: ''
  },

  onShow() {
    this.loadTasks();
  },

  loadTasks() {
    const app = getApp();
    const tasks = storage.getTasks().sort((a, b) => Number(a.done) - Number(b.done));
    const pendingCount = tasks.filter((t) => !t.done).length;
    const hasDone = tasks.some((t) => t.done);
    this.setData({
      tasks,
      pendingCount,
      hasDone,
      activeTaskId: app.globalData.activeTaskId || ''
    });
  },

  onInputChange(e) {
    this.setData({ inputValue: e.detail.value });
  },

  selectTag(e) {
    this.setData({ selectedTag: e.currentTarget.dataset.tag });
  },

  addTask() {
    const title = this.data.inputValue.trim();
    if (!title) {
      wx.showToast({ title: '请输入待办内容', icon: 'none' });
      return;
    }
    const tasks = storage.getTasks();
    tasks.unshift({
      id: `task-${Date.now()}`,
      title,
      tag: this.data.selectedTag,
      done: false,
      pomodoros: 0,
      createdAt: Date.now()
    });
    storage.saveTasks(tasks);
    this.setData({ inputValue: '' });
    this.loadTasks();
  },

  toggleDone(e) {
    const id = e.currentTarget.dataset.id;
    const app = getApp();
    const tasks = storage.getTasks().map((t) => {
      if (t.id === id) {
        const nextDone = !t.done;
        if (nextDone && app.globalData.activeTaskId === id) {
          app.globalData.activeTaskId = '';
        }
        return { ...t, done: nextDone };
      }
      return t;
    });
    storage.saveTasks(tasks);
    this.loadTasks();
  },

  focusThisTask(e) {
    const id = e.currentTarget.dataset.id;
    const app = getApp();
    app.globalData.activeTaskId = id;
    wx.switchTab({
      url: '/pages/index/index'
    });
  },

  deleteTask(e) {
    const id = e.currentTarget.dataset.id;
    const app = getApp();
    if (app.globalData.activeTaskId === id) {
      app.globalData.activeTaskId = '';
    }
    const tasks = storage.getTasks().filter((t) => t.id !== id);
    storage.saveTasks(tasks);
    this.loadTasks();
  },

  clearDone() {
    const tasks = storage.getTasks().filter((t) => !t.done);
    storage.saveTasks(tasks);
    this.loadTasks();
  }
});
