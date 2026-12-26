import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import HomePage from './pages/home/HomePage'
import PersistentYoutubePlayerPage from './pages/home/PersistentYoutubePlayerPage'

const isPersistentWallpaperPlayer =
  new URL(window.location.href).search === '?persistent-wallpaper-player=1'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isPersistentWallpaperPlayer ? <PersistentYoutubePlayerPage /> : <HomePage />}
  </StrictMode>
)
