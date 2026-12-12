// Masaüstü uygulamasıyla ortak kod (../src/lib) Metro tarafından da derlensin.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const config = getDefaultConfig(projectRoot);
config.watchFolders = [path.resolve(projectRoot, '../src/lib')];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];
module.exports = config;
