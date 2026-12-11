const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  signalReady: () => ipcRenderer.send('renderer-ready'),
  onOpenPdfFiles: (callback) => {
    const listener = (_event, files) => callback(files);
    ipcRenderer.on('open-pdf-files', listener);
    return () => ipcRenderer.removeListener('open-pdf-files', listener);
  },
  saveCompressedNextToSource: (sourcePath, buffer) =>
    ipcRenderer.invoke('save-compressed-next-to-source', { sourcePath, buffer }),
});
