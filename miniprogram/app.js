const api = require('./utils/api');

App({
  onLaunch() {
    // 尝试静默登录后端；若后端未启动则自动降级为本地缓存模式
    api.ensureLogin().catch(() => {});
  },
  globalData: {
    activeTaskId: ''
  }
});
