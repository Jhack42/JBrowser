import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './assets/main.css'
import SettingsPage from './pages/BrowserSettingsPage'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsPage />
  </StrictMode>
)
