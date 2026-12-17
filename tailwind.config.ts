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
        ink: "#403836",
        muted: "#756D67",
        line: "#C6C0B8",
        canvas: "#F5F4F0",
        surface: "#EEEAE3",
        "surface-soft": "#EAE5DD",
        accent: "#C7603C",
        "accent-strong": "#A64B31",
        "accent-soft": "#F8C0A9",
        peach: "#E9A98F"
      },
      boxShadow: {
        panel: "0 1px 2px rgba(64, 56, 54, 0.035), 0 8px 24px rgba(64, 56, 54, 0.035)"
      }
    }
  },
  plugins: []
} satisfies Config;