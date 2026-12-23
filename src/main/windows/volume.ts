import koffi from 'koffi'

/** The default speaker's volume through Core Audio (IAudioEndpointVolume). */

const ole32 = koffi.load('ole32.dll')
const CoInitializeEx = ole32.func('int32_t __stdcall CoInitializeEx(void *reserved, uint32_t mode)')
const CoCreateInstance = ole32.func('int32_t __stdcall CoCreateInstance(void *clsid, void *outer, uint32_t ctx, void *iid, _Out_ void **out)')

const Release = koffi.proto('uint32_t __stdcall SignosRelease(void *self)')
const GetEndpoint = koffi.proto('int32_t __stdcall SignosGetEndpoint(void *self, int flow, int role, _Out_ void **device)')
const Activate = koffi.proto('int32_t __stdcall SignosActivate(void *self, void *iid, uint32_t ctx, void *params, _Out_ void **out)')
const SetScalar = koffi.proto('int32_t __stdcall SignosSetScalar(void *self, float level, void *context)')
const GetScalar = koffi.proto('int32_t __stdcall SignosGetScalar(void *self, _Out_ float *level)')
const SetMute = koffi.proto('int32_t __stdcall SignosSetMute(void *self, int mute, void *context)')
const GetMute = koffi.proto('int32_t __stdcall SignosGetMute(void *self, _Out_ int *mute)')

function guid(text: string): Buffer {
  const [a, b, c, d, e] = text.split('-') as [string, string, string, string, string]
  const buf = Buffer.alloc(16)
  buf.writeUInt32LE(parseInt(a, 16), 0)
  buf.writeUInt16LE(parseInt(b, 16), 4)
  buf.writeUInt16LE(parseInt(c, 16), 6)
  Buffer.from(d + e, 'hex').copy(buf, 8)
  return buf
}
const ENUMERATOR = guid('BCDE0395-E52F-467C-8E3D-C4579291692E')
const I_ENUMERATOR = guid('A95664D2-9614-4F35-A746-DE8DB63617E6')
const I_VOLUME = guid('5CDF2C82-841E-4546-9722-0CF74078229A')

/** Calls entry `slot` of a COM object's method table. */
function call(self: unknown, slot: number, proto: unknown, ...args: unknown[]): number {
  const table = koffi.decode(self as never, 'void *')
  const method = koffi.decode(table as never, slot * 8, 'void *')
  return koffi.call(method as never, proto as never, self, ...args) as number
}
function check(result: number, what: string): void {
  if (result < 0) throw new Error(`${what} failed: 0x${(result >>> 0).toString(16)}`)
}

/** Opens the device each time, so it follows the user when they plug in headphones. */
function withVolume<T>(use: (volume: unknown) => T): T {
  CoInitializeEx(null, 2)
  const open: unknown[] = []
  try {
    const enumerator: unknown[] = [null]
    check(CoCreateInstance(ENUMERATOR, null, 1, I_ENUMERATOR, enumerator), 'Audio devices')
    open.push(enumerator[0])
    const device: unknown[] = [null]
    check(call(enumerator[0], 4, GetEndpoint, 0, 1, device), 'Default speaker')
    open.push(device[0])
    const volume: unknown[] = [null]
    check(call(device[0], 3, Activate, I_VOLUME, 1, null, volume), 'Speaker volume')
    open.push(volume[0])
    return use(volume[0])
  } finally {
    for (const o of open.reverse()) call(o, 2, Release)
  }
}

export const getVolume = (): { level: number; muted: boolean } =>
  withVolume((v) => {
    const level = [0]
    const mute = [0]
    check(call(v, 9, GetScalar, level), 'Reading the volume')
    check(call(v, 15, GetMute, mute), 'Reading mute')
    return { level: Math.round(level[0]! * 100), muted: mute[0] !== 0 }
  })
export const setVolume = (level: number): void => withVolume((v) => check(call(v, 7, SetScalar, Math.min(100, Math.max(0, level)) / 100, null), 'Setting the volume'))
export const setMuted = (muted: boolean): void => withVolume((v) => check(call(v, 14, SetMute, muted ? 1 : 0, null), 'Setting mute'))
