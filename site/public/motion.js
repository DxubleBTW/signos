// Runs before the first paint, so nothing moves first and stops later. The switch in the header changes it.
;(function () {
  var saved = null
  try {
    saved = localStorage.getItem('signos-motion')
  } catch (e) {}
  var less = matchMedia('(prefers-reduced-motion: reduce)').matches
  var root = document.documentElement
  root.dataset.motion = saved || (less ? 'off' : 'on')
  // The home page spreads its scenes out only when there is motion and room. src/thread/World.tsx keeps this up to date.
  root.dataset.world = root.dataset.motion === 'on' && innerHeight >= 560 ? 'on' : 'off'
  root.dataset.over = 'blue'
})()
