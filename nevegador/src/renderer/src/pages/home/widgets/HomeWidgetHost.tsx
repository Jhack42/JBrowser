import { homeWidgetRegistry } from './widget-registry'

interface HomeWidgetHostProps {
  enabledIds: string[]
}

function HomeWidgetHost({ enabledIds }: HomeWidgetHostProps): React.JSX.Element | null {
  const enabledWidgets = homeWidgetRegistry.filter((widget) => enabledIds.includes(widget.id))
  if (!enabledWidgets.length) return null

  return (
    <section aria-label="Widgets" className="home-widgets">
      {enabledWidgets.map(({ component: Widget, id }) => (
        <Widget key={id} />
      ))}
    </section>
  )
}

export default HomeWidgetHost
