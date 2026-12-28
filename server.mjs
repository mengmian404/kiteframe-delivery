import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
const allow = new Map([
  ['/starter/', 'starter/index.html'], ['/starter/index.html','starter/index.html'],
  ...['three.module.js','three.core.js'].map(f=>['/'+f, 'node_modules/three/build/'+f]),
  ...['index.html','car.mjs','race.mjs','scene.mjs','track.mjs','drive.mjs','style.css','telemetry.mjs'].map(f=>['/reference/'+f,'reference/'+f])
])
export function start(port=4186,starter=false){
  return createServer(async(req,res)=>{
    const uri=req.url.split('?')[0]
    const f=uri==='/'?(starter?'starter/index.html':'reference/index.html'):allow.get(uri)
    if(!f || (starter&&f.startsWith('reference/'))||req.method!=='GET'){res.writeHead(404);return res.end()}
    try{
      const buf=await readFile(new URL(f,import.meta.url))
      res.writeHead(200,{'Content-Type':(f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'text/javascript')+'; charset=utf-8','Cache-Control':'no-store'})
      res.end(buf)
    }catch{res.writeHead(404);res.end('Check the checkout and install dependencies.')}
  }).listen(port,'127.0.0.1')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const starter=process.argv.includes('--starter')
 const server=start(Number(process.env.PORT || (starter?4187:4186)),starter)
 server.once('listening',()=>console.log('Open http://127.0.0.1:'+server.address().port+(starter?'/starter/':'/')))
}
