// Stand-in for register-scheme, the optional native module of discord-rpc (package.json
// "resolutions"). discord-rpc only loads it when it runs OUTSIDE Electron; inside the app it
// registers its URL scheme with Electron's app.setAsDefaultProtocolClient. The real module has
// to be compiled with node-gyp on every install (failing without a current Visual Studio), so
// this no-op is installed instead: "not registered", the same as when the native build failed.
module.exports = () => false
