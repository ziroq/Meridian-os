import type { Config } from "tailwindcss";

// Colours are design tokens: each is a CSS variable holding RGB channels, so the
// same class names render the light or dark theme depending on the root class.
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["Instrument Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Newsreader", "Georgia", "serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"]
      },
      colors: {
        ink: token("c-ink"),
        muted: token("c-muted"),
        line: token("c-line"),
        canvas: token("c-canvas"),
        surface: token("c-surface"),
        "surface-soft": token("c-surface-soft"),
        accent: token("c-accent"),
        "accent-strong": token("c-accent-strong"),
        "accent-soft": token("c-accent-soft"),
        peach: token("c-peach"),
        "danger-bg": token("c-danger-bg"),
        "danger-ink": token("c-danger-ink")
      },
      boxShadow: {
        panel: "0 1px 2px rgba(0, 0, 0, 0.12), 0 8px 24px rgba(0, 0, 0, 0.10)"
      }
    }
  },
  plugins: []
} satisfies Config;
