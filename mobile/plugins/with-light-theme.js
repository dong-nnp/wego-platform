const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

// Prevent Android Force Dark from inverting the app's fixed light palette.
module.exports = function withLightTheme(config) {
  return withAndroidStyles(config, (androidConfig) => {
    androidConfig.modResults = AndroidConfig.Styles.assignStylesValue(androidConfig.modResults, {
      add: true,
      name: 'android:forceDarkAllowed',
      value: 'false',
      parent: { name: 'AppTheme' },
    });
    return androidConfig;
  });
};
