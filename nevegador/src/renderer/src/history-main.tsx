import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './history.css'
import BrowserHistoryPage from './pages/BrowserHistoryPage'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserHistoryPage />
  </StrictMode>
)
