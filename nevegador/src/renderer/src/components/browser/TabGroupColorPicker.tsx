import type { TabGroupColor } from '../../../../preload/types'

export const tabGroupColors: { color: TabGroupColor; label: string }[] = [
  { color: 'gray', label: 'Gris' },
  { color: 'blue', label: 'Azul' },
  { color: 'red', label: 'Rojo' },
  { color: 'yellow', label: 'Amarillo' },
  { color: 'green', label: 'Verde' },
  { color: 'pink', label: 'Rosa' },
  { color: 'purple', label: 'Morado' },
  { color: 'cyan', label: 'Cian' }
]

interface TabGroupColorPickerProps {
  value: TabGroupColor
  onChange: (color: TabGroupColor) => void
}

function TabGroupColorPicker({ value, onChange }: TabGroupColorPickerProps): React.JSX.Element {
  return (
    <div aria-label="Color del grupo" className="flex flex-wrap gap-[9px] px-2.5 py-[9px]" role="group">
      {tabGroupColors.map(({ color, label }) => (
        <button
          aria-label={label}
          aria-pressed={value === color}
          className={`h-5 w-5 rounded-full border-2 border-transparent bg-[var(--group-color)] aria-pressed:border-[#f1f3f4] aria-pressed:shadow-[0_0_0_2px_#383a40] color-${color}`}
          key={color}
          onClick={() => onChange(color)}
          title={label}
          type="button"
        />
      ))}
    </div>
  )
}

export default TabGroupColorPicker
