/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        display: ['"Public Sans"', '"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        brand: ['Karla', '"IBM Plex Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        estado: {
          seco: '#94630F',
          enchendo: '#A7FFEA',
          transbordando: '#006083',
          transbordandoClaro: '#006083',
          alagado: '#122663',
        },
        cop: {
          normalidade: '#279611',
          mobilizacao: '#68FF4A',
          atencao: '#FFED4A',
          alerta: '#FFAB51',
          alertaMaximo: '#CF0000',
        },
        canvas: {
          claro: '#ffffff',
          claroAlt: '#f4f4f4',
          escuro: '#4f4a62',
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
