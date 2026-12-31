import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ChevronRight,
  Download,
  MonitorCog,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Volume2
} from 'lucide-react'
import type {
  AdBlockSettings,
  AdBlockStatus,
  AutoplayMode,
  BrowserAppearanceSettings,
  CinematicLightingRenderer,
  SavedTabGroupsBarDisplay
} from '../../../preload/types'
import BrowserImportPanel from '../components/browser/BrowserImportPanel'
import {
  APPEARANCE_PROFILES,
  DEFAULT_APPEARANCE_SETTINGS
} from '../components/browser/appearance-settings'

type Section = 'appearance' | 'adblock' | 'autoplay' | 'import' | 'general'

const displayOptions: { value: SavedTabGroupsBarDisplay; label: string }[] = [
  { value: 'home', label: 'Mostrar solo en la página principal' },
  { value: 'all', label: 'Mostrar en todas las páginas' }
]
const adBlockOptions: { key: keyof AdBlockSettings; title: string; description: string }[] = [
  { key: 'network', title: 'Bloqueo de red', description: 'Bloquea anuncios y rastreadores antes de cargar.' },
  { key: 'cosmetic', title: 'Ocultación cosmética', description: 'Oculta espacios y elementos promocionales.' },
  { key: 'advanced', title: 'Protección avanzada', description: 'Usa reglas adicionales para scripts y seguimiento.' }
]
const autoplayOptions: { mode: AutoplayMode; title: string; description: string }[] = [
  { mode: 'allow-all', title: 'Permitir todo', description: 'Las páginas pueden iniciar contenido multimedia.' },
  { mode: 'allow-muted', title: 'Permitir silencioso', description: 'Permite reproducción silenciosa sin interacción.' },
  { mode: 'require-interaction', title: 'Requerir interacción', description: 'El usuario debe hacer clic antes de reproducir.' }
]
const profiles = [
  { id: 'compact' as const, title: 'Compacto', description: 'Más espacio para las páginas.' },
  { id: 'normal' as const, title: 'Normal', description: 'Proporciones similares a Chrome.' },
  { id: 'comfortable' as const, title: 'Cómodo', description: 'Controles y espacios amplios.' }
]
const dimensions: { key: Exclude<keyof BrowserAppearanceSettings, 'profile'>; label: string; min: number; max: number }[] = [
  { key: 'tabBarHeight', label: 'Altura de la barra de pestañas', min: 30, max: 48 },
  { key: 'navigationBarHeight', label: 'Altura de la barra de navegación', min: 36, max: 56 },
  { key: 'iconSize', label: 'Tamaño de los iconos', min: 12, max: 22 },
  { key: 'spacing', label: 'Espaciado entre elementos', min: 0, max: 16 },
  { key: 'buttonSize', label: 'Tamaño de los botones', min: 24, max: 40 }
]
const sections: { id: Section; label: string; icon: typeof MonitorCog }[] = [
  { id: 'appearance', label: 'Apariencia', icon: MonitorCog },
  { id: 'adblock', label: 'Protección contra anuncios', icon: ShieldCheck },
  { id: 'autoplay', label: 'Reproducción automática', icon: Volume2 },
  { id: 'import', label: 'Importar navegador', icon: Download },
  { id: 'general', label: 'Buscador y página inicial', icon: SlidersHorizontal }
]

