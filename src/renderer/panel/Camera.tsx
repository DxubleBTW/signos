import { useCallback, useEffect, useId, useRef, useState } from 'react'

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
        The change is used the next time you start listening.
      </p>
    </div>
  )
}

function cameraProblem(err: unknown): string {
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

/** A mirrored preview with framing advice. Turns the camera off when it leaves the screen. */
export function CameraCheck({ cameraId }: { cameraId: string | null }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [status, setStatus] = useState<'off' | 'starting' | 'on' | 'failed'>('off')
  const [problem, setProblem] = useState<string | null>(null)

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  useEffect(() => stop, [stop])

  const start = async () => {
    stop()
    setStatus('starting')
    setProblem(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: cameraId ? { deviceId: { exact: cameraId } } : true,
        audio: false
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => undefined)
      }
      setStatus('on')
    } catch (err) {
      setStatus('failed')
      setProblem(cameraProblem(err))
    }
  }

  return (
    <div className="camera-check">
      <div className="camera-preview" data-on={status === 'on'}>
        {status !== 'on' && (
          <span className="tile-placeholder" aria-hidden="true">
            {status === 'starting' ? 'Camera is starting' : 'Camera is off'}
          </span>
        )}
        <video ref={videoRef} className="mirror" muted playsInline aria-label="Your camera" />
      </div>
      <div className="stack">
        <div className="row">
          {status === 'on' ? (
            <button
              type="button"
              onClick={() => {
                stop()
                setStatus('off')
              }}
            >
              Turn off the camera
            </button>
          ) : (
            <button type="button" className="primary" onClick={() => void start()} disabled={status === 'starting'}>
              {status === 'failed' ? 'Try again' : 'Check my camera'}
            </button>
          )}
        </div>
        <div role="status">
          {problem && <p className="error">{problem}</p>}
          {status === 'on' && <p>The camera is on. The picture is flipped, like a mirror.</p>}
        </div>
        <h3>Good framing</h3>
        <ul>
          <li>Your face, your shoulders and both hands fit in the picture.</li>
          <li>Leave space above your head and at both sides for signs.</li>
          <li>Light comes from in front of you, not from a window behind you.</li>
          <li>A plain wall behind you helps.</li>
          <li>Sit about an arm's length or more from the camera.</li>
        </ul>
      </div>
    </div>
  )
}
