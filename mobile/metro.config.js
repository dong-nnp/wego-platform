/**
 * Metro config cho monorepo npm workspaces.
 *
 * Mặc định Metro chỉ nhìn vào `mobile/node_modules`. Trong workspaces phần lớn
 * package bị hoist lên `../node_modules`, nên nếu thiếu file này bundle sẽ lỗi
 * "Unable to resolve module ...". Đừng xoá.
 *
 * Docs: https://docs.expo.dev/guides/monorepos/
 */
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '..');

const config = getDefaultConfig(projectRoot);

// 1. Theo dõi thay đổi file trong toàn bộ monorepo.
config.watchFolders = [workspaceRoot];

// 2. Tìm package ở cả node_modules của mobile lẫn của root.
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// 3. Chỉ dùng đúng hai đường dẫn trên, không lần ngược lên cây thư mục.
//    Tránh việc Metro vô tình nạp bản react khác của web/.
// config.resolver.disableHierarchicalLookup = true;

module.exports = config;
