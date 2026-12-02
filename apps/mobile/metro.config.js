const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Handle Firebase CommonJS (.cjs) modules
config.resolver.sourceExts = [...config.resolver.sourceExts, 'cjs', 'mjs'];

// Exclude Gradle cache and Android build artifacts from Metro
const existingBlockList = Array.isArray(config.resolver.blockList)
  ? config.resolver.blockList
  : config.resolver.blockList ? [config.resolver.blockList] : [];

config.resolver.blockList = [
  ...existingBlockList,
  /.*[/\\]android[/\\]\.gradle[/\\].*/,
  /.*[/\\]android[/\\]build[/\\].*/,
  /.*[/\\]\.gradle[/\\].*/,
];

// Ensure all roots and node_modules are in watchFolders
config.watchFolders = [
  monorepoRoot,
  projectRoot,
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

// Resolve modules from local and monorepo root
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

// Map workspace packages and deduplicate Firebase singleton modules
config.resolver.extraNodeModules = {
  '@athlete-monitor/firebase': path.resolve(monorepoRoot, 'packages/firebase'),
  'expo': path.resolve(projectRoot, 'node_modules/expo'),
  'firebase': path.resolve(projectRoot, 'node_modules/firebase'),
  '@firebase/app': path.resolve(projectRoot, 'node_modules/@firebase/app'),
  '@firebase/auth': path.resolve(projectRoot, 'node_modules/@firebase/auth'),
  '@firebase/firestore': path.resolve(projectRoot, 'node_modules/@firebase/firestore'),
  '@react-native-async-storage/async-storage': path.resolve(projectRoot, 'node_modules/@react-native-async-storage/async-storage'),
};

const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith('expo/virtual/')) {
    const sub = moduleName.replace('expo/virtual/', '');
    const virtualPath = path.resolve(projectRoot, `node_modules/expo/virtual/${sub}.js`);
    return {
      type: 'sourceFile',
      filePath: virtualPath,
    };
  }
  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
