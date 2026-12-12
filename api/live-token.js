export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store, max-age=0');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Разрешён только POST-запрос.'});}
 const apiKey=typeof req.body?.apiKey==='string'?req.body.apiKey.trim():'';
 if(apiKey.length<20||apiKey.length>512)return res.status(400).json({error:'Введи действительный ключ Gemini API из Google AI Studio.'});
 try{
  const now=Date.now();
  const upstream=await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens',{
   method:'POST',
   headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},
   body:JSON.stringify({
    uses:1,
    expireTime:new Date(now+30*60*1000).toISOString(),
    newSessionExpireTime:new Date(now+60*1000).toISOString()
   })
  });
  const raw=await upstream.text();let data={};try{data=JSON.parse(raw)}catch{}
  if(!upstream.ok||!data.name){
   const message=data?.error?.message||'Google не выдал временный токен. Проверь ключ и доступ к Gemini Live API.';
   return res.status(upstream.status===429?429:upstream.status===403?403:502).json({error:String(message).slice(0,240)});
  }
  return res.status(200).json({token:data.name,expiresAt:data.expireTime||null});
 }catch(error){
  return res.status(502).json({error:'Не удалось связаться с Google Gemini: '+String(error?.message||error).slice(0,160)});
 }
}
