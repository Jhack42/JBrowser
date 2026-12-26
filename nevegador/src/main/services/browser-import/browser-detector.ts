import { existsSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import type { BrowserSource, BrowserSourceId } from '../../../preload/types'

export interface BrowserInstallation extends BrowserSource {
  userDataPath: string
  executablePath?: string
}

interface BrowserLocation {
  id: BrowserSourceId
  name: string
  userDataPaths: string[]
  executablePaths: string[]
}

function getBrowserLocations(): BrowserLocation[] {
  const home = homedir()
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local')
    const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files'
    const programFilesX86 = process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)'
    return [
      {
        id: 'chrome-stable',
        name: 'Google Chrome',
        userDataPaths: [join(localAppData, 'Google', 'Chrome', 'User Data')],
        executablePaths: [
          join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe')
        ]
      },
      {
        id: 'chrome-beta',
        name: 'Google Chrome Beta',
        userDataPaths: [join(localAppData, 'Google', 'Chrome Beta', 'User Data')],
        executablePaths: [
          join(programFiles, 'Google', 'Chrome Beta', 'Application', 'chrome.exe'),
          join(localAppData, 'Google', 'Chrome Beta', 'Application', 'chrome.exe')
        ]
      },
      {
        id: 'chrome-dev',
        name: 'Google Chrome Dev',
        userDataPaths: [join(localAppData, 'Google', 'Chrome Dev', 'User Data')],
        executablePaths: [
          join(programFiles, 'Google', 'Chrome Dev', 'Application', 'chrome.exe'),
          join(localAppData, 'Google', 'Chrome Dev', 'Application', 'chrome.exe')
        ]
      },
      {
        id: 'chromium',
        name: 'Chromium',
        userDataPaths: [join(localAppData, 'Chromium', 'User Data')],
        executablePaths: [
          join(programFiles, 'Chromium', 'Application', 'chrome.exe'),
          join(localAppData, 'Chromium', 'Application', 'chrome.exe')
        ]
      }
    ]
  }

  if (process.platform === 'darwin') {
    const applications = ['/Applications', join(home, 'Applications')]
    const appPath = (name: string): string[] =>
      applications.map((directory) => join(directory, name + '.app', 'Contents', 'MacOS', name))
    const support = join(home, 'Library', 'Application Support')
    return [
      {
        id: 'chrome-stable',
        name: 'Google Chrome',
        userDataPaths: [join(support, 'Google', 'Chrome')],
        executablePaths: appPath('Google Chrome')
      },
      {
        id: 'chrome-beta',
        name: 'Google Chrome Beta',
        userDataPaths: [join(support, 'Google', 'Chrome Beta')],
        executablePaths: appPath('Google Chrome Beta')
      },
      {
        id: 'chrome-dev',
        name: 'Google Chrome Dev',
        userDataPaths: [join(support, 'Google', 'Chrome Dev')],
        executablePaths: appPath('Google Chrome Dev')
      },
      {
        id: 'chromium',
        name: 'Chromium',
        userDataPaths: [join(support, 'Chromium')],
        executablePaths: appPath('Chromium')
      }
    ]
  }

  const config = join(home, '.config')
  const flatpak = join(home, '.var', 'app')
  const snapChromium = join(home, 'snap', 'chromium', 'common', 'chromium')
  return [
    {
      id: 'chrome-stable',
      name: 'Google Chrome',
      userDataPaths: [join(config, 'google-chrome')],
      executablePaths: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable']
    },
    {
      id: 'chrome-beta',
      name: 'Google Chrome Beta',
      userDataPaths: [join(config, 'google-chrome-beta')],
      executablePaths: ['/usr/bin/google-chrome-beta']
    },
    {
      id: 'chrome-dev',
      name: 'Google Chrome Dev',
      userDataPaths: [join(config, 'google-chrome-unstable')],
      executablePaths: ['/usr/bin/google-chrome-unstable']
    },
    {
      id: 'chromium',
      name: 'Chromium',
      userDataPaths: [
        join(config, 'chromium'),
        snapChromium,
        join(flatpak, 'org.chromium.Chromium', 'config', 'chromium')
      ],
      executablePaths: ['/usr/bin/chromium', '/usr/bin/chromium-browser']
    }
  ]
}

export function detectBrowserInstallations(): BrowserInstallation[] {
  return getBrowserLocations().flatMap((location) => {
      const userDataPath = location.userDataPaths.find((path) => existsSync(path))
      const executablePath = location.executablePaths.find((path) => existsSync(path))
      if (!userDataPath && !executablePath) return []
      return [{
        id: location.id,
        name: location.name,
        userDataPath: userDataPath ?? location.userDataPaths[0],
        ...(executablePath ? { executablePath } : {})
      }]
    })
}

export function getBrowserInstallation(id: BrowserSourceId): BrowserInstallation | undefined {
  return detectBrowserInstallations().find((installation) => installation.id === id)
}

export function getDetectedBrowserSources(): BrowserSource[] {
  return detectBrowserInstallations().map(({ id, name }) => ({ id, name }))
}
