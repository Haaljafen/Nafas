// Metro config: also watch ../contract so the mock layer can import contract/api-examples/*.json.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, '../contract')];

module.exports = config;
