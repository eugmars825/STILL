import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const workspaceRoot = path.resolve(projectRoot, '..');
const androidDir = path.join(projectRoot, 'android');

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const gradlewCmd = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';

function findJavaHome() {
  const candidates = [
    process.env.JAVA_HOME,
    path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'jdk-21'),
    'C:\\Program Files\\Android\\Android Studio\\jbr',
  ].filter(Boolean);

  for (const base of candidates) {
    const direct = path.join(base, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
    if (fs.existsSync(direct)) {
      return base;
    }
    if (fs.existsSync(base) && fs.statSync(base).isDirectory()) {
      for (const entry of fs.readdirSync(base)) {
        const nested = path.join(base, entry);
        const nestedJava = path.join(nested, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
        if (fs.existsSync(nestedJava)) {
          return nested;
        }
      }
    }
  }
  return process.env.JAVA_HOME ?? '';
}

function findAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk'),
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }
  return '';
}

function removeIfExists(filePath) {
  if (fs.existsSync(filePath)) {
    fs.rmSync(filePath, { force: true });
  }
}

function removeApksInDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      removeApksInDir(full);
    } else if (entry.name.toLowerCase().endsWith('.apk')) {
      fs.rmSync(full, { force: true });
    }
  }
}

function run(cmd, args, cwd, env = process.env) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, {
    cwd,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}

// 1. Clean any prior .apk artifacts before building web assets so STILL.apk is never bundled inside itself
removeIfExists(path.join(projectRoot, 'public', 'STILL.apk'));
removeIfExists(path.join(projectRoot, 'dist', 'STILL.apk'));
removeApksInDir(path.join(androidDir, 'app', 'src', 'main', 'assets', 'public'));

// 2. Build production web bundle (force root base for Capacitor WebView)
run(npmCmd, ['run', 'build'], projectRoot, {
  ...process.env,
  VITE_BASE_PATH: '/',
});

// 3. Sync dist/ into Capacitor Android project
run(npxCmd, ['cap', 'sync', 'android'], projectRoot);

// Assert zero .apk files exist inside Android web assets
const androidAssetsPublic = path.join(androidDir, 'app', 'src', 'main', 'assets', 'public');
removeApksInDir(androidAssetsPublic);

// 4. Resolve JDK 21 and Android SDK
const javaHome = findJavaHome();
const androidHome = findAndroidSdk();
if (!javaHome) {
  throw new Error('Could not locate JDK 21 (checked JAVA_HOME and %LOCALAPPDATA%\\Android\\jdk-21).');
}
if (!androidHome) {
  throw new Error('Could not locate Android SDK (checked ANDROID_HOME and %LOCALAPPDATA%\\Android\\Sdk).');
}

const buildEnv = {
  ...process.env,
  JAVA_HOME: javaHome,
  ANDROID_HOME: androidHome,
  ANDROID_SDK_ROOT: androidHome,
  PATH: `${path.join(javaHome, 'bin')}${path.delimiter}${process.env.PATH ?? ''}`,
};

// Ensure local.properties points to the resolved SDK
const escapedSdk = androidHome.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
fs.writeFileSync(path.join(androidDir, 'local.properties'), `sdk.dir=${escapedSdk}\n`, 'utf8');

// Clean stale Android app build outputs so Capacitor APK always packages fresh assets
const androidAppBuildDir = path.join(androidDir, 'app', 'build');
if (fs.existsSync(androidAppBuildDir)) {
  fs.rmSync(androidAppBuildDir, { recursive: true, force: true });
}

// 5. Assemble signed release APK
run(path.join(androidDir, gradlewCmd), ['assembleRelease', '--no-daemon'], androidDir, buildEnv);

const builtApk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
if (!fs.existsSync(builtApk)) {
  throw new Error(`Expected release APK not found at ${builtApk}`);
}

// 6. Verify signature with apksigner
const buildToolsDir = path.join(androidHome, 'build-tools');
const buildToolVersions = fs.existsSync(buildToolsDir)
  ? fs.readdirSync(buildToolsDir).sort().reverse()
  : [];
const apksignerName = process.platform === 'win32' ? 'apksigner.bat' : 'apksigner';
const apksignerPath = buildToolVersions
  .map((ver) => path.join(buildToolsDir, ver, apksignerName))
  .find((candidate) => fs.existsSync(candidate));

if (!apksignerPath) {
  throw new Error(`Could not locate ${apksignerName} under ${buildToolsDir}`);
}

run(apksignerPath, ['verify', '--verbose', builtApk], projectRoot, buildEnv);

// 7. Export signed APK to workspace root and project root for testing (not bundled into web public/ or dist/)
const destinations = [
  path.join(workspaceRoot, 'STILL.apk'),
  path.join(projectRoot, 'STILL.apk'),
];

for (const dest of destinations) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(builtApk, dest);
}

const sizeMb = (fs.statSync(builtApk).size / (1024 * 1024)).toFixed(2);
console.log(`\nSTILL signed release APK ready (${sizeMb} MB):`);
for (const dest of destinations) {
  console.log(`  - ${dest}`);
}
