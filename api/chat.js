export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
 const key=process.env.OPENROUTER_API_KEY;
 if(!key)return res.status(503).json({error:'OPENROUTER_API_KEY is not configured'});
 try{
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
  const messages=(body?.messages||[]).filter(m=>['user','assistant'].includes(m.role)&&typeof m.content==='string').slice(-16);
  if(!messages.length)return res.status(400).json({error:'No valid messages'});
  const response=await fetch('https://openrouter.ai/api/v1/chat/completions',{
   method:'POST',
   headers:{
    'Content-Type':'application/json',
    'Authorization':`Bearer ${key}`,
    'HTTP-Referer':'https://aiassistant201.vercel.app',
    'X-Title':'AI Assistant 2.0.1'
   },
   body:JSON.stringify({
    model:'openrouter/free',
    models:['openrouter/free'],
    messages:[{role:'system',content:'Ты — дружелюбный персональный ИИ-помощник. Отвечай на русском языке, ясно, полезно и честно.'},...messages],
    temperature:.7,
    max_tokens:900
   })
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok)return res.status(response.status).json({error:data.error?.message||'Бесплатная модель временно недоступна. Попробуй позже.'});
  return res.status(200).json({reply:data.choices?.[0]?.message?.content||'Модель вернула пустой ответ.'});
 }catch(e){return res.status(500).json({error:'Не удалось связаться с бесплатным ИИ-провайдером.'});}
}
