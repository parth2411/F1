import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: '#0C171C',
        panel: '#13242B',
        raised: '#1C323B',
        line: '#28424C',
        ink: { DEFAULT: '#EDF3F4', 2: '#B4C5CA', 3: '#8DA3AB' },
        // Reserved for race meaning, never decoration
        best: '#C08BFF',
        gain: '#45D98A',
        caution: '#FFD12E',
        stop: '#FF6257',
      },
      transitionTimingFunction: { out: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    },
  },
  plugins: [],
}

export default config
