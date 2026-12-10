import { Component, type ReactNode } from 'react'
import { reportError } from '../lib/report'

/**
 * A screen that throws does not take the whole app down with it: the person sees what happened and
 * a way back, and the error reaches us without them having to write in.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  componentDidCatch(error: Error) {
    void reportError(error.message, error.stack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="min-h-screen flex items-center justify-center bg-white px-4">
        <div className="max-w-sm text-center">
          <h1 className="text-xl font-semibold text-gray-900">Nekaj je šlo narobe</h1>
          <p className="mt-2 text-sm leading-6 text-[#5e5e5e]">
            Stran se ni mogla prikazati. Napaka je zabeležena, poskusite znova.
          </p>
          <button type="button" onClick={() => window.location.reload()}
            className="mt-6 h-10 px-5 rounded-lg bg-[#101112] text-sm font-medium text-white hover:bg-[#2c2d30] transition-colors">
            Osveži stran
          </button>
        </div>
      </div>
    )
  }
}
