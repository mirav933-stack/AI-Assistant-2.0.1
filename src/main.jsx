import React,{useEffect,useRef,useState} from 'react';
import{createRoot}from'react-dom/client';
import{CreateMLCEngine}from'@mlc-ai/web-llm';
import'./style.css';

const MODEL='Qwen2.5-1.5B-Instruct-q4f16_1-MLC';
function App(){
 const[messages,setMessages]=useState([{role:'assistant',content:'Привет! Я AI Assistant 2.0.1. Работаю локально на твоём устройстве — API-ключ и регистрация не нужны. При первом запуске нужно загрузить модель.'}]);
 const[input,setInput]=useState(''),[busy,setBusy]=useState(false),[listening,setListening]=useState(false),[voice,setVoice]=useState(true),[status,setStatus]=useState('Локальная модель ещё не загружена');
 const end=useRef(null),recognition=useRef(null),engine=useRef(null);
 useEffect(()=>{end.current?.scrollIntoView({behavior:'smooth'});},[messages,busy]);
 function speak(text){if(!voice||!('speechSynthesis'in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='ru-RU';u.rate=.94;u.pitch=.82;const voices=window.speechSynthesis.getVoices();const v=voices.find(x=>x.lang.toLowerCase().startsWith('ru'));if(v)u.voice=v;window.speechSynthesis.speak(u)}
 async function getEngine(){
  if(engine.current)return engine.current;
  if(!('gpu'in navigator))throw new Error('В этом браузере нет WebGPU. Попробуй обновить Chrome. Если WebGPU не поддерживается устройством, локальный ИИ здесь не запустится.');
  setStatus('Загружаю ИИ-модель. При первом запуске потребуется скачать около 1–2 ГБ данных…');
  engine.current=await CreateMLCEngine(MODEL,{initProgressCallback:p=>setStatus(p.text||'Загрузка модели…')});
  setStatus('Локальный ИИ готов');
  return engine.current;
 }
 async function send(text=input){
  const q=text.trim();if(!q||busy)return;setInput('');const next=[...messages,{role:'user',content:q}];setMessages(next);setBusy(true);
  try{
   const ai=await getEngine();
   setStatus('Думаю…');
   const history=next.filter(m=>m.role==='user'||m.role==='assistant').slice(-10);
   const result=await ai.chat.completions.create({messages:[{role:'system',content:'Ты — дружелюбный персональный ИИ-помощник. Отвечай на русском языке, ясно, полезно и честно.'},...history],temperature:.7,max_tokens:700});
   const answer=result.choices?.[0]?.message?.content||'Не удалось получить ответ.';
   setMessages(x=>[...x,{role:'assistant',content:answer}]);speak(answer);setStatus('Локальный ИИ готов');
  }catch(e){setMessages(x=>[...x,{role:'assistant',content:'Не удалось запустить локальный ИИ: '+e.message}]);setStatus('Проверь поддержку WebGPU и память устройства');}
  finally{setBusy(false)}
 }
 function mic(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){setStatus('Голосовой ввод не поддерживается этим браузером');return}if(listening){recognition.current?.stop();setListening(false);return}const r=new SR();recognition.current=r;r.lang='ru-RU';r.interimResults=false;r.onresult=e=>send(e.results[0][0].transcript);r.onerror=()=>{setListening(false);setStatus('Не удалось распознать речь')};r.onend=()=>setListening(false);r.start();setListening(true);setStatus('Слушаю…')}
 return <main className="shell"><header><div className="logo">AI</div><div><h1>AI Assistant <span>2.0.1</span></h1><p>Персональный помощник без API-ключа</p></div><div className="live"><i/> локально</div></header><section className="hero"><div className="orb">✦</div><div><h2>Чем займёмся сегодня?</h2><p>ИИ работает прямо в браузере на твоём устройстве.</p></div></section><section className="chat">{messages.map((m,i)=><article key={i} className={'msg '+m.role}><b>{m.role==='user'?'Ты':'AI Assistant'}</b><p>{m.content}</p></article>)}{busy&&<article className="msg assistant"><b>AI Assistant</b><p className="dots">{status}</p></article>}<div ref={end}/></section><form onSubmit={e=>{e.preventDefault();send()}}><button type="button" className={'mic '+(listening?'active':'')} onClick={mic} aria-label="Голосовой ввод">🎙</button><input value={input} onChange={e=>setInput(e.target.value)} placeholder="Напиши сообщение…" disabled={busy}/><button className="send" disabled={busy||!input.trim()}>Отправить ↗</button></form><footer><span>{status}</span><button onClick={()=>{setVoice(!voice);window.speechSynthesis?.cancel()}}>{voice?'🔊 Голос включён':'🔇 Голос выключен'}</button></footer><small className="note">Без регистрации и API-ключа. Первая загрузка модели требует интернета и свободной памяти; ответы генерируются на устройстве. Нужен браузер с поддержкой WebGPU.</small></main>
}
createRoot(document.getElementById('root')).render(<App/>);
