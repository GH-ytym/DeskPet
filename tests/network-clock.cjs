// Loaded only in the forked test service. Socket timeouts and timers stay real.
const { subscribe } = require('node:diagnostics_channel')

// PORT=0 lets the OS allocate a loopback port without a probe/rebind race.
subscribe('tracing:net.server.listen:asyncEnd', ({ server }) => {
  process.send({ port: server.address().port })
})

const wallTime = Date.now
let offset = 0
Date.now = () => wallTime() + offset
process.on('message', ({ advance }) => {
  if (!Number.isSafeInteger(advance) || advance <= 0) return
  offset += advance
  process.send({ advanced: advance })
})
