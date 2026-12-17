import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Instrument Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Newsreader", "Georgia", "serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"]
      },
      colors: {
        ink: "#302B26",
        muted: "#817A70",
        line: "#E6E0D7",
        canvas: "#F7F5F0",
        surface: "#FFFEFC",
        "surface-soft": "#F1EEE7",
        accent: "#C45F3D",
        "accent-strong": "#A94E31",
        "accent-soft": "#F3E1D7",
        peach: "#E8B49B"
      },
      boxShadow: {
        panel: "0 1px 2px rgba(48, 43, 38, 0.035), 0 8px 24px rgba(48, 43, 38, 0.035)"
      }
    }
  },
  plugins: []
} satisfies Config;