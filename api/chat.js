export default async function handler(req,res){
 if(req.method!=='POST'){
  res.setHeader('Allow','POST');
  return res.status(405).json({error:'Разрешён только POST-запрос.'});
 }
 let body=req.body;
 try{if(typeof body==='string')body=JSON.parse(body);}
 catch{return res.status(400).json({error:'Некорректный формат запроса.'});}
 const messages=Array.isArray(body?.messages)
  ?body.messages.filter(m=>['user','assistant'].includes(m?.role)&&typeof m?.content==='string').slice(-12)
  :[];
 if(!messages.length)return res.status(400).json({error:'Нет сообщений для отправки.'});
 if(messages.some(m=>m.content.length>12000))return res.status(413).json({error:'Одно из сообщений слишком длинное. Сократи его и попробуй снова.'});
 const totalLength=messages.reduce((sum,m)=>sum+m.content.length,0);
 if(totalLength>30000)return res.status(413).json({error:'История диалога слишком большая. Начни новый разговор.'});
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),45000);
 try{
  const upstream=await fetch('https://blockrun.ai/api/v1/chat/completions',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   signal:controller.signal,
   body:JSON.stringify({
    model:'nvidia/nemotron-3.5-lightning',
    messages:[
     {role:'system',content:'Ты — AI Assistant 2.0.1, дружелюбный персональный помощник. Отвечай преимущественно на русском языке, ясно, честно и полезно. Если не знаешь ответа — прямо скажи об этом.'},
     ...messages
    ],
    temperature:0.7,
    max_tokens:900
   })
  });
  const data=await upstream.json().catch(()=>({}));
  if(!upstream.ok){
   const status=upstream.status===429?429:upstream.status>=500?503:502;
   return res.status(status).json({error:upstream.status===429?'Бесплатная очередь ИИ сейчас перегружена. Подожди немного и повтори запрос.':data.error?.message||'Бесплатный ИИ-провайдер временно недоступен.'});
  }
  const reply=data.choices?.[0]?.message?.content;
  if(typeof reply!=='string'||!reply.trim())return res.status(502).json({error:'Провайдер вернул пустой ответ.'});
  res.setHeader('Cache-Control','no-store');
  return res.status(200).json({reply,model:data.model||'nvidia/nemotron-3.5-lightning'});
 }catch(error){
  const timeout=error?.name==='AbortError';
  return res.status(timeout?504:503).json({error:timeout?'ИИ отвечает слишком долго. Попробуй ещё раз.':'Не удалось связаться с бесплатным ИИ-провайдером. Проверь интернет и повтори попытку.'});
 }finally{
  clearTimeout(timer);
 }
}
