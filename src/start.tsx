// The app itself, loaded by main.tsx once the language is known.

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { startServiceWorkerUpdates } from './utils/swUpdate'
import { installBackLayers } from './utils/backLayers'
import { installSheetOrigin } from './utils/sheetGrowDom'
import { installStorageLifecycle } from './storage/core/lifecycle'
import { deviceShell } from './integrations/deviceShell'
import { prepareOpeningSound } from './utils/openingSound'
import { SHOW_SPLASH } from './utils/updateFlag'

// Before anything touches IndexedDB: when out of view or frozen this window starts no transactions and finishes
// open ones, so it never holds storage against another ASCEND window.
installStorageLifecycle()

// iOS Safari ignores user-scalable=no, so block the pinch gesture here. Maps and charts have their own
// touch-action and keep working.
document.addEventListener('gesturestart', (e) => e.preventDefault())

// Looking for and applying a new version does not wait for boot.
startServiceWorkerUpdates()

// The back button closes sheets before leaving a page. Must be installed before the first render, to listen before
// the router.
installBackLayers()

// A sheet opened from a row remembers the row so it can grow out of it.
installSheetOrigin()

// In the Android app: status bar in the colour of the sky and the native splash makes way for the app's own. Does
// nothing in the browser.
deviceShell().start?.()

// Only when the opening screen comes, which is once a day.
if (SHOW_SPLASH) prepareOpeningSound()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
