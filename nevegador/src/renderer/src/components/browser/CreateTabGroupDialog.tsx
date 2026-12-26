import { useState } from 'react'
import type { TabGroupColor } from '../../../../preload/types'
import TabGroupColorPicker from './TabGroupColorPicker'

interface CreateTabGroupDialogProps {
  title?: string
  color?: TabGroupColor
  onCancel: () => void
  onSave: (title: string, color: TabGroupColor) => void
  error?: string
}

function CreateTabGroupDialog({
  title = '',
  color = 'blue',
  onCancel,
  onSave,
  error
}: CreateTabGroupDialogProps): React.JSX.Element {
  const [name, setName] = useState(title)
  const [selectedColor, setSelectedColor] = useState(color)

  return (
    <div
      className="fixed inset-0 z-[30] grid place-items-center bg-black/[0.46] [-webkit-app-region:no-drag]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <form
        aria-label={title ? 'Cambiar nombre del grupo' : 'Crear grupo de pestañas'}
        className="grid w-[min(360px,calc(100%_-_32px))] gap-3 rounded-[15px] border border-[#484a50] bg-[#292a2e] p-[22px] shadow-[0_20px_60px_rgba(0,0,0,0.5)] animate-[menu-in_140ms_ease-out]"
        onSubmit={(event) => {
          event.preventDefault()
          if (name.trim()) onSave(name.trim(), selectedColor)
        }}
      >
        <h2 className="mb-1 text-base font-medium">{title ? 'Editar grupo' : 'Nuevo grupo de pestañas'}</h2>
        <label className="text-[11px] text-[#b6bbc3]" htmlFor="tab-group-name">Nombre del grupo</label>
        <input
          autoFocus
          className="h-[38px] rounded-lg border border-[#484a50] bg-[#202124] px-[11px] text-[13px] text-[#e8eaed] outline-0 focus:border-[#728ed8]"
          id="tab-group-name"
          maxLength={40}
          onChange={(event) => setName(event.currentTarget.value)}
          placeholder="Nombre del grupo"
          value={name}
        />
        <label className="text-[11px] text-[#b6bbc3]">Color</label>
        <TabGroupColorPicker onChange={setSelectedColor} value={selectedColor} />
        {error && (
          <p className="text-xs text-[#ffb6b6]" role="alert">
            {error}
          </p>
        )}
        <div className="mt-[5px] flex justify-end gap-2">
          <button className="h-[33px] rounded-[7px] border-0 bg-transparent px-[13px] text-xs text-[#c9cdd4]" onClick={onCancel} type="button">
            Cancelar
          </button>
          <button className="h-[33px] rounded-[7px] border-0 bg-[#a8bbff] px-[13px] text-xs font-semibold text-[#17213a] disabled:cursor-default disabled:opacity-50" disabled={!name.trim()} type="submit">
            Guardar
          </button>
        </div>
      </form>
    </div>
  )
}

export default CreateTabGroupDialog
