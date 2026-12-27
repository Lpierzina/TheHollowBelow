// electron-builder's beforePack: refuses a build that could never reach Steam. npm installs the native part of the Steam
// library only for the machine it runs on, so each platform is packaged on its own system, as the GitHub workflow does.
const fs = require('node:fs');
const path = require('node:path');
exports.default = async (c) => {
  const arch = ['ia32', 'x64', 'armv7l', 'arm64', 'universal'][c.arch] ?? String(c.arch), pkg = `@koromix/koffi-${c.electronPlatformName}-${arch}`;
  if (process.env.HOLLOWBOUND_NO_STEAM || fs.existsSync(path.join(c.packager.projectDir, 'node_modules', pkg))) return;
  throw new Error(`${pkg} is not installed, so this build could not talk to Steam. Package it on that system, use the Desktop builds workflow, or set HOLLOWBOUND_NO_STEAM=1.`);
};
