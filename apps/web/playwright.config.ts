import {defineConfig} from '@playwright/test'
export default defineConfig({testDir:'tests',timeout:120000,use:{channel:process.env.CI?undefined:'msedge',baseURL:'http://127.0.0.1:3126',viewport:{width:1366,height:850}},expect:{timeout:15000}})
