import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error?: Error;
}

/**
 * Shows a readable message instead of a blank window when a screen fails to draw.
 * React only offers this as a class component, so this is the one class in the interface.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, State> {
  override state: State = {};

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidUpdate(prev: { resetKey: string }): void {
    if (prev.resetKey !== this.props.resetKey && this.state.error)
      this.setState({ error: undefined });
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Only the error and component names are logged, never recorded content.
    console.error(
      `Screen failed: ${error.name}: ${error.message}`,
      info.componentStack?.split('\n')[1],
    );
  }

  override render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="screen-error" role="alert">
        <h2>This screen could not be shown.</h2>
        <p>
          Something in this recording is not handled yet. Open another recording, or start a new
          one. Your recordings are safe.
        </p>
        <p className="mono screen-error-detail">{this.state.error.message}</p>
      </div>
    );
  }
}
