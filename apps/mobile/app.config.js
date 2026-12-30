// Cấu hình ứng dụng Expo cho các nền tảng được hỗ trợ.
module.exports = ({ config }) => ({
  ...config,
  ios: { bundleIdentifier: 'vn.edushare.student', ...config.ios },
});
