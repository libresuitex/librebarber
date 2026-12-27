import { defineConfig, devices } from '@playwright/test'
import standard from './playwright.config'
export default defineConfig({
  ...standard,
  testMatch: '**/devices.spec.ts',
  use: { baseURL: standard.use?.baseURL, serviceWorkers: 'block', screenshot: 'only-on-failure' },
  projects: [
    { name: 'Android emulation', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
    { name: 'iPhone emulation', use: { ...devices['iPhone 13'], browserName: 'webkit' } },
    { name: 'Tablet emulation', use: { ...devices['iPad Mini'], browserName: 'webkit' } },
    { name: 'Firefox desktop', use: { browserName: 'firefox' } },
  ],
})
