import { useEffect, useId, useState } from 'react'

interface Camera {
  id: string
  label: string
}

/** The cameras Windows knows about. Names may be missing until camera access is allowed once. */
export function useCameras(): Camera[] {
  const [cameras, setCameras] = useState<Camera[]>([])
  useEffect(() => {
    const md = navigator.mediaDevices
    if (!md?.enumerateDevices) return
    let alive = true
    const load = async () => {
      const devices = await md.enumerateDevices()
      if (!alive) return
      setCameras(
        devices
          .filter((d) => d.kind === 'videoinput' && d.deviceId !== '')
          .map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` }))
      )
    }
    void load()
    md.addEventListener('devicechange', load)
    return () => {
      alive = false
      md.removeEventListener('devicechange', load)
    }
  }, [])
  return cameras
}

export function CameraPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const cameras = useCameras()
  const id = useId()
  const known = value === null || cameras.some((c) => c.id === value)
  return (
    <div className="field">
      <label htmlFor={`${id}-cam`}>Camera</label>
      <select
        id={`${id}-cam`}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
        aria-describedby={`${id}-hint`}
      >
        <option value="">The Windows default camera</option>
        {cameras.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
        {!known && value && <option value={value}>A camera that is not plugged in</option>}
      </select>
      <p id={`${id}-hint`} className="hint">
        SignOS uses this camera the next time you start listening.
      </p>
    </div>
  )
}

export function cameraProblem(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'SignOS is not allowed to use the camera. In Windows Settings, open Privacy and security, then Camera, and turn on camera access for desktop apps. Then press Try again.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera was found. Plug in a camera, or pick another one in settings, then press Try again.'
    case 'NotReadableError':
      return 'Another app may be using the camera. Close it, then press Try again.'
    default:
      return 'The camera did not start. Press Try again.'
  }
}
