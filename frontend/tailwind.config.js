/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  // Keep the existing POS/print CSS reset untouched; admin UI uses Tailwind utilities/components.
  corePlugins: { preflight: false },
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Be Vietnam Pro"', '"Segoe UI"', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          500: '#2b7ce8',
          600: '#1568d6',
          700: '#0f5bbf',
          800: '#0a3a7d',
          900: '#082f66',
          950: '#062a5e',
        },
        ink: {
          DEFAULT: '#0b1220',
          2: '#1e293b',
          3: '#334155',
        },
        muted: {
          DEFAULT: '#64748b',
          2: '#5f6f85',
        },
        line: {
          DEFAULT: '#e2e8f0',
          soft: '#eef2f7',
        },
        canvas: '#eef2f7',
        success: {
          DEFAULT: '#0f9d58',
          700: '#047857',
          bg: '#ecfdf5',
        },
        warn: {
          DEFAULT: '#d97706',
          700: '#b45309',
          bg: '#fffbeb',
        },
        danger: {
          DEFAULT: '#dc2626',
          bg: '#fef2f2',
        },
      },
      boxShadow: {
        xs: '0 1px 2px rgba(15, 23, 42, 0.05)',
        soft: '0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 20px -18px rgba(15, 23, 42, 0.35)',
        md: '0 2px 4px rgba(15, 23, 42, 0.04), 0 14px 30px -18px rgba(15, 23, 42, 0.28)',
        lg: '0 24px 60px -24px rgba(6, 42, 94, 0.45)',
      },
      borderRadius: {
        sm: '5px',
        DEFAULT: '6px',
        md: '6px',
        lg: '8px',
        xl: '10px',
      },
    },
  },
  plugins: [],
};
