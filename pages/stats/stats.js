const storage = require('../../utils/storage');

Page({
  data: {
    totalCount: 0,
    totalMinutes: 0,
    todayMinutes: 0,
    weeklyBars: [],
    records: []
  },

  onShow() {
    this.computeStats();
  },

  computeStats() {
    const allRecords = storage.getRecords();
    const focusRecords = allRecords.filter((r) => r.mode === 'focus');
    const todayKey = storage.formatDateKey();

    const totalCount = focusRecords.length;
    const totalMinutes = focusRecords.reduce((sum, r) => sum + (r.minutes || 0), 0);
    const todayMinutes = focusRecords
      .filter((r) => r.dateKey === todayKey)
      .reduce((sum, r) => sum + (r.minutes || 0), 0);

    // 汇总近 7 天数据
    const dayMap = {};
    focusRecords.forEach((r) => {
      dayMap[r.dateKey] = (dayMap[r.dateKey] || 0) + (r.minutes || 0);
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

    this.setData({
      totalCount,
      totalMinutes,
      todayMinutes,
      weeklyBars,
      records: allRecords.slice(0, 30)
    });
  },

  handleClear() {
    wx.showModal({
      title: '确认清空',
      content: '清空后将无法恢复历史专注记录，确定继续吗？',
      confirmColor: '#ef5b4c',
      success: (res) => {
        if (res.confirm) {
          storage.clearAllRecords();
          this.computeStats();
          wx.showToast({ title: '已清空', icon: 'success' });
        }
      }
    });
  }
});
