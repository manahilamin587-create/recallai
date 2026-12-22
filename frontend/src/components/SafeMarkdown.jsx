import ReactMarkdown from 'react-markdown'
import { safeExternalUrl } from '../lib/safeUrl'

export default function SafeMarkdown({ children }) {
  return (
    <ReactMarkdown
      urlTransform={(url) => safeExternalUrl(url) || ''}
      components={{
        a: ({ href, children: linkChildren }) => {
          const safeHref = safeExternalUrl(href)
          if (!safeHref) return <span>{linkChildren}</span>
          return (
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand underline"
            >
              {linkChildren}
            </a>
          )
        },
      }}
    >
      {children}
    </ReactMarkdown>
  )
}
