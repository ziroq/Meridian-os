import React from "react";

type CapturedError = {
  id: string;
  kind: string;
  message: string;
  fileName: string;
  line: string;
  stack: string;
};

type BoundaryState = {
  fatalReactError: boolean;
  errors: CapturedError[];
};

function errorDetails(
  kind: string,
  reason: unknown,
  source = "",
  line = "",
  column = "",
  componentStack = ""
): CapturedError {
  const value = reason instanceof Error ? reason : null;
  let message = "";
  let stack = "";

  if (value) {
    message = value.message || value.name || "Unknown error";
    stack = value.stack || "";
  } else if (typeof reason === "string") {
    message = reason;
  } else if (reason && typeof reason === "object") {
    const record = reason as Record<string, unknown>;
    message = typeof record.message === "string" ? record.message : "";
    stack = typeof record.stack === "string" ? record.stack : "";
    if (!message) {
      try { message = JSON.stringify(reason); } catch { message = String(reason); }
    }
  } else {
    message = String(reason ?? "Unknown error");
  }

  if (!message) message = "Unknown error";
  const fileName =
    source ||
    (value && typeof (value as Error & { fileName?: string }).fileName === "string"
      ? (value as Error & { fileName?: string }).fileName!
      : "");
  const location = line
    ? column ? `${line}:${column}` : line
    : "";
  const fullStack = [stack, componentStack ? `React component stack:\n${componentStack}` : ""]
    .filter(Boolean)
    .join("\n\n");

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    kind,
    message,
    fileName,
    line: location,
    stack: fullStack
  };
}

function formatErrors(errors: CapturedError[]): string {
  return errors.map((error, index) => [
    `[Error ${index + 1}] ${error.kind}`,
    `Message: ${error.message}`,
    `File: ${error.fileName || "Not provided by browser"}`,
    `Line/column: ${error.line || "Not provided by browser"}`,
    `Stack trace:`,
    error.stack || "No stack trace was provided."
  ].join("\n")).join("\n\n------------------------------\n\n");
}

export default class GlobalErrorBoundary extends React.Component<
  React.PropsWithChildren,
  BoundaryState
> {
  state: BoundaryState = { fatalReactError: false, errors: [] };

  private previousOnError: OnErrorEventHandler | null = null;
  private installedOnError: OnErrorEventHandler | null = null;

  static getDerivedStateFromError(): Partial<BoundaryState> {
    return { fatalReactError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    this.addError(errorDetails(
      "React component crash",
      error,
      (error as Error & { fileName?: string }).fileName || "",
      "",
      "",
      info.componentStack || ""
    ));
  }

  componentDidMount() {
    this.previousOnError = window.onerror;
    this.installedOnError = (message, source, lineno, colno, error) => {
      this.addError(errorDetails(
        "Uncaught browser error",
        error || message,
        source || "",
        String(lineno || ""),
        String(colno || "")
      ));

      if (typeof this.previousOnError === "function") {
        return this.previousOnError.call(window, message, source, lineno, colno, error);
      }
      return false;
    };
    window.onerror = this.installedOnError;
    window.addEventListener("unhandledrejection", this.handleUnhandledRejection);
    window.addEventListener("error", this.handleResourceError, true);
  }

  componentWillUnmount() {
    window.removeEventListener("unhandledrejection", this.handleUnhandledRejection);
    window.removeEventListener("error", this.handleResourceError, true);
    if (window.onerror === this.installedOnError) {
      window.onerror = this.previousOnError;
    }
  }

  private addError = (error: CapturedError) => {
    this.setState(current => ({
      errors: [...current.errors, error].slice(-10)
    }));
  };

  private handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    this.addError(errorDetails("Unhandled promise rejection", event.reason));
  };

  private handleResourceError = (event: Event) => {
    const target = event.target;
    if (!target || target === window || !(target instanceof Element)) return;

    const element = target as Element & { src?: string; href?: string };
    const fileName = element.src || element.href || "";
    const tagName = element.tagName.toLowerCase();
    const description = fileName
      ? `Failed to load ${tagName}: ${fileName}`
      : `A ${tagName} resource failed to load.`;

    this.addError(errorDetails(
      "Resource load failure",
      description,
      fileName
    ));
  };

  private copyErrors = async () => {
    const text = formatErrors(this.state.errors);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
  };

  render() {
    const { fatalReactError, errors } = this.state;

    return (
      <>
        {!fatalReactError && this.props.children}
        {errors.length > 0 && (
          <section
            role="alert"
            aria-live="assertive"
            aria-label="Meridian application error details"
            style={{
              position: "fixed",
              inset: "0",
              zIndex: 2147483647,
              overflowY: "auto",
              background: "#B00020",
              color: "#FFFFFF",
              padding: "max(16px, env(safe-area-inset-top)) 16px max(20px, env(safe-area-inset-bottom))",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace"
            }}
          >
            <div style={{ maxWidth: 900, margin: "0 auto" }}>
              <h1 style={{ fontSize: 22, lineHeight: 1.25, fontWeight: 800, margin: "4px 0 8px" }}>
                Meridian application error
              </h1>
              <p style={{ fontSize: 13, lineHeight: 1.5, margin: "0 0 16px" }}>
                An application error was captured. Copy the details below for debugging.
              </p>
              <button
                type="button"
                onClick={() => void this.copyErrors()}
                style={{
                  minHeight: 44,
                  padding: "10px 16px",
                  border: "2px solid #FFFFFF",
                  borderRadius: 8,
                  background: "#FFFFFF",
                  color: "#8B0019",
                  fontSize: 14,
                  fontWeight: 800,
                  cursor: "pointer",
                  marginBottom: 16
                }}
              >
                Copy Error
              </button>
              <div style={{ display: "grid", gap: 12 }}>
                {errors.map((error, index) => (
                  <article
                    key={error.id}
                    style={{
                      border: "1px solid rgba(255,255,255,.65)",
                      borderRadius: 8,
                      padding: 12,
                      background: "rgba(35,0,8,.28)"
                    }}
                  >
                    <h2 style={{ fontSize: 13, fontWeight: 800, margin: "0 0 10px" }}>
                      {index + 1}. {error.kind}
                    </h2>
                    <p style={{ fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: "0 0 8px" }}>
                      <strong>Message:</strong> {error.message}
                    </p>
                    <p style={{ fontSize: 12, lineHeight: 1.5, overflowWrap: "anywhere", margin: "0 0 8px" }}>
                      <strong>File:</strong> {error.fileName || "Not provided by browser"}
                      {error.line ? ` (line/column ${error.line})` : ""}
                    </p>
                    <pre style={{
                      fontSize: 11,
                      lineHeight: 1.5,
                      whiteSpace: "pre-wrap",
                      overflowWrap: "anywhere",
                      maxHeight: "36vh",
                      overflowY: "auto",
                      margin: 0
                    }}>
                      {error.stack || "No stack trace was provided."}
                    </pre>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}
      </>
    );
  }
}
