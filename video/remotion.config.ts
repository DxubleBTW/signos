import { resolve } from 'node:path'
import { NormalModuleReplacementPlugin } from '@rspack/core'
import { Config } from '@remotion/cli/config'

/**
 * The film shows the app's own bar and the website's own 3D computer, so their code is used here as it is.
 * Four modules of the app are swapped for ones that follow the film's clock instead of a camera (src/app).
 */
Config.setRspack(true)
Config.setVideoImageFormat('jpeg')
Config.setJpegQuality(95)
Config.setOverwriteOutput(true)
Config.setChromiumOpenGlRenderer('angle')
Config.setCrf(16)
Config.setPixelFormat('yuv420p')
Config.setColorSpace('bt709')

const here = process.cwd()
const app = (p: string) => resolve(here, '../src', p)
const own = (p: string) => resolve(here, 'node_modules', p)

Config.overrideRspackConfig((old) => ({
  ...old,
  resolve: {
    ...old.resolve,
    alias: {
      ...old.resolve?.alias,
      '@shared': app('shared'),
      '@realtime': app('realtime'),
      '@engine': app('engine'),
      react: own('react'),
      'react-dom': own('react-dom'),
      three: own('three')
    }
  },
  module: {
    ...old.module,
    rules: [
      { resourceQuery: /raw/, type: 'asset/source' },
      ...(old.module?.rules ?? []).map((r) => (r && typeof r === 'object' ? { ...r, resourceQuery: { not: [/raw/] } } : r))
    ]
  },
  plugins: [
    ...(old.plugins ?? []),
    new NormalModuleReplacementPlugin(/(common\/(hooks|useHands|MoveLine)|\.\/Picture)$/, (r: { context: string; request: string }) => {
      if (/[\\/]src[\\/]renderer/.test(r.context)) r.request = resolve(here, 'src/app', `${r.request.split('/').pop()}.tsx`)
    })
  ]
}))
