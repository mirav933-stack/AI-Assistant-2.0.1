import React,{useEffect,useRef,useState} from 'react';
import{createRoot}from'react-dom/client';
import{CreateMLCEngine}from'@mlc-ai/web-llm';
import'./style.css';

const MODEL='Qwen2.5-1.5B-Instruct-q4f16_1-MLC';
const WELCOME={role:'assistant',content:'Привет! Я AI Assistant 2.0.1 — твой персональный помощник. Сначала попробую запустить ИИ на устройстве, а если не получится — подключу бесплатный облачный резерв.'};
const MEMORY_KEY='ai-assistant-memory';
function readMemory(){try{const x=JSON.parse(localStorage.getItem(MEMORY_KEY)||'{}');let memory={name:typeof x.name==='string'?x.name:'',facts:Array.isArray(x.facts)?x.facts.filter(v=>typeof v==='string').slice(0,30):[]};const history=JSON.parse(localStorage.getItem('ai-assistant-history')||'[]');if(Array.isArray(history))for(const item of history)if(item?.role==='user'&&typeof item.content==='string')memory=learnFromMessage(memory,item.content);return memory}catch{return{name:'',facts:[]}}}
function learnFromMessage(memory,message){
 const text=message.trim();
 const name=text.match(/(?:меня зовут|моё имя|мое имя)\s+([А-ЯЁA-Z][А-ЯЁа-яёA-Za-z-]{1,30})/i);
 if(name)return{...memory,name:name[1]};
 const fact=text.match(/(?:запомни(?:,)? что|сохрани в памяти(?:,)? что)\s+(.+)/i);
 if(fact){const value=fact[1].trim().slice(0,240);if(value&&!memory.facts.includes(value))return{...memory,facts:[...memory.facts,value].slice(-30)}}
 return memory;
}
function memoryText(memory){return[memory.name?'Имя пользователя: '+memory.name+'.':'',...memory.facts.map(x=>'Факт о пользователе: '+x)].filter(Boolean).join('\n')}
function systemPrompt(memory){return 'Ты — AI Assistant 2.0.1, мужчина и дружелюбный персональный помощник. Общайся по-русски, спокойно, уверенно и по-дружески. Используй мужской род, говоря о себе: «я готов», «я понял». Не используй варианты вроде «сам(а)». Отвечай ясно, честно и полезно. Не утверждай, что сохранил информацию, если она не была явно сохранена приложением. Если не знаешь ответа — прямо скажи об этом.'+(memoryText(memory)?'\n\nСОХРАНЁННАЯ ПАМЯТЬ ПОЛЬЗОВАТЕЛЯ (используй как контекст, не выдумывай):\n'+memoryText(memory):'');}
function App(){
 const[messages,setMessages]=useState(()=>{try{const saved=JSON.parse(localStorage.getItem('ai-assistant-history')||'null');return Array.isArray(saved)&&saved.length?saved:[WELCOME]}catch{return[WELCOME]}});
 const[memory,setMemory]=useState(readMemory);
 const[input,setInput]=useState(''),[busy,setBusy]=useState(false),[listening,setListening]=useState(false),[voice,setVoice]=useState(true),[status,setStatus]=useState('Проверяю доступность локальной модели');
 const[voices,setVoices]=useState([]),[voiceName,setVoiceName]=useState('');
 const end=useRef(null),recognition=useRef(null),engine=useRef(null),localFailed=useRef(false);
 useEffect(()=>{end.current?.scrollIntoView({behavior:'smooth'});},[messages,busy]);
 useEffect(()=>{try{localStorage.setItem('ai-assistant-history',JSON.stringify(messages.slice(-80)))}catch{}},[messages]);
 useEffect(()=>{try{localStorage.setItem(MEMORY_KEY,JSON.stringify(memory))}catch{}},[memory]);
 useEffect(()=>{if(!('speechSynthesis'in window))return;const load=()=>{const all=window.speechSynthesis.getVoices().filter(v=>v.lang?.toLowerCase().startsWith('ru'));setVoices(all);if(!voiceName){const preferred=all.find(v=>/male|муж|dmitri|dmitry|pavel|yuri|ivan|boris|mikhail|sergey/i.test(v.name));setVoiceName(preferred?.name||all[0]?.name||'')}};load();window.speechSynthesis.onvoiceschanged=load;return()=>{window.speechSynthesis.onvoiceschanged=null}},[voiceName]);
 function clearChat(){setMessages([WELCOME]);window.speechSynthesis?.cancel();setStatus('История диалога очищена. Память сохранена.');}
 function clearMemory(){setMemory({name:'',facts:[]});setStatus('Сохранённая память очищена.');}
 function speak(text){if(!voice||!('speechSynthesis'in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='ru-RU';u.rate=.92;u.pitch=.9;const selected=voices.find(v=>v.name===voiceName)||voices[0];if(selected)u.voice=selected;window.speechSynthesis.speak(u);}
 async function getEngine(){if(engine.current)return engine.current;if(localFailed.current)throw new Error('Локальная модель ранее завершилась с ошибкой.');if(!('gpu'in navigator))throw new Error('Браузер не поддерживает WebGPU.');setStatus('Загружаю локальную ИИ-модель. При первом запуске потребуется загрузка больших файлов…');try{const instance=await CreateMLCEngine(MODEL,{initProgressCallback:p=>setStatus(p.text||'Загрузка локальной модели…')});engine.current=instance;setStatus('Локальный ИИ готов');return instance}catch(e){localFailed.current=true;throw e}}
 async function cloudReply(history,currentMemory){setStatus('Пробую подключиться к облачному ИИ…');const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:history,memory:currentMemory})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'Бесплатный облачный ИИ временно недоступен. Попробуй ещё раз чуть позже.');return data.reply||'Облачный ИИ вернул пустой ответ.'}
 async function send(text=input){const q=text.trim();if(!q||busy)return;setInput('');const next=[...messages,{role:'user',content:q}];setMessages(next);const updatedMemory=learnFromMessage(memory,q);if(updatedMemory!==memory)setMemory(updatedMemory);setBusy(true);
  try{let answer;try{const ai=await getEngine();setStatus('Думаю локально…');const history=next.filter(m=>m.role==='user'||m.role==='assistant').slice(-10);const result=await ai.chat.completions.create({messages:[{role:'system',content:systemPrompt(updatedMemory)},...history],temperature:.7,max_tokens:700});answer=result.choices?.[0]?.message?.content||'Не удалось получить ответ.'}catch(localError){console.warn('Local WebGPU inference failed; trying server fallback:',localError);answer=await cloudReply(next.filter(m=>m.role==='user'||m.role==='assistant').slice(-10),updatedMemory)}
   setMessages(x=>[...x,{role:'assistant',content:answer}]);speak(answer);setStatus(engine.current?'Локальный ИИ готов':'Облачное подключение готово');
  }catch(e){setMessages(x=>[...x,{role:'assistant',content:'Не удалось получить ответ. '+e.message}]);setStatus('Требуется настройка или проверка подключения')}finally{setBusy(false)}}
 function mic(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){setStatus('Голосовой ввод не поддерживается этим браузером');return}if(listening){recognition.current?.stop();setListening(false);return}const r=new SR();recognition.current=r;r.lang='ru-RU';r.interimResults=false;r.onresult=e=>send(e.results[0][0].transcript);r.onerror=()=>{setListening(false);setStatus('Не удалось распознать речь')};r.onend=()=>setListening(false);r.start();setListening(true);setStatus('Слушаю…')}
 const remembered=memory.name||memory.facts.length;
 return <main className="shell"><header><div className="logo">AI</div><div><h1>AI Assistant <span>2.0.1</span></h1><p>Персональный помощник</p></div><div className="live"><i/> готов</div><button type="button" className="clear" onClick={clearChat} title="Очистить историю диалога">Очистить чат</button></header>
 <section className="hero"><div className="orb">✦</div><div><h2>Чем займёмся сегодня?</h2><p>Локальный ИИ и бесплатный облачный резерв.</p></div></section>
 <section className="memory"><div><b>Память помощника</b><p>{memory.name?'Имя: '+memory.name+'. ':''}{memory.facts.length?('Фактов: '+memory.facts.length):(!memory.name?'Пока нет сохранённых фактов.':'')}</p></div><button type="button" onClick={clearMemory} disabled={!remembered}>Очистить память</button></section>
 <section className="chat">{messages.map((m,i)=><article key={i} className={'msg '+m.role}><b>{m.role==='user'?'Ты':'AI Assistant'}</b><p>{m.content}</p></article>)}{busy&&<article className="msg assistant"><b>AI Assistant</b><p className="dots">{status}</p></article>}<div ref={end}/></section>
 <form onSubmit={e=>{e.preventDefault();send()}}><button type="button" className={'mic '+(listening?'active':'')} onClick={mic} aria-label="Голосовой ввод">🎙</button><input value={input} onChange={e=>setInput(e.target.value)} placeholder="Напиши сообщение…" disabled={busy}/><button className="send" disabled={busy||!input.trim()}>Отправить ↗</button></form>
 <footer><span>{status}</span><div className="voice-controls"><label><input type="checkbox" checked={voice} onChange={e=>{setVoice(e.target.checked);window.speechSynthesis?.cancel()}}/> Голос</label>{voices.length>0&&<select aria-label="Русский голос" value={voiceName} onChange={e=>setVoiceName(e.target.value)}>{voices.map(v=><option key={v.name} value={v.name}>{v.name}</option>)}</select>}</div></footer>
 <small className="note">История и память хранятся в этом браузере на устройстве. Память добавляется по фразам «Меня зовут…» и «Запомни, что…». Для ответа сохранённая память передаётся облачному ИИ вместе с сообщениями. Не отправляй пароли и личные документы. Голоса зависят от устройства.</small></main>
}
createRoot(document.getElementById('root')).render(<App/>);
