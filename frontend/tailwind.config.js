/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        midnight: "#071426",
        glacier: "#55c7f7",
        "ice-blue": "#A7E8FF",
        "snow-white": "#FFFFFF",
        "slate-blue": "#10243B",
        "muted-blue": "#A9BBD0",
        "violet-blue": "#7B9CFF",
      },
    },
  },
  plugins: [],
};
