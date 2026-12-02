/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bgMain: "#F5F5F0",
        bgSecondary: "#ECEEE9",
        bgElevated: "#FAFAF7",
        textPrimary: "#17231F",
        textSecondary: "#626C65",
        brandAccent: "#176B50",
        brandHover: "#11543E",
        borderSubtle: "#DCE1DA",
        darkIndustrial: "#14241E",
        statusSuccess: "#247A50",
        statusWarning: "#A96B16",
        statusCritical: "#B63A3A",
      },
      fontFamily: {
        sans: ['"Source Sans 3"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        heading: ['"Manrope"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};
