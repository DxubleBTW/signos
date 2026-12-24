import { contextBridge, ipcRenderer } from 'electron'
import type { SignosApi } from '@shared/api'
import type { MediaBridge } from '@shared/media'

function listen<T>(channel: string, cb: (value: T) => void): () => void {
  const handler = (_: unknown, value: T): void => cb(value)
  ipcRenderer.on(channel, handler)
  return () => void ipcRenderer.off(channel, handler)
}
const call =
  (name: string) =>
  (...args: unknown[]): Promise<never> =>
    ipcRenderer.invoke('signos', name, ...args) as Promise<never>

const api: SignosApi = {
  getState: call('getState'),
  onState: (cb) => listen('state', cb),
  startListening: call('startListening'),
  stopListening: call('stopListening'),
  startSentence: call('startSentence'),
  endSentence: call('endSentence'),
  confirm: call('confirm'),
  cancel: call('cancel'),
  holdAutoRun: call('holdAutoRun'),
  editTranscript: call('editTranscript'),
  submitText: call('submitText'),
  undo: call('undo'),
  clearHistory: call('clearHistory'),
  sendFeedback: call('sendFeedback'),
  getSettings: call('getSettings'),
  updateSettings: call('updateSettings'),
  onSettings: (cb) => listen('settings', cb),
  getAccess: call('getAccess'),
  setAccessCode: call('setAccessCode'),
  pauseHotkey: call('pauseHotkey'),
  listApps: call('listApps'),
  chooseTestClip: call('chooseTestClip'),
  listSampleClips: call('listSampleClips'),
  playSampleClip: call('playSampleClip'),
  useCamera: call('useCamera'),
  listSigns: call('listSigns'),
  teachSign: call('teachSign'),
  matchSign: call('matchSign'),
  forgetSigns: call('forgetSigns'),
  openCameraSettings: call('openCameraSettings'),
  openPanel: call('openPanel'),
  closePanel: call('closePanel'),
  setCardHeight: call('setCardHeight'),
  hideOverlay: call('hideOverlay')
}
contextBridge.exposeInMainWorld('signos', api)

if (location.pathname === '/overlay.html') {
  const media: MediaBridge = {
    onCommand: (cb) => listen('media', cb),
    emit: (event) => ipcRenderer.send('media-event', event)
  }
  contextBridge.exposeInMainWorld('signosMedia', media)
}
