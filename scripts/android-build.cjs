const { spawnSync } = require('node:child_process');
const { existsSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const task = process.argv[2];
if (!['assembleDebug', 'assembleRelease', 'bundleRelease'].includes(task)) {
    console.error('Specify assembleDebug, assembleRelease, or bundleRelease.');
    process.exit(1);
}
function run(command, args, options = {}) {
    const result = spawnSync(command, args, { ...options, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status || 1);
}

const androidVariables = readFileSync(resolve('android/variables.gradle'), 'utf8');
const api = /compileSdkVersion = (\d+)/.exec(androidVariables)?.[1];
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
const java = process.env.JAVA_HOME ? resolve(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java';
const version = spawnSync(java, ['-version'], { encoding: 'utf8' });
const javaMajor = Number(/version "(\d+)/.exec(version.stderr || '')?.[1]);
const missing = [
    ...(!sdk || !existsSync(resolve(sdk, 'platforms', 'android-' + api, 'android.jar'))
        ? ['Install Android SDK Platform ' + api + ' in Android Studio and set ANDROID_HOME.'] : []),
    ...(!javaMajor || javaMajor < 21 ? ['Set JAVA_HOME to a JDK 21 installation.'] : []),
];
if (missing.length) {
    console.error(missing.join('\n'));
    process.exit(1);
}

run(process.execPath, [resolve('scripts/build-native.cjs'), '--sync', 'android']);
const cwd = resolve('android');
if (process.platform === 'win32') run('cmd.exe', ['/d', '/s', '/c', 'gradlew.bat ' + task], { cwd });
else run('./gradlew', [task], { cwd });
