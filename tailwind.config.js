/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        fluxon: {
          bg: "var(--bg-canvas)",
          surface: "var(--bg-panel)",
          elevated: "var(--bg-elevated)",
          border: "var(--border-subtle)",
          text: "var(--text-primary)",
          muted: "var(--text-muted)",
          dim: "var(--text-dim)",
          accent: "var(--accent-primary)",
          accentHover: "var(--accent-hover)",
          success: "var(--status-success)",
          warning: "var(--status-warning)",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        mono: ["var(--font-mono)"],
      },
    },
  },
  plugins: [],
};
