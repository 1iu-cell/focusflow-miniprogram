const api = require('../../utils/api');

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

  async loadTasks() {
    const app = getApp();
    const { tasks: rawTasks } = await api.fetchTasks();
    const tasks = rawTasks.slice().sort((a, b) => Number(a.done) - Number(b.done));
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

  async addTask() {
    const title = this.data.inputValue.trim();
    if (!title) {
      wx.showToast({ title: '请输入待办内容', icon: 'none' });
      return;
    }
    await api.createTask(title, this.data.selectedTag);
    this.setData({ inputValue: '' });
    await this.loadTasks();
  },

  async toggleDone(e) {
    const id = e.currentTarget.dataset.id;
    const app = getApp();
    const target = this.data.tasks.find((t) => t.id === id);
    if (!target) return;

    const nextDone = !target.done;
    if (nextDone && app.globalData.activeTaskId === id) {
      app.globalData.activeTaskId = '';
    }
    await api.toggleTaskDone(id, nextDone);
    await this.loadTasks();
  },

  focusThisTask(e) {
    const id = e.currentTarget.dataset.id;
    const app = getApp();
    app.globalData.activeTaskId = id;
    wx.switchTab({
      url: '/pages/index/index'
    });
  },

  async deleteTask(e) {
    const id = e.currentTarget.dataset.id;
    const app = getApp();
    if (app.globalData.activeTaskId === id) {
      app.globalData.activeTaskId = '';
    }
    await api.removeTask(id);
    await this.loadTasks();
  },

  async clearDone() {
    await api.clearDoneTasks();
    await this.loadTasks();
  }
});
