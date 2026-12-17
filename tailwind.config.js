/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,md}",
    "./components/**/*.{js,ts,jsx,tsx,md}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#d89a4a',
        secondary: '#b87938',
        success: '#10b981',
        warning: '#f59e0b',
        danger: '#ef4444',
        slate: {
          50: '#f8f5ef', 100: '#f0e9dd', 200: '#ded3c2', 300: '#c5b59e', 400: '#aa987f',
          500: '#89785f', 600: '#6d5e4b', 700: '#40382f', 800: '#29241f', 900: '#191613', 950: '#110f0d'
        },
        blue: {
          50: '#fbf4e9', 100: '#f6e8d1', 200: '#edcf9f', 300: '#e2b572', 400: '#d89a4a',
          500: '#c88434', 600: '#a86828', 700: '#855122', 800: '#69421a', 900: '#523516', 950: '#2d1d0d'
        },
        indigo: {
          50: '#fbf4e9', 100: '#f6e8d1', 200: '#edcf9f', 300: '#e2b572', 400: '#d89a4a',
          500: '#c88434', 600: '#a86828', 700: '#855122', 800: '#69421a', 900: '#523516', 950: '#2d1d0d'
        },
        purple: {
          50: '#fbf4e9', 100: '#f6e8d1', 200: '#edcf9f', 300: '#e2b572', 400: '#d89a4a',
          500: '#c88434', 600: '#a86828', 700: '#855122', 800: '#69421a', 900: '#523516', 950: '#2d1d0d'
        },
        dark: {
          50: '#f8f5ef', 100: '#f0e9dd', 200: '#ded3c2', 300: '#c5b59e', 400: '#aa987f',
          500: '#89785f', 600: '#6d5e4b', 700: '#40382f', 800: '#29241f', 900: '#191613'
        }
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
}