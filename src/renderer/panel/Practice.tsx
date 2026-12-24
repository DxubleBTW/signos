import { useEffect, useRef, useState } from 'react'
import { onHands, watchHands } from '@realtime/hands'
import { HandTrace } from '../common/HandTrace'
import { Icon } from '../common/Icon'
import { createPractice, type Practice as Progress } from '../lib/practice'
import { cameraProblem } from './Camera'

const START: Progress = { task: 'open', progress: 0, corners: [false, false, false, false] }
const DARK = 55

const TASKS = [
  { id: 'open', text: 'Hold up an open hand.' },
  { id: 'corners', text: 'Touch all four corners of the picture with a fingertip.' },
  { id: 'thumb', text: 'Hold a thumb up for one second. It means Yes in SignOS.' }
] as const

/** How bright the picture is, from 0 to 255. */
function brightness(video: HTMLVideoElement, ctx: CanvasRenderingContext2D): number {
  ctx.drawImage(video, 0, 0, 32, 24)
  const { data } = ctx.getImageData(0, 0, 32, 24)
  let sum = 0
  for (let i = 0; i < data.length; i += 4) sum += data[i]! * 0.3 + data[i + 1]! * 0.59 + data[i + 2]! * 0.11
  return sum / (data.length / 4)
}

/** The camera for hand tracking on this PC only. Nothing is sent. */
export function usePanelCamera(cameraId: string | null, open: boolean) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [status, setStatus] = useState<'off' | 'starting' | 'on' | 'failed'>('off')
  const [problem, setProblem] = useState<string | null>(null)
  /** Counts the times the camera was turned on or off, so a camera that answers late is turned off again. */
  const turn = useRef(0)

  const stop = () => {
    turn.current++
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    setStatus('off')
  }
  // The camera is only on while this step is open.
  useEffect(() => (open ? stop : undefined), [open])

  const start = async () => {
    setStatus('starting')
    setProblem(null)
    const mine = ++turn.current
    try {
      const got = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, ...(cameraId ? { deviceId: { exact: cameraId } } : {}) },
        audio: false
      })
      if (mine !== turn.current) return got.getTracks().forEach((t) => t.stop())
      stream.current = got
      setStatus('on')
    } catch (err) {
      if (mine !== turn.current) return
      setStatus('failed')
      setProblem(cameraProblem(err))
    }
  }

  useEffect(() => {
    if (status !== 'on' || !stream.current || !video.current) return
    const el = video.current
    el.srcObject = stream.current
    void el.play().catch(() => undefined)
    return watchHands(stream.current, () => undefined)
  }, [status])

  return { video, status, problem, start, stop }
}

export function usePractice(cameraId: string | null, open: boolean) {
  const camera = usePanelCamera(cameraId, open)
  const { video, status } = camera
  const [progress, setProgress] = useState(START)
  const [dark, setDark] = useState(false)

  useEffect(() => {
    if (status !== 'on' || !video.current) return
    const el = video.current
    setProgress(START)
    const practice = createPractice()
    const stopListening = onHands((frame) =>
      setProgress((old) => {
        const now = practice(frame, performance.now())
        return JSON.stringify(old) === JSON.stringify(now) ? old : now
      })
    )
    const ctx = Object.assign(document.createElement('canvas'), { width: 32, height: 24 }).getContext('2d', { willReadFrequently: true })!
    const light = setInterval(() => el.readyState >= 2 && setDark(brightness(el, ctx) < DARK), 1000)
    return () => {
      stopListening()
      clearInterval(light)
    }
  }, [status])

  return { ...camera, progress, dark }
}

export type PracticeState = ReturnType<typeof usePractice>

const CORNER_NAMES = ['top-left', 'top-right', 'bottom-left', 'bottom-right']

export function PracticeStage({ practice: { video, status, progress } }: { practice: PracticeState }) {
  if (status !== 'on' || progress.task === 'done')
    return (
      <div className="stage-tile" data-busy={status === 'starting'} data-done={progress.task === 'done'}>
        <Icon name={progress.task === 'done' ? 'up' : 'hand'} />
      </div>
    )
  return (
    <div className="practice-picture">
      <video ref={video} muted playsInline aria-label="Your camera" />
      {progress.task === 'corners' &&
        progress.corners.map((done, i) => <span key={i} className={`corner ${CORNER_NAMES[i]}`} data-done={done} aria-hidden="true" />)}
      <HandTrace ink />
    </div>
  )
}

export function PracticeSteps({ practice: { status, problem, progress, dark, start } }: { practice: PracticeState }) {
  const at = progress.task === 'done' ? TASKS.length : TASKS.findIndex((t) => t.id === progress.task)
  const left = progress.corners.filter((c) => !c).length

  if (status !== 'on')
    return (
      <div className="stack">
        <p>See what SignOS sees. SignOS finds your hands on this computer, and this practice sends no video anywhere.</p>
        {problem && (
          <p className="error" role="alert">
            {problem}
          </p>
        )}
        <div className="row">
          <button type="button" className="primary" disabled={status === 'starting'} onClick={() => void start()}>
            {status === 'failed' ? 'Try again' : status === 'starting' ? 'The camera is starting' : 'Turn on my camera'}
          </button>
        </div>
      </div>
    )
  return (
    <div className="stack">
      <ol className="tasks">
        {TASKS.map((t, i) => (
          <li key={t.id} data-now={i === at} data-done={i < at}>
            {i < at && <Icon name="check" />} {t.text}
            {i < at && <strong> Done.</strong>}
            {i === at && t.id === 'corners' && left < 4 && <strong> {left} left.</strong>}
          </li>
        ))}
      </ol>
      <div role="status">
        {at === TASKS.length && <p>Your camera is ready. Keep your hands inside this picture when you sign.</p>}
        {dark && at < TASKS.length && <p className="error">Your picture is dark. Turn on a light in front of you.</p>}
      </div>
    </div>
  )
}
