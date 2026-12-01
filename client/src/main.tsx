import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource-variable/plus-jakarta-sans'
import 'leaflet/dist/leaflet.css' // before app.css, so the app's popup and attribution rules win
import './styles/tokens.css'
import './styles/app.css'
import App from './App'
import { USE_MOCKS } from './api/config'

// The mock layer and its data load only when asked for, so a real build ships neither.
if (USE_MOCKS) await (await import('./mocks/browser')).startMocks()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
