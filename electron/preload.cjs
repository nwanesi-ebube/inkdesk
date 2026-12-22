'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') {
    return () => {};
  }
  const listener = (_event, payload) => {
    callback(payload);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

contextBridge.exposeInMainWorld('inkdeskDesktop', {
  isDesktop: true,
  platform: process.platform,
  getAppInfo: () => ipcRenderer.invoke('desktop:get-app-info'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-for-updates'),
  openExternal: (url) => ipcRenderer.invoke('desktop:open-external', String(url)),
  onMenuCommand: (callback) => subscribe('desktop:menu-command', callback),
  onUpdateStatus: (callback) => subscribe('desktop:update-status', callback),
  onCapturePickerRequest: (callback) => subscribe('desktop:capture-picker-request', callback),
  submitCaptureSource: (sourceId, includeSystemAudio) =>
    ipcRenderer.invoke('desktop:submit-capture-source', {
      sourceId: typeof sourceId === 'string' ? sourceId : null,
      includeSystemAudio: Boolean(includeSystemAudio),
    }),
});
