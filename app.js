App({
  onLaunch() {
    // 初始化本地存储结构
    const tasks = wx.getStorageSync('ff_tasks');
    if (!Array.isArray(tasks)) {
      wx.setStorageSync('ff_tasks', [
        {
          id: 'demo-1',
          title: '完成今日核心工作规划',
          tag: '工作',
          done: false,
          pomodoros: 0,
          createdAt: Date.now()
        },
        {
          id: 'demo-2',
          title: '阅读技术文档 30 分钟',
          tag: '学习',
          done: false,
          pomodoros: 0,
          createdAt: Date.now()
        }
      ]);
    }
    const records = wx.getStorageSync('ff_records');
    if (!Array.isArray(records)) {
      wx.setStorageSync('ff_records', []);
    }
  },
  globalData: {
    activeTaskId: ''
  }
});
