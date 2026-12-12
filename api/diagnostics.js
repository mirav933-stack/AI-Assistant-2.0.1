export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store, max-age=0');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Разрешён только POST-запрос.'});}
 const checks=[
  {name:'BlockRun',url:'https://blockrun.ai/api/v1/chat/completions',model:'nvidia/nemotron-3.5-lightning'},
  {name:'Pollinations',url:'https://text.pollinations.ai/openai',model:'openai-fast'}
 ];
 const results=[];
 for(const p of checks){
  const start=Date.now(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4500);
  try{
   const r=await fetch(p.url,{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({model:p.model,messages:[{role:'user',content:'Ответь одним словом: ПРОВЕРКА'}],max_tokens:12})});
   const raw=await r.text();if(raw.length>100000){results.push({name:p.name,ok:false,status:r.status,latencyMs:Date.now()-start,detail:'Ответ сервиса слишком большой для диагностической проверки.'});continue;}let data={};try{data=JSON.parse(raw)}catch{}
   const rawReply=data?.choices?.[0]?.message?.content??data?.choices?.[0]?.text??data?.output_text??data?.text??data?.message?.content;
   const reply=typeof rawReply==='string'?rawReply:Array.isArray(rawReply)?rawReply.map(part=>typeof part==='string'?part:part?.text||'').join(' ').trim():'';
   const ok=r.ok&&typeof reply==='string'&&!!reply.trim();
   const detail=!r.ok?(data?.error?.message||data?.error||data?.message||('HTTP '+r.status)):ok?'Тестовый ответ распознан.':'HTTP 200, но формат ответа не распознан. Поля: '+Object.keys(data||{}).join(', ');
   results.push({name:p.name,ok,status:r.status,latencyMs:Date.now()-start,detail});
  }catch(e){results.push({name:p.name,ok:false,status:0,latencyMs:Date.now()-start,detail:e?.name==='AbortError'?'Тайм-аут проверки.':(e?.message||'Сетевая ошибка.')})}
  finally{clearTimeout(timer)}
 }
 return res.status(200).json({checkedAt:new Date().toISOString(),results,activeProviderNote:'Активный провайдер определяется по полю provider ответа /api/chat.'});
}
