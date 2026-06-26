import React, { Component, type ReactNode, type ReactElement, useState, useCallback, createContext, useContext } from 'react';
import { Button } from './ui/shadcn-compat';

// ============================================================================
// Types
// ============================================================================

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

interface ErrorBoundaryContextValue {
  error: Error | null;
  reset: () => void;
}

// ============================================================================
// Context for useErrorBoundary hook
// ============================================================================

const ErrorBoundaryContext = createContext<ErrorBoundaryContextValue | null>(null);

// ============================================================================
// Inline Fallback UI Component (per UI-SPEC D-08)
// ============================================================================

function InlineFallback({ message, onReset }: { message: string; onReset: () => void }) {
  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e4e4e7',
        borderRadius: '8px',
        padding: '16px',
        margin: '16px 0',
        maxWidth: '100%',
      }}
    >
      <div
        style={{
          color: '#ef4444',
          fontSize: '16px',
          fontWeight: 600,
          marginBottom: '8px',
        }}
      >
        加载失败
      </div>
      <div
        style={{
          color: '#6b7280',
          fontSize: '14px',
          marginBottom: '16px',
        }}
      >
        {message}
      </div>
      <Button
        onClick={onReset}
        style={{
          padding: '8px 16px',
          height: 'auto',
        }}
      >
        重试
      </Button>
    </div>
  );
}

// ============================================================================
// useErrorBoundary Hook
// ============================================================================

/**
 * Hook for accessing error boundary state and reset function.
 * Must be used within an ErrorBoundary component.
 */
export function useErrorBoundary(): ErrorBoundaryContextValue {
  const context = useContext(ErrorBoundaryContext);
  if (!context) {
    throw new Error('useErrorBoundary must be used within an ErrorBoundary component');
  }
  return context;
}

// ============================================================================
// ErrorBoundary Function Component (with inline fallback per D-08)
// ============================================================================

interface FunctionErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactElement | null;
}

/**
 * Function component ErrorBoundary with inline fallback UI.
 * Uses internal class component for actual error catching.
 */
export function ErrorBoundary({ children, fallback = null }: FunctionErrorBoundaryProps): ReactElement {
  const [errorInfo, setErrorInfo] = useState<ErrorBoundaryState>({
    hasError: false,
    error: null,
  });

  const reset = useCallback(() => {
    setErrorInfo({ hasError: false, error: null });
  }, []);

  if (errorInfo.hasError) {
    return fallback || (
      <InlineFallback
        message={errorInfo.error?.message || '请稍后重试或刷新页面'}
        onReset={reset}
      />
    );
  }

  return (
    <ErrorBoundaryContext.Provider value={{ error: errorInfo.error, reset }}>
      <ErrorBoundaryCore onError={(error) => setErrorInfo({ hasError: true, error })}>
        {children}
      </ErrorBoundaryCore>
    </ErrorBoundaryContext.Provider>
  );
}

// ============================================================================
// ErrorBoundaryCore: Internal class component that catches errors
// ============================================================================

interface ErrorBoundaryCoreProps {
  children: ReactNode;
  onError: (error: Error) => void;
}

interface ErrorBoundaryCoreState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundaryCore extends Component<ErrorBoundaryCoreProps, ErrorBoundaryCoreState> {
  state: ErrorBoundaryCoreState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryCoreState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      // Trigger the parent's error state update
      this.props.onError(this.state.error || new Error('Unknown error'));
      return null;
    }
    return this.props.children;
  }
}

// ============================================================================
// withErrorBoundary HOC
// ============================================================================

interface WithErrorBoundaryProps {
  fallback?: ReactElement | null;
}

/**
 * HOC for wrapping a component with ErrorBoundary.
 * Usage: const WrappedComponent = withErrorBoundary(Component, fallback);
 */
export function withErrorBoundary<P extends object>(
  Component: React.ComponentType<P>,
  fallback?: ReactElement | null
): React.ComponentType<P & WithErrorBoundaryProps> {
  return function WrappedComponent(props: P) {
    return (
      <ErrorBoundary fallback={fallback}>
        <Component {...props} />
      </ErrorBoundary>
    );
  };
}

// ============================================================================
// Class ErrorBoundary for backward compatibility (App.tsx)
// ============================================================================

interface ClassErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactElement | null;
}

interface ClassErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * Class component ErrorBoundary for backward compatibility with App.tsx.
 * Provides the same API as the original ErrorBoundary.
 */
export class ClassErrorBoundary extends Component<ClassErrorBoundaryProps, ClassErrorBoundaryState> {
  state: ClassErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ClassErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  resetError = (): void => {
    this.setState({ hasError: false, error: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback || (
        <InlineFallback
          message={this.state.error?.message || '请稍后重试或刷新页面'}
          onReset={this.resetError}
        />
      );
    }
    return this.props.children;
  }
}
