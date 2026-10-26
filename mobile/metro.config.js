// SDK 57 detects npm workspaces and aligns Metro resolution with native autolinking.
// Keep its defaults so JavaScript and native code use the same package versions.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
