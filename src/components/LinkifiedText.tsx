import { parseTextSegments } from '../lib/links'

/**
 * Muestra un texto conservando sus saltos de línea y convierte los enlaces
 * http/https en anclas que se abren en otra pestaña. Los esquemas peligrosos
 * se descartan en `parseTextSegments`.
 */
export function LinkifiedText({ text, className }: { text: string; className?: string }) {
  const segments = parseTextSegments(text)

  return (
    <p className={className}>
      {segments.map((segment, index) =>
        segment.type === 'link' ? (
          <a
            key={index}
            href={segment.href}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            className="break-words font-medium text-brand underline decoration-brand/40 underline-offset-2 transition-colors hover:text-white"
          >
            {segment.value}
          </a>
        ) : (
          <span key={index}>{segment.value}</span>
        ),
      )}
    </p>
  )
}
