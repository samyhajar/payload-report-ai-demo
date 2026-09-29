import 'dotenv/config'
import { OllamaProvider } from '../src/ai/providers/ollama'
import { toolDefinitions } from '../src/ai/tools'
console.info('OLLAMA_API_KEY configured: '+Boolean(process.env.OLLAMA_API_KEY))
if(!process.env.OLLAMA_API_KEY)process.exit(2)
const provider=new OllamaProvider()
try {
 const result=await provider.chat({messages:[{role:'system',content:'Use search_contacts to find contacts. Always use a tool for CRM data.'},{role:'user',content:'Find Anna Müller.'}],tools:toolDefinitions})
 console.info(JSON.stringify({model:process.env.OLLAMA_MODEL,toolCalls:result.tool_calls?.map(c=>({name:c.function.name,arguments:c.function.arguments})),content:result.content}))
 if(!result.tool_calls?.some(c=>c.function.name==='search_contacts'))process.exitCode=1
} catch(e) {console.error(e instanceof Error?e.message:'Provider check failed');process.exitCode=1}
