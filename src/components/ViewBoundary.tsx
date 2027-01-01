import { Component, type ReactNode } from 'react'
import { useLang } from '../i18n/LanguageProvider'

/**
 * A view that throws takes itself off the page, not the page with it.
 *
 * One record with a shape this code does not expect - a hand-made pack whose
 * examPrediction was a string - blanked the entire site: the shell, the nav and every
 * other page went with it, because React unmounts the whole tree when a render throws
 * and nothing here caught it. A student who cannot open one lecture should lose that
 * lecture, not the site.
 */
interface State {
  failed: boolean
}

class Boundary extends Component<{ children: ReactNode; message: string; back: string }, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    // Named in the console so the cause is findable, not swallowed.
    console.error('view failed to render', error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-10">
        <div className="rounded-2xl border border-warn bg-panel p-4">
          <p className="text-[13px] font-semibold text-ink">{this.props.message}</p>
          <button
            type="button"
            className="mt-3 min-h-9 rounded-xl border border-line bg-surface px-3 text-[12px] text-ink"
            onClick={() => {
              this.setState({ failed: false })
              if (typeof window !== 'undefined') window.location.hash = '#/study'
            }}
          >
            {this.props.back}
          </button>
        </div>
      </div>
    )
  }
}

export function ViewBoundary({ children }: { children: ReactNode }) {
  const { t } = useLang()
  return (
    <Boundary message={t('studyViewCrashed')} back={t('studyViewCrashedBack')}>
      {children}
    </Boundary>
  )
}
