import { Palette, Sparkles } from 'lucide-react'

interface HomeFooterProps {
  backgroundName: string
  onCustomize: () => void
}

function HomeFooter({ backgroundName, onCustomize }: HomeFooterProps): React.JSX.Element {
  return (
    <div className="relative z-[1] flex min-h-[37px] items-center gap-2 text-[11px] text-[#dce2f0]/62">
      <Sparkles size={14} />
      <span>Fondo · {backgroundName}</span>
      <button
        aria-label="Personalizar página principal"
        className="ml-2 inline-flex items-center gap-1.5 rounded-2xl border border-transparent px-2.5 py-[7px] text-[11px] text-[#e5eaf6]/78 transition hover:bg-white/10 hover:text-white"
        onClick={onCustomize}
        type="button"
      >
        <Palette size={14} />
        Personalizar
      </button>
    </div>
  )
}

export default HomeFooter
