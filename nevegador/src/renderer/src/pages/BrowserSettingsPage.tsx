import { useEffect, useState } from 'react'
import { ChevronRight, MonitorCog, Search, Settings2 } from 'lucide-react'
import type {
  CinematicLightingRenderer,
  SavedTabGroupsBarDisplay
} from '../../../preload/types'

const displayOptions: {
  value: SavedTabGroupsBarDisplay
  label: string
  description: string
}[] = [
  {
    value: 'home',
    label: 'Mostrar solo en la página principal',
    description: 'Los grupos guardados aparecerán únicamente al abrir una pestaña nueva.'
  },
  {
    value: 'all',
    label: 'Mostrar en todas las páginas',
    description: 'La barra de grupos estará disponible debajo de la barra de direcciones.'
  }
]

function BrowserSettingsPage(): React.JSX.Element {
  const [display, setDisplay] = useState<SavedTabGroupsBarDisplay>('home')
  const [cinematicLightingRenderer, setCinematicLightingRenderer] =
    useState<CinematicLightingRenderer>('css')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')

  useEffect(() => {
    let active = true
    const unsubscribeDisplay =
      window.browserSettings.onSavedTabGroupsBarDisplayUpdated((nextDisplay) => {
        if (active) setDisplay(nextDisplay)
      })
    const unsubscribeCinematicLighting =
      window.browserSettings.onCinematicLightingRendererUpdated((renderer) => {
        if (active) setCinematicLightingRenderer(renderer)
      })
    void window.browserSettings
      .getSavedTabGroupsBarDisplay()
      .then((savedDisplay) => {
        if (active) setDisplay(savedDisplay)
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'No se pudo cargar la configuración de los grupos guardados.'
          )
        }
      })
    void window.browserSettings
      .getCinematicLightingRenderer()
      .then((renderer) => {
        if (active) setCinematicLightingRenderer(renderer)
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'No se pudo cargar la opción de iluminación cinematográfica.'
          )
        }
      })
    return () => {
      active = false
      unsubscribeDisplay()
      unsubscribeCinematicLighting()
    }
  }, [])

  const changeDisplay = (nextDisplay: SavedTabGroupsBarDisplay): void => {
    setError('')
    void window.browserSettings
      .setSavedTabGroupsBarDisplay(nextDisplay)
      .catch((cause: unknown) =>
        setError(
          cause instanceof Error
            ? cause.message
            : 'No se pudo guardar la configuración de los grupos guardados.'
        )
      )
  }
  const changeCinematicLightingRenderer = (
    renderer: CinematicLightingRenderer
  ): void => {
    setError('')
    void window.browserSettings
      .setCinematicLightingRenderer(renderer)
      .catch((cause: unknown) =>
        setError(
          cause instanceof Error
            ? cause.message
            : 'No se pudo guardar la opción de iluminación cinematográfica.'
        )
      )
  }
  const showSavedGroupSetting =
    !query.trim() || /grupo|guardad|barra|apariencia/i.test(query.trim())
  const showCinematicLightingSetting =
    !query.trim() || /iluminación|cinematográfica|canvas|barra|apariencia/i.test(query.trim())

  return (
    <div className="flex h-full min-h-0 bg-[#202124] text-[#e8eaed]">
      <aside className="hidden w-[250px] flex-none overflow-y-auto border-r border-white/[0.08] bg-[#202124] px-4 py-6 md:block">
        <div className="mb-8 flex items-center gap-3 px-2">
          <Settings2 aria-hidden="true" className="text-[#a8c7fa]" size={22} />
          <span className="text-lg font-medium">Configuración</span>
        </div>
        <nav aria-label="Secciones de configuración">
          <button
            aria-current="page"
            className="flex h-10 w-full items-center gap-3 rounded-full bg-[#394457] px-4 text-left text-sm font-medium text-[#d3e3fd]"
            type="button"
          >
            <MonitorCog aria-hidden="true" size={17} />
            Apariencia
          </button>
        </nav>
      </aside>

      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[760px] px-6 pb-12 pt-8 sm:px-10">
          <label className="mb-8 flex h-11 max-w-[560px] items-center gap-3 rounded-full bg-[#303134] px-4 text-[#bdc1c6] focus-within:ring-2 focus-within:ring-[#a8c7fa]">
            <Search aria-hidden="true" size={18} />
            <input
              aria-label="Buscar ajustes"
              className="w-full border-0 bg-transparent text-sm text-[#e8eaed] outline-none placeholder:text-[#bdc1c6]"
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="Buscar ajustes"
              type="search"
            />
          </label>

          <div className="mb-7">
            <p className="mb-2 text-xs text-[#bdc1c6]">Tú y Navegador</p>
            <h1 className="text-2xl font-normal tracking-[0.01em]">Apariencia</h1>
          </div>

          {showSavedGroupSetting ? (
            <section aria-labelledby="saved-groups-title">
              <h2 className="mb-3 text-sm font-medium text-[#bdc1c6]">Apariencia</h2>
              <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#292a2d]">
                <div className="flex min-h-[82px] flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-[220px] flex-1">
                    <h3 className="text-sm font-medium text-[#e8eaed]" id="saved-groups-title">
                      Grupos de pestañas guardados
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-[#bdc1c6]">
                      Elige dónde se muestra la barra de grupos.
                    </p>
                  </div>
                  <select
                    aria-label="Dónde mostrar los grupos de pestañas guardados"
                    className="h-10 min-w-[240px] rounded-lg border border-[#5f6368] bg-[#292a2d] px-3 text-xs text-[#e8eaed] outline-none transition focus:border-[#a8c7fa] focus:ring-1 focus:ring-[#a8c7fa]"
                    onChange={(event) => {
                      const option = displayOptions.find(
                        ({ value }) => value === event.currentTarget.value
                      )
                      if (option) changeDisplay(option.value)
                    }}
                    value={display}
                  >
                    {displayOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>
          ) : !showCinematicLightingSetting ? (
            <p className="rounded-xl border border-white/[0.08] bg-[#292a2d] px-5 py-6 text-sm text-[#bdc1c6]">
              No se encontraron ajustes para “{query}”.
            </p>
          ) : null}

          {showCinematicLightingSetting && (
            <section className="mt-6" aria-labelledby="cinematic-lighting-title">
              <h2 className="mb-3 text-sm font-medium text-[#bdc1c6]">Iluminación</h2>
              <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#292a2d]">
                <div className="px-5 py-4">
                  <h3 className="text-sm font-medium text-[#e8eaed]" id="cinematic-lighting-title">
                    Iluminación cinematográfica de la barra superior
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-[#bdc1c6]">
                    Elige cómo Navegador muestra los colores enviados por la página activa.
                  </p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#5f6368] p-4">
                      <input
                        checked={cinematicLightingRenderer === 'css'}
                        className="mt-0.5"
                        name="cinematic-lighting-renderer"
                        onChange={() => changeCinematicLightingRenderer('css')}
                        type="radio"
                        value="css"
                      />
                      <span>
                        <strong className="block text-sm text-[#e8eaed]">Actual (CSS)</strong>
                        <small className="mt-1 block text-xs leading-5 text-[#bdc1c6]">
                          Usa el resplandor CSS existente con los colores enviados por el sitio.
                        </small>
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#5f6368] p-4">
                      <input
                        checked={cinematicLightingRenderer === 'canvas'}
                        className="mt-0.5"
                        name="cinematic-lighting-renderer"
                        onChange={() => changeCinematicLightingRenderer('canvas')}
                        type="radio"
                        value="canvas"
                      />
                      <span>
                        <strong className="block text-sm text-[#e8eaed]">
                          Canvas del navegador
                        </strong>
                        <small className="mt-1 block text-xs leading-5 text-[#bdc1c6]">
                          Dibuja en vivo la paleta y el modo enviados por la página, solo en la barra
                          superior.
                        </small>
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            </section>
          )}

          {error && (
            <p
              className="mt-4 rounded-lg border border-[#f28b82]/30 bg-[#f28b82]/10 px-4 py-3 text-sm text-[#ffb4ab]"
              role="alert"
            >
              {error}
            </p>
          )}

          <div className="mt-8 flex items-start gap-3 text-xs leading-5 text-[#9aa0a6]">
            <ChevronRight aria-hidden="true" className="mt-0.5 flex-none" size={15} />
            <p>
              Los grupos guardados se conservan al abrirlos. Puedes quitarlos desde la barra con el
              botón de eliminar.
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}

export default BrowserSettingsPage
