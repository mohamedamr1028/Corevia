import type { ReactNode } from 'react'
import { translate } from '../i18n'
import { useApp } from '../store/AppContext'

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const { language } = useApp()
  if (!open) return null
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal${wide ? ' modal-wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="section-title">
          <h3>{title}</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            {translate(language, 'close')}
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
