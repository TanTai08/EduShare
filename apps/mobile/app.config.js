module.exports = ({ config }) => ({
  ...config,
  ios: { bundleIdentifier: 'vn.edushare.student', ...config.ios },
});
