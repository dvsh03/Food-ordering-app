import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: 'var(--brand-primary, #ea580c)',
          hover: 'var(--brand-primary-hover, #c2410c)',
          soft: 'var(--brand-primary-soft, #fff7ed)',
        },
      },
    },
  },
  plugins: [],
};

export default config;
