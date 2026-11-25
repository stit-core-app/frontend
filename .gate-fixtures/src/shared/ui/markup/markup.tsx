export function IconButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" onClick={onClose}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" />
      </svg>
    </button>
  )
}

export function NoAlt({ src }: { src: string }) {
  return <img src={src} />
}

export function Html({ html }: { html: string }) {
  return <div dangerouslySetInnerHTML={{ __html: html }} />
}
