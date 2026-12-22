/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          DEFAULT: '#174B37',
          dark: '#0F3A29',
          light: '#1E5F46',
          50: '#EDF5F0',
          100: '#D7E8DE',
        },
        cream: '#FFF8EF',
        tomato: {
          DEFAULT: '#F26B4F',
          dark: '#D9553A',
          light: '#F98F77',
          50: '#FEF1ED',
        },
        gold: {
          DEFAULT: '#F5BE50',
          dark: '#D9A230',
          light: '#F9D57F',
          50: '#FEF7E8',
        },
        charcoal: '#242424',
      },
      fontFamily: {
        sans: ['Poppins', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(36,36,36,0.06), 0 4px 14px rgba(36,36,36,0.06)',
        'card-hover': '0 4px 8px rgba(36,36,36,0.08), 0 10px 24px rgba(36,36,36,0.10)',
      },
    },
  },
  plugins: [],
};
