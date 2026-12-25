// The entry: styles at once, then the language, then the app. Import nothing here that holds a text of the app, because
// texts take the language at the moment their module is evaluated (text/language.ts).

// Fonts ship with the app (latin only): no wait on Google Fonts before first paint, and they work offline.
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/marcellus/latin-400.css'
import './index.css'
import { loadTexts } from './text/loadTexts'
import { startApp } from './text/startApp'

void startApp({
  loadTexts,
  loadApp: () => import('./start'),
})
