import type { WebContents, WebContentsView } from 'electron'
import type { HomeDynamicWallpaper } from '../../preload/types'

interface PersistentYoutubePlayer {
  wallpaper: HomeDynamicWallpaper
  videoId: string
  view: WebContentsView
  webContents: WebContents
}

export class PersistentYoutubePlaybackManager {
  private player: PersistentYoutubePlayer | null = null

  get wallpaperId(): string | null {
    return this.player?.wallpaper.id ?? null
  }

  get wallpaper(): HomeDynamicWallpaper | null {
    return this.player?.wallpaper ?? null
  }

  get videoId(): string | null {
    return this.player?.videoId ?? null
  }

  get view(): WebContentsView | null {
    return this.player && !this.player.webContents.isDestroyed() ? this.player.view : null
  }

  get webContents(): WebContents | null {
    return this.player && !this.player.webContents.isDestroyed() ? this.player.webContents : null
  }

  attach(wallpaper: HomeDynamicWallpaper, videoId: string, view: WebContentsView): void {
    if (this.player?.view === view) {
      this.player.wallpaper = wallpaper
      this.player.videoId = videoId
      return
    }

    this.release()
    const player = { wallpaper, videoId, view, webContents: view.webContents }
    this.player = player
    player.webContents.setBackgroundThrottling(false)
    player.webContents.once('destroyed', () => {
      if (this.player === player) this.player = null
    })
  }

  release(): WebContentsView | null {
    const player = this.player
    if (!player) return null
    this.player = null
    if (!player.webContents.isDestroyed()) {
      player.webContents.setBackgroundThrottling(true)
    }
    return player.view
  }

  matches(wallpaperId: string, videoId: string): boolean {
    return (
      this.player?.wallpaper.id === wallpaperId &&
      this.player.videoId === videoId &&
      !this.player.webContents.isDestroyed()
    )
  }
}
