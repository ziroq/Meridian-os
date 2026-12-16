import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["DM Sans", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Manrope", "DM Sans", "ui-sans-serif", "system-ui", "sans-serif"]
      },
      colors: {
        ink: "#20212A",
        muted: "#737583",
        line: "#E9E9EE",
        canvas: "#F8F8FA",
        accent: "#7457A6",
        "accent-soft": "#F1EDF7"
      },
      boxShadow: {
        panel: "0 1px 2px rgba(20, 20, 35, 0.04), 0 8px 24px rgba(20, 20, 35, 0.03)"
      }
    }
  },
  plugins: []
} satisfies Config;