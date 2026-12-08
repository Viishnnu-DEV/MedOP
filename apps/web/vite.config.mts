import { defineConfig,loadEnv } from 'vite';
export default defineConfig(({mode})=>{
  const api=loadEnv(mode,'../..','VITE_').VITE_API_URL||'http://localhost:4000';
  return {esbuild:{jsx:'automatic'},server:{host:'localhost',port:5173,strictPort:true,proxy:{'/api':api,'/socket.io':{target:api,ws:true}}}};
});
