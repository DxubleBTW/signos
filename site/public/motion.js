// Runs before the first paint, so nothing moves first and stops later. The switch in the header changes it.
;(function () {
  var saved = null
  try {
    saved = localStorage.getItem('signos-motion')
  } catch (e) {}
  var less = matchMedia('(prefers-reduced-motion: reduce)').matches
  document.documentElement.dataset.motion = saved || (less ? 'off' : 'on')
})()
