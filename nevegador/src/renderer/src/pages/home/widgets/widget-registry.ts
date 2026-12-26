import type { ComponentType } from 'react'

export interface HomeWidgetDefinition {
  id: string
  title: string
  component: ComponentType
  enabledByDefault: boolean
}

export const homeWidgetRegistry: HomeWidgetDefinition[] = []
