const api = require('../../utils/api');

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

  async computeStats() {
    const { stats, records } = await api.fetchStatsAndRecords();
    this.setData({
      totalCount: stats.totalCount,
      totalMinutes: stats.totalMinutes,
      todayMinutes: stats.todayMinutes,
      weeklyBars: stats.weeklyBars,
      records
    });
  },

  handleClear() {
    wx.showModal({
      title: '确认清空',
      content: '清空后将无法恢复历史专注记录，确定继续吗？',
      confirmColor: '#ef5b4c',
      success: async (res) => {
        if (res.confirm) {
          await api.clearAllRecords();
          await this.computeStats();
          wx.showToast({ title: '已清空', icon: 'success' });
        }
      }
    });
  }
});
