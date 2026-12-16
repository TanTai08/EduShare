module.exports = ({ config }) => {
  const ios = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  return {
    ...config,
    ios: { bundleIdentifier: 'vn.edushare.student', ...config.ios },
    plugins: [
      ...(config.plugins || []),
      ...(ios ? [['@react-native-google-signin/google-signin', {
        iosUrlScheme: ios.split('.').reverse().join('.'),
      }]] : []),
    ],
  };
};
