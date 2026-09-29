import { defineConfig } from '@playwright/test'
export default defineConfig({ testDir:'./tests/browser', timeout:180000, expect:{timeout:30000}, workers:1, use:{baseURL:'http://localhost:3000',viewport:{width:1440,height:1000},timezoneId:'Europe/Vienna',screenshot:'only-on-failure',trace:'retain-on-failure'}, reporter:'list' })
