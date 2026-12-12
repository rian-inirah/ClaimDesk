import { useEffect } from 'react'
import { formatBytes, formatDateTime } from '../lib/format.js'

export default function PhotoLightbox({ photo, onClose }) {
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!photo) return null

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={photo.filename}
      onClick={onClose}
    >
      <button type="button" className="lightbox__close" onClick={onClose}>
        Close ✕
      </button>
      {/* stopPropagation so clicking the image doesn't close */}
      <img src={photo.src} alt={photo.filename} onClick={(e) => e.stopPropagation()} />
      <div className="lightbox__caption">
        <span>{photo.filename}</span>
        <span>Uploaded {formatDateTime(photo.uploaded_at)}</span>
        <span>{formatBytes(photo.size_bytes)}</span>
      </div>
    </div>
  )
}
