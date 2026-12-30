const CACHE='storyforge-shell-v44';
const CORE=['./','./index.html','./manifest.webmanifest','./icons/icon.svg','./api-key-storage.js','./forge-core.js','./vihaan.js','./chapter-audio-reader.js','./src/main.js','./src/core/app.js','./src/core/navigation.js','./src/modules/library/store.js','./src/modules/storage/indexed-db.js','./src/modules/library/book-model.js','./src/modules/library/notes-planner.js','./src/modules/goals/goal-planner.js','./src/modules/ai/context-manager.js','./src/modules/editor/content.js','./src/modules/editor/word-count.js','./src/modules/import-export/document-importer.js','./src/modules/import-export/backup-manager.js','./src/modules/pwa/lifecycle.js','./src/modules/ai/direct-chat.js','./src/modules/ai/vihaan-assistant.js','./src/modules/import-export/controller.js','./src/modules/account/api-key-settings.js','./src/modules/library/views.js','./src/modules/library/catalog.js','./src/modules/library/book-overview.js','./src/modules/library/edition-manager.js','./audio/tts-adapter.js','./audio/kokoro-provider.js','./audio/kitten-provider.js','./audio/narration-controller.js'];
self.addEventListener('install',event=>{
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)));
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('storyforge-shell-')&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin)return;
  const isAppShell=event.request.mode==='navigate'||url.pathname.endsWith('/index.html')||url.pathname.endsWith('/icons/icon.svg')||url.pathname.endsWith('/manifest.webmanifest');
  if(isAppShell){
    event.respondWith(fetch(event.request,{cache:'no-store'}).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
      return response;
    }).catch(()=>caches.match(event.request).then(cached=>cached||caches.match('./index.html'))));
    return;
  }
  event.respondWith(caches.match(event.request).then(async cached=>{
    if(cached)return cached;
    try{
      const response=await fetch(event.request);
      if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
      return response;
    }catch(error){
      return new Response('This resource is unavailable offline.',{status:503,statusText:'Service Unavailable',headers:{'Content-Type':'text/plain; charset=utf-8'}});
    }
  }));
});