function BrowserSettingsPage(): React.JSX.Element {
  const [section, setSection] = useState<Section>('appearance')
  const [query, setQuery] = useState('')
  const [display, setDisplay] = useState<SavedTabGroupsBarDisplay>('home')
  const [cinematic, setCinematic] = useState<CinematicLightingRenderer>('css')
  const [appearance, setAppearance] = useState<BrowserAppearanceSettings>(DEFAULT_APPEARANCE_SETTINGS)
  const [adBlockSettings, setAdBlockSettings] = useState<AdBlockSettings>({ network: true, cosmetic: true, advanced: true })
  const [adBlockStatus, setAdBlockStatus] = useState<AdBlockStatus>({ state: 'loading' })
  const [adBlockApplying, setAdBlockApplying] = useState(false)
  const [adBlockNotice, setAdBlockNotice] = useState('')
  const [autoplayMode, setAutoplayMode] = useState<AutoplayMode>('require-interaction')
  const [autoplayNotice, setAutoplayNotice] = useState('')
  const [searchEngineName, setSearchEngineName] = useState('Google')
  const [homeUrl, setHomeUrl] = useState('')
  const [error, setError] = useState('')
  const [errorDetails, setErrorDetails] = useState<unknown>(undefined)
  const [copyNotice, setCopyNotice] = useState('')

  const reportError = useCallback((cause: unknown, fallback: string): void => {
    setError(cause instanceof Error ? cause.message : fallback)
    setErrorDetails(cause)
    setCopyNotice('')
  }, [])

  const copyError = (): void => {
    let details: string
    if (errorDetails instanceof Error) {
      details = `${errorDetails.name}: ${errorDetails.message}\n${errorDetails.stack ?? '(sin stack)'}`
      if (errorDetails.cause !== undefined) {
        details += `\n\nCausa:\n${errorDetails.cause instanceof Error ? `${errorDetails.cause.name}: ${errorDetails.cause.message}\n${errorDetails.cause.stack ?? '(sin stack)'}` : String(errorDetails.cause)}`
      }
    } else if (errorDetails === undefined) {
      details = error
    } else if (typeof errorDetails === 'string') {
      details = errorDetails
    } else {
      try {
        details = JSON.stringify(errorDetails, null, 2)
      } catch {
        details = String(errorDetails)
      }
    }
    const text = [
      '=== ERROR DE CONFIGURACIÓN ===',
      `Fecha: ${new Date().toISOString()}`,
      `URL: ${window.location.href}`,
      `Navegador: ${navigator.userAgent}`,
      `Plataforma: ${navigator.platform}`,
      '',
      details
    ].join('\n')
    void window.browserSettings.copyText(text).then(() => {
      setCopyNotice('Error copiado al portapapeles.')
    }).catch((cause) => {
      setCopyNotice(cause instanceof Error ? cause.message : 'No se pudo copiar el error.')
    })
  }

  useEffect(() => {
    let active = true
    const unsubscribers = [
      window.browserSettings.onSavedTabGroupsBarDisplayUpdated((next) => active && setDisplay(next)),
      window.browserSettings.onCinematicLightingRendererUpdated((next) => active && setCinematic(next)),
      window.browserSettings.onAdBlockStatusUpdated((next) => active && setAdBlockStatus(next)),
      window.browserSettings.onAutoplayModeUpdated((result) => {
        if (active) {
          setAutoplayMode(result.autoplayMode)
          setAutoplayNotice(`Política aplicada. ${result.recreatedTabCount} pestañas recreadas.`)
        }
      }),
      window.browserSettings.onAppearanceSettingsUpdated((next) => active && setAppearance(next))
    ]
    const load = async (): Promise<void> => {
      try {
        const [savedDisplay, renderer, adSettings, status, mode, appearanceSettings, search, url] =
          await Promise.all([
            window.browserSettings.getSavedTabGroupsBarDisplay(),
            window.browserSettings.getCinematicLightingRenderer(),
            window.browserSettings.getAdBlockSettings(),
            window.browserSettings.getAdBlockStatus(),
            window.browserSettings.getAutoplayMode(),
            window.browserSettings.getAppearanceSettings(),
            window.browserSettings.getSearchSettings(),
            window.browserSettings.getHomeUrl()
          ])
        if (!active) return
        setDisplay(savedDisplay)
        setCinematic(renderer)
        setAdBlockSettings(adSettings)
        setAdBlockStatus(status)
        setAutoplayMode(mode)
        setAppearance(appearanceSettings)
        setSearchEngineName(search.searchEngines.find((engine) => engine.id === search.defaultSearchEngineId)?.name ?? 'Google')
        setHomeUrl(url)
      } catch (cause) {
        if (active) reportError(cause, 'No se pudo cargar la configuración.')
      }
    }
    void load()
    return () => {
      active = false
      unsubscribers.forEach((unsubscribe) => unsubscribe())
    }
  }, [reportError])

  const changeDisplay = (next: SavedTabGroupsBarDisplay): void => {
    setDisplay(next)
    void window.browserSettings.setSavedTabGroupsBarDisplay(next).catch((cause) => reportError(cause, 'No se pudo guardar la configuración.'))
  }
  const changeCinematic = (next: CinematicLightingRenderer): void => {
    setCinematic(next)
    void window.browserSettings.setCinematicLightingRenderer(next).catch((cause) => reportError(cause, 'No se pudo guardar la iluminación.'))
  }
  const changeAppearance = (next: BrowserAppearanceSettings): void => {
    setAppearance(next)
    void window.browserSettings.setAppearanceSettings(next).catch((cause) => reportError(cause, 'No se pudo guardar la apariencia.'))
  }
  const changeAdBlock = (next: AdBlockSettings): void => {
    setAdBlockApplying(true)
    setAdBlockNotice('')
    void window.browserSettings.setAdBlockSettings(next).then((result) => {
      setAdBlockSettings(result.settings)
      setAdBlockNotice(`Protección aplicada. ${result.reloadedTabCount} pestañas recargadas.`)
    }).catch((cause) => reportError(cause, 'No se pudo aplicar la protección.')).finally(() => setAdBlockApplying(false))
  }
  const changeAutoplay = (next: AutoplayMode): void => {
    setAutoplayNotice('')
    void window.browserSettings.setAutoplayMode(next).then((result) => {
      setAutoplayMode(result.autoplayMode)
      setAutoplayNotice(`Política aplicada. ${result.recreatedTabCount} pestañas recreadas.`)
    }).catch((cause) => reportError(cause, 'No se pudo aplicar la política.'))
  }
  const showSection = (id: Section): boolean => {
    if (!query.trim()) return true
    const text = `${id} ${sections.find((item) => item.id === id)?.label} ${id === 'appearance' ? 'grupos barra iluminación dimensiones perfiles' : id === 'adblock' ? 'anuncios rastreadores protección niveles' : id === 'autoplay' ? 'reproducción multimedia contenido' : id === 'import' ? 'chrome chromium marcadores historial' : 'buscador google inicio home url'}`
    return new RegExp(query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(text)
  }
  const visible = useMemo(() => sections.filter((item) => showSection(item.id)), [query])
  const selectedVisible = showSection(section)

  return (
    <div className="flex h-full min-h-0 bg-[#202124] text-[#e8eaed]">
      <aside className="hidden w-[250px] flex-none overflow-y-auto border-r border-white/[0.08] bg-[#202124] px-4 py-6 md:block">
        <div className="mb-8 flex items-center gap-3 px-2"><Settings2 className="text-[#a8c7fa]" size={22} /><span className="text-lg font-medium">Configuración</span></div>
        <nav aria-label="Secciones de configuración" className="space-y-1">
          {sections.map(({ id, label, icon: Icon }) => (
            <button key={id} aria-current={section === id ? 'page' : undefined} className={`flex h-10 w-full items-center gap-3 rounded-full px-4 text-left text-sm ${section === id ? 'bg-[#394457] font-medium text-[#d3e3fd]' : 'text-[#bdc1c6] hover:bg-white/[0.06]'}`} onClick={() => setSection(id)} type="button"><Icon size={17} />{label}</button>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[760px] px-6 pb-12 pt-8 sm:px-10">
          <label className="mb-8 flex h-11 max-w-[560px] items-center gap-3 rounded-full bg-[#303134] px-4 text-[#bdc1c6] focus-within:ring-2 focus-within:ring-[#a8c7fa]"><Search size={18} /><input aria-label="Buscar ajustes" className="w-full bg-transparent text-sm text-[#e8eaed] outline-none" onChange={(event) => setQuery(event.currentTarget.value)} placeholder="Buscar ajustes" type="search" /></label>
          {query.trim() && (
            <div className="mb-6 flex flex-wrap gap-2">{visible.map((item) => <button key={item.id} className="rounded-full border border-[#5f6368] px-3 py-1 text-xs text-[#d3e3fd]" onClick={() => setSection(item.id)} type="button">{item.label}</button>)}</div>
          )}
          {!selectedVisible && query.trim() ? <p className="rounded-xl border border-white/[0.08] bg-[#292a2d] px-5 py-6 text-sm text-[#bdc1c6]">No se encontraron ajustes para “{query}”.</p> : null}

          {section === 'appearance' && selectedVisible && (
            <>
              <div className="mb-7"><p className="mb-2 text-xs text-[#bdc1c6]">Tú y Navegador</p><h1 className="text-2xl font-normal">Apariencia</h1></div>
              <section><h2 className="mb-3 text-sm font-medium text-[#bdc1c6]">Apariencia</h2><div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#292a2d]"><div className="flex min-h-[82px] items-center justify-between gap-4 px-5 py-4"><div><h3 className="text-sm font-medium">Grupos de pestañas guardados</h3><p className="mt-1 text-xs text-[#bdc1c6]">Elige dónde se muestra la barra.</p></div><select aria-label="Dónde mostrar grupos" className="h-10 min-w-[240px] rounded-lg border border-[#5f6368] bg-[#292a2d] px-3 text-xs" onChange={(event) => changeDisplay(event.currentTarget.value as SavedTabGroupsBarDisplay)} value={display}>{displayOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div></div></section>
              <section className="mt-6"><h2 className="mb-3 text-sm font-medium text-[#bdc1c6]">Dimensiones y perfil</h2><div className="rounded-xl border border-white/[0.08] bg-[#292a2d] p-5"><div className="grid gap-3 sm:grid-cols-3">{profiles.map((profile) => <button key={profile.id} aria-pressed={appearance.profile === profile.id} className={`rounded-lg border p-4 text-left ${appearance.profile === profile.id ? 'border-[#a8c7fa] bg-[#394457]' : 'border-[#5f6368]'}`} onClick={() => changeAppearance({ ...APPEARANCE_PROFILES[profile.id] })} type="button"><strong className="block text-sm">{profile.title}</strong><small className="mt-1 block text-xs text-[#bdc1c6]">{profile.description}</small></button>)}</div><div className="mt-5 space-y-4">{dimensions.map((dimension) => <label key={dimension.key} className="block"><span className="text-sm">{dimension.label}</span><output className="float-right text-xs text-[#bdc1c6]">{appearance[dimension.key]} px</output><input className="mt-2 w-full" max={dimension.max} min={dimension.min} onChange={(event) => changeAppearance({ ...appearance, profile: 'custom', [dimension.key]: Number(event.currentTarget.value) })} type="range" value={appearance[dimension.key]} /></label>)}</div><p className="mt-4 text-xs text-[#9aa0a6]">Total de barras: {appearance.tabBarHeight + appearance.navigationBarHeight}px. Las medidas CSS se adaptan a la escala de Windows.</p></div></section>
              <section className="mt-6"><h2 className="mb-3 text-sm font-medium text-[#bdc1c6]">Iluminación</h2><div className="rounded-xl border border-white/[0.08] bg-[#292a2d] p-5"><h3 className="text-sm font-medium">Iluminación cinematográfica de la barra superior</h3><div className="mt-4 grid gap-3 sm:grid-cols-2">{(['css', 'canvas'] as const).map((value) => <label key={value} className="flex cursor-pointer gap-3 rounded-lg border border-[#5f6368] p-4"><input checked={cinematic === value} name="cinematic" onChange={() => changeCinematic(value)} type="radio" /><span><strong className="block text-sm">{value === 'css' ? 'Actual (CSS)' : 'Canvas del navegador'}</strong><small className="mt-1 block text-xs text-[#bdc1c6]">{value === 'css' ? 'Usa el resplandor CSS existente.' : 'Dibuja en vivo la paleta enviada por la página.'}</small></span></label>)}</div></div></section>
            </>
          )}

          {section === 'adblock' && selectedVisible && <><div className="mb-7"><h1 className="text-2xl font-normal">Protección contra anuncios</h1><p className="mt-2 text-sm text-[#bdc1c6]">Activa cualquier combinación de niveles.</p></div><section className="rounded-xl border border-white/[0.08] bg-[#292a2d] p-5"><p className="mb-4 text-sm" role="status">{adBlockStatus.state === 'loading' ? 'Cargando listas de filtros…' : adBlockStatus.message ?? 'Motor de filtros listo.'}</p><fieldset disabled={adBlockApplying} className="space-y-3">{adBlockOptions.map((option) => <label key={option.key} className={`flex cursor-pointer gap-3 rounded-lg border p-4 ${adBlockSettings[option.key] ? 'border-[#a8c7fa] bg-[#394457]' : 'border-[#5f6368]'}`}><input checked={adBlockSettings[option.key]} onChange={(event) => changeAdBlock({ ...adBlockSettings, [option.key]: event.currentTarget.checked })} type="checkbox" /><span><strong className="block text-sm">{option.title}</strong><small className="mt-1 block text-xs text-[#bdc1c6]">{option.description}</small></span></label>)}</fieldset><p className="mt-4 text-xs text-[#9aa0a6]">Se usan listas comunitarias. Al cambiar una opción, las pestañas HTTP abiertas se recargan.</p>{adBlockNotice && <p className="mt-3 text-sm text-[#a8c7fa]" role="status">{adBlockNotice}</p>}</section></>}

          {section === 'autoplay' && selectedVisible && <><div className="mb-7"><h1 className="text-2xl font-normal">Reproducción automática</h1><p className="mt-2 text-sm text-[#bdc1c6]">Controla si las páginas pueden iniciar contenido multimedia.</p></div><section className="rounded-xl border border-white/[0.08] bg-[#292a2d] p-5"><fieldset className="space-y-3">{autoplayOptions.map((option) => <label key={option.mode} className={`flex cursor-pointer gap-3 rounded-lg border p-4 ${autoplayMode === option.mode ? 'border-[#a8c7fa] bg-[#394457]' : 'border-[#5f6368]'}`}><input checked={autoplayMode === option.mode} name="autoplay" onChange={() => changeAutoplay(option.mode)} type="radio" /><span><strong className="block text-sm">{option.title}</strong><small className="mt-1 block text-xs text-[#bdc1c6]">{option.description}</small></span></label>)}</fieldset><p className="mt-4 text-xs text-[#9aa0a6]">Chromium aplica esta política. Sitios, permisos, códecs y controles del usuario todavía pueden impedir la reproducción.</p>{autoplayNotice && <p className="mt-3 text-sm text-[#a8c7fa]" role="status">{autoplayNotice}</p>}</section></>}

          {section === 'import' && selectedVisible && <><div className="mb-7"><h1 className="text-2xl font-normal">Importar navegador</h1><p className="mt-2 text-sm text-[#bdc1c6]">Selecciona un perfil y revisa los datos antes de importarlos.</p></div><BrowserImportPanel api={window.browserSettings} onImported={async () => undefined} /></>}

          {section === 'general' && selectedVisible && <><div className="mb-7"><h1 className="text-2xl font-normal">Buscador y página inicial</h1></div><section className="rounded-xl border border-white/[0.08] bg-[#292a2d]"><div className="flex justify-between border-b border-white/[0.08] px-5 py-4"><strong className="text-sm">Buscador</strong><span className="text-sm text-[#bdc1c6]">{searchEngineName}</span></div><div className="flex justify-between px-5 py-4"><strong className="text-sm">Página de inicio</strong><span className="text-sm text-[#bdc1c6]">{homeUrl || 'Nueva pestaña'}</span></div></section></>}

          {error && <div className="mt-4 rounded-lg border border-[#f28b82]/30 bg-[#f28b82]/10 px-4 py-3 text-sm text-[#ffb4ab]" role="alert"><div className="flex items-start justify-between gap-3"><p>{error}</p><button type="button" onClick={copyError} className="shrink-0 rounded-md border border-[#ffb4ab]/50 px-2 py-1 text-xs hover:bg-[#ffb4ab]/10">Copiar error</button></div>{copyNotice && <p className="mt-2 text-xs">{copyNotice}</p>}</div>}
          <div className="mt-8 flex items-start gap-3 text-xs text-[#9aa0a6]"><ChevronRight className="mt-0.5" size={15} /><p>Los cambios se guardan en el estado compartido de Navegador y se aplican inmediatamente.</p></div>
        </div>
      </main>
    </div>
  )
}

export default BrowserSettingsPage
