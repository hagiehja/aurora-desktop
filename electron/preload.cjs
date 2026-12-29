const {contextBridge,ipcRenderer} = require('electron')
const invoke = channel => (...args)=>ipcRenderer.invoke('aurora:'+channel,...args)
function subscribe(channel) {
  return listener => {
    const handler = (_e,...payload) => listener(...payload)
    ipcRenderer.on('aurora:'+channel,handler)
    return ()=>ipcRenderer.removeListener('aurora:'+channel,handler)
  }
}
contextBridge.exposeInMainWorld('aurora',{
  status:invoke('status'),
  windows:invoke('windows'), capture:invoke('capture'),
  listen:invoke('listen'), speak:invoke('speak'), chat:invoke('chat'), cancel:invoke('cancel'),
  control:invoke('control'), onProgress:subscribe('progress'), onMode:subscribe('mode'),
})
