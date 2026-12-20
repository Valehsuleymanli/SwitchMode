/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Segoe UI Variable"',
          '"Segoe UI"',
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
      },
      colors: {
        fluent: {
          bgLight: "#F3F3F3",
          surfaceLight: "#FFFFFF",
          cardLight: "#FBFBFB",
          borderLight: "#E5E5E5",
          bgDark: "#202020",
          surfaceDark: "#272727",
          cardDark: "#2D2D2D",
          borderDark: "#3A3A3A",
          accent: "#0067C0",
          accentDark: "#60CDFF",
        },
      },
      boxShadow: {
        fluent: "0 2px 8px rgba(0, 0, 0, 0.08)",
        "fluent-lg": "0 8px 24px rgba(0, 0, 0, 0.16)",
      },
    },
  },
  plugins: [],
};
