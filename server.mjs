import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'

// Publish only the exact client assets. The host is loopback only.
const assets = new Map([
  ['/','reference/index.html'],
  ['/reference/','reference/index.html'],
  ['/reference/index.html','reference/index.html'],
  ['/reference/style.css','reference/style.css'],
  ['/reference/combat.mjs','reference/combat.mjs'],
  ['/reference/scene.mjs','reference/scene.mjs'],
  ['/reference/play.mjs','reference/play.mjs'],
  ['/starter/','starter/index.html'],
  ['/starter/index.html','starter/index.html'],
  ['/three.module.js','node_modules/three/build/three.module.js'],
  ['/three.core.js','node_modules/three/build/three.core.js'],
])
export function start(port = 4178) {
  return createServer(async (req,res) => {
    const file = assets.get(req.url.split('?')[0])
    if(!file || req.method !== 'GET') { res.writeHead(404); res.end('Not found'); return }
    try {
      const data = await readFile(new URL(file, import.meta.url))
      const mime = file.endsWith('html')?'text/html':file.endsWith('css')?'text/css':'text/javascript'
      res.writeHead(200, {'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store'})
      res.end(data)
    } catch { res.writeHead(404); res.end('Missing file. Run npm ci first.') }
  }).listen(port,'127.0.0.1')
}
if(process.argv[1]?.replaceAll('\\','/').endsWith('/server.mjs')){
  const server=start(Number(process.env.PORT || 4178))
  server.once('listening',()=>console.log('Open http://127.0.0.1:'+server.address().port+'/ or /starter/'))
}
