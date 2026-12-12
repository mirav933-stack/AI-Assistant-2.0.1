export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store, max-age=0');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Разрешён только POST-запрос.'});}
 const checks=[
  {name:'BlockRun',url:'https://blockrun.ai/api/v1/chat/completions',model:'nvidia/nemotron-3.5-lightning'},
  {name:'Pollinations',url:'https://gen.pollinations.ai/v1/chat/completions',model:'openai/gpt-5.4-nano'}
 ];
 const results=[];
 for(const p of checks){
  const start=Date.now(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4500);
  try{
   const r=await fetch(p.url,{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({model:p.model,messages:[{role:'user',content:'Ответь одним словом: ПРОВЕРКА'}],max_tokens:12})});
   const raw=await r.text();let data={};try{data=JSON.parse(raw)}catch{}
   const reply=data?.choices?.[0]?.message?.content;
   results.push({name:p.name,ok:r.ok&&typeof reply==='string'&&!!reply.trim(),status:r.status,latencyMs:Date.now()-start,detail:r.ok?'Тестовый ответ получен.':(data?.error?.message||data?.error||data?.message||('HTTP '+r.status))});
  }catch(e){results.push({name:p.name,ok:false,status:0,latencyMs:Date.now()-start,detail:e?.name==='AbortError'?'Тайм-аут проверки.':(e?.message||'Сетевая ошибка.')})}
  finally{clearTimeout(timer)}
 }
 return res.status(200).json({checkedAt:new Date().toISOString(),results,activeProviderNote:'Активный провайдер определяется по полю provider ответа /api/chat.'});
}
