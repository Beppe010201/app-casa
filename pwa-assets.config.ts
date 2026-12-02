import { defineConfig } from '@vite-pwa/assets-generator/config'

// Run "npm run icons" after changing public/icon.svg.
// The source already fills the square and keeps the house in the safe area.
const noPadding = { padding: 0 }

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    transparent: {
      sizes: [64, 192, 512],
      favicons: [[48, 'favicon.ico']],
      ...noPadding,
    },
    maskable: { sizes: [512], ...noPadding },
    apple: { sizes: [180], ...noPadding },
  },
  images: ['public/icon.svg'],
})
