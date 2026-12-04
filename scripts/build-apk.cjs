const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const windows = process.platform === 'win32';
const command = windows ? 'cmd.exe' : 'sh';
const args = windows ? ['/d', '/c', 'gradlew.bat', 'assembleDebug', '--console', 'plain']
  : ['./gradlew', 'assembleDebug', '--console', 'plain'];
const result = spawnSync(command, args, { cwd: path.join(root, 'android'), stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
const output = path.join(root, 'output/android/TapTapGacha-1.2.0-test5.apk');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.copyFileSync(path.join(root, 'android/app/build/outputs/apk/debug/app-debug.apk'), output);
console.log(`APK: ${output} (${(fs.statSync(output).size / 1024 / 1024).toFixed(1)} MB)`);
