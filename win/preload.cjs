// The few things the page may ask of Windows. The same names as on the phones (Shell), nothing else gets through.
const { contextBridge, ipcRenderer: ipc } = require('electron'), none = () => {};
contextBridge.exposeInMainWorld('Shell', { pc: () => true, version: () => ipc.sendSync('version'), refresh: s => ipc.send('update', String(s)), restart: () => ipc.send('restart'), ready: () => ipc.send('ready'), quit: () => ipc.send('quit'), full: () => ipc.send('full'), share: t => ipc.send('copy', String(t)),
  table: none, minimize: none, speak: none, buzz: none, bars: none, signIn: none, signOut: none, language: none, background: none, isBackground: () => false, battery: none, batteryOk: () => true, callAudio: none, takeOpen: () => '', clearNotices: none, rotate: none });
