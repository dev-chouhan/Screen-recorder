import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  getSources: () => ipcRenderer.invoke('get-sources'),
  startRecording: (sessionId: string) => ipcRenderer.invoke('start-recording', sessionId),
  stopRecording: () => ipcRenderer.invoke('stop-recording'),
  saveRecording: (sessionId: string, type: 'screen' | 'webcam', buffer: ArrayBuffer) => 
    ipcRenderer.invoke('save-recording', sessionId, type, buffer),
  openFolder: (sessionId: string) => ipcRenderer.invoke('open-folder', sessionId),
});