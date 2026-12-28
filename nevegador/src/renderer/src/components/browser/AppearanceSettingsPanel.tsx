import {
  APPEARANCE_PROFILES,
  type CinematicLightingRenderer,
  type BrowserAppearanceSettings,
  type BrowserChromeProfile
} from './appearance-settings'

interface AppearanceSettingsPanelProps {
  settings: BrowserAppearanceSettings
  onChange: (settings: BrowserAppearanceSettings) => void
  cinematicLightingRenderer: CinematicLightingRenderer
  onCinematicLightingRendererChange: (renderer: CinematicLightingRenderer) => void
}

const profiles: {
  id: Exclude<BrowserChromeProfile, 'custom'>
  title: string
  description: string
}[] = [
  { id: 'compact', title: 'Compacto', description: 'Más espacio para las páginas.' },
  { id: 'normal', title: 'Normal', description: 'Proporciones similares a Chrome en Windows.' },
  { id: 'comfortable', title: 'Cómodo', description: 'Controles y espacios más amplios.' }
]

const dimensions: {
  key: Exclude<keyof BrowserAppearanceSettings, 'profile'>
  label: string
  min: number
  max: number
}[] = [
  { key: 'tabBarHeight', label: 'Altura de la barra de pestañas', min: 30, max: 48 },
  { key: 'navigationBarHeight', label: 'Altura de la barra de navegación', min: 36, max: 56 },
  { key: 'iconSize', label: 'Tamaño de los iconos', min: 12, max: 22 },
  { key: 'spacing', label: 'Espaciado entre elementos', min: 0, max: 16 },
  { key: 'buttonSize', label: 'Tamaño de los botones', min: 24, max: 40 }
]

function AppearanceSettingsPanel({
  settings,
  onChange,
  cinematicLightingRenderer,
  onCinematicLightingRendererChange
}: AppearanceSettingsPanelProps): React.JSX.Element {
  return (
    <section className="appearance-settings-card">
      <div className="appearance-settings-heading">
        <div>
          <h2>Apariencia</h2>
          <p>Personaliza las dimensiones de las barras superiores.</p>
        </div>
        <span className="appearance-total-height">
          Total: {settings.tabBarHeight + settings.navigationBarHeight}px
        </span>
      </div>
      <div aria-label="Perfil de apariencia" className="appearance-profiles" role="group">
        {profiles.map((profile) => (
          <button
            aria-pressed={settings.profile === profile.id}
            className={`appearance-profile${settings.profile === profile.id ? ' selected' : ''}`}
            key={profile.id}
            onClick={() => onChange({ ...APPEARANCE_PROFILES[profile.id] })}
            type="button"
          >
            <strong>{profile.title}</strong>
            <span>{profile.description}</span>
          </button>
        ))}
      </div>
      <fieldset className="appearance-dimensions">
        <legend>Personalización manual</legend>
        {dimensions.map((dimension) => (
          <label className="appearance-dimension" key={dimension.key}>
            <span>{dimension.label}</span>
            <output htmlFor={`appearance-${dimension.key}`}>{settings[dimension.key]} px</output>
            <input
              id={`appearance-${dimension.key}`}
              max={dimension.max}
              min={dimension.min}
              onChange={(event) =>
                onChange({
                  ...settings,
                  profile: 'custom',
                  [dimension.key]: Number(event.currentTarget.value)
                })
              }
              type="range"
              value={settings[dimension.key]}
            />
          </label>
        ))}
      </fieldset>
      <p className="appearance-settings-note">
        Las medidas están expresadas en píxeles CSS; Windows las adapta según la escala de pantalla.
      </p>
      <fieldset className="autoplay-options">
        <legend>Iluminación de la barra superior</legend>
        <label className={`autoplay-option${cinematicLightingRenderer === 'css' ? ' selected' : ''}`}>
          <input
            checked={cinematicLightingRenderer === 'css'}
            name="cinematic-lighting-renderer"
            onChange={() => onCinematicLightingRendererChange('css')}
            type="radio"
            value="css"
          />
          <span className="autoplay-option-copy">
            <strong>Actual (CSS)</strong>
            <small>Usa el resplandor CSS existente con los colores enviados por el sitio.</small>
          </span>
        </label>
        <label className={`autoplay-option${cinematicLightingRenderer === 'canvas' ? ' selected' : ''}`}>
          <input
            checked={cinematicLightingRenderer === 'canvas'}
            name="cinematic-lighting-renderer"
            onChange={() => onCinematicLightingRendererChange('canvas')}
            type="radio"
            value="canvas"
          />
          <span className="autoplay-option-copy">
            <strong>Canvas del navegador</strong>
            <small>Renderiza en vivo la paleta y el modo que envía el sitio, solo en las barras superiores.</small>
          </span>
        </label>
      </fieldset>
    </section>
  )
}

export default AppearanceSettingsPanel
