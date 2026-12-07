/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        display: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        brand: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        estado: {
          seco: '#E4B739',
          enchendo: '#39E4BC',
          transbordando: '#4CC7F8',
          alagado: '#1417B1',
        },
        cop: {
          normalidade: '#E4B739',
          mobilizacao: '#39E4BC',
          atencao: '#4CC7F8',
          alerta: '#1417B1',
          alertaMaximo: '#1417B1',
        },
        canvas: {
          claro: '#ffffff',
          claroAlt: '#f8f8f8',
          escuro: '#071D41',
          cardEscuro: '#ffffff',
          acento: '#333333',
          textoClaro: '#333333',
          textoEscuro: '#ffffff',
        },
      },
    },
  },
  plugins: [],
}
