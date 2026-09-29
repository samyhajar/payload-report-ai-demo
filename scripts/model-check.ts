import 'dotenv/config'
import { OllamaProvider } from '../src/ai/providers/ollama'
import { toolDefinitions } from '../src/ai/tools'
import { systemPrompt } from '../src/ai/prompts/system'
const r=await fetch(process.env.OLLAMA_BASE_URL+'/tags',{headers:{Authorization:'Bearer '+process.env.OLLAMA_API_KEY}})
const d=await r.json()
console.info(JSON.stringify({status:r.status,models:d.models?.map((m:{name:string})=>m.name)}))
for(const model of ['gpt-oss:120b']){
 process.env.OLLAMA_MODEL=model
 const result=await new OllamaProvider().chat({messages:[{role:'system',content:systemPrompt('Europe/Vienna')},{role:'user',content:'Prepare an event called Live AI Verification tomorrow at 18:00.'}],tools:toolDefinitions})
 console.info(JSON.stringify({model,message:result}))
}
