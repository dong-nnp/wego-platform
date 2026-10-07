/**
 * postinstall script — link-expo-router.mjs
 *
 * @expo/cli and @expo/router-server are hoisted to the monorepo root by npm
 * workspaces. When they try to `require('expo-router/_ctx-shared')`, Node.js
 * resolves from root node_modules — but expo-router only lives in
 * mobile/node_modules.
 *
 * This script creates a directory junction (Windows) / symlink (Unix) so
 * root node_modules/expo-router points to mobile/node_modules/expo-router,
 * making the module resolvable from both locations.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const target = path.join(root, 'mobile', 'node_modules', 'expo-router');
const linkPath = path.join(root, 'node_modules', 'expo-router');

// Only run if mobile/node_modules/expo-router exists
if (!fs.existsSync(target)) {
  console.log('[postinstall] mobile/node_modules/expo-router not found — skipping symlink.');
  process.exit(0);
}

// Remove existing link/dir at destination if present
if (fs.existsSync(linkPath)) {
  const stat = fs.lstatSync(linkPath);
  if (stat.isSymbolicLink() || stat.isDirectory()) {
    fs.rmSync(linkPath, { recursive: true, force: true });
  }
}

try {
  // Use 'junction' on Windows (works without admin), 'dir' symlink on Unix
  const type = process.platform === 'win32' ? 'junction' : 'dir';
  fs.symlinkSync(target, linkPath, type);
  console.log(`[postinstall] ✓ Linked node_modules/expo-router → mobile/node_modules/expo-router`);
} catch (err) {
  console.warn('[postinstall] Could not create expo-router symlink:', err.message);
  console.warn(
    '[postinstall] You may need to run: mklink /J node_modules\\expo-router mobile\\node_modules\\expo-router',
  );
}
