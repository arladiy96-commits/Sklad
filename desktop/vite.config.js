import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const base=process.env.GITHUB_ACTIONS?'/Sklad/':'/';
export default defineConfig({
  base,
  plugins:[VitePWA({
    registerType:'autoUpdate',
    injectRegister:'auto',
    includeAssets:['icon.svg'],
    manifest:{
      id:base,
      name:'Склад · Windows',
      short_name:'Склад',
      description:'Ручной ввод накладных и сборка товаров',
      theme_color:'#12293b',
      background_color:'#f4f6f8',
      display:'standalone',
      scope:base,
      start_url:base,
      lang:'ru',
      icons:[{src:'icon-192.png',sizes:'192x192',type:'image/png',purpose:'any maskable'},{src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'},{src:'icon.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}]
    },
    workbox:{
      globPatterns:['**/*.{html,js,css,svg,png}'],
      maximumFileSizeToCacheInBytes:30*1024*1024,
      navigateFallback:'index.html',
      navigateFallbackDenylist:[/^\/Sklad\/android(?:\/|$)/, /^\/android(?:\/|$)/],
      cleanupOutdatedCaches:true,
      skipWaiting:true,
      clientsClaim:true
    }
  })]
});
