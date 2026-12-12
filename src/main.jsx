import React,{useEffect,useRef,useState} from 'react';
import{createRoot}from'react-dom/client';
import'./style.css';
import{startGeminiLiveVoice}from'./liveVoice.js';

const WELCOME={role:'assistant',content:'Привет! Я AI Assistant 2.0.1 — твой персональный помощник. Отвечаю через бесплатный облачный ИИ без тяжёлой локальной модели на телефоне.'};
const MEMORY_KEY='ai-assistant-memory';
const SETTINGS_KEY='ai-assistant-settings';
function readSettings(){try{return JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}')}catch{return{}}}
function readMemory(){try{const x=JSON.parse(localStorage.getItem(MEMORY_KEY)||'{}');let memory={name:typeof x.name==='string'?x.name:'',facts:Array.isArray(x.facts)?x.facts.filter(v=>typeof v==='string').slice(0,30):[]};const history=JSON.parse(localStorage.getItem('ai-assistant-history')||'[]');if(Array.isArray(history))for(const item of history)if(item?.role==='user'&&typeof item.content==='string')memory=learnFromMessage(memory,item.content);return memory}catch{return{name:'',facts:[]}}}
function learnFromMessage(memory,message){
 const text=message.trim();
 const name=text.match(/(?:меня зовут|моё имя|мое имя)\s+([А-ЯЁа-яёA-Za-z][А-ЯЁа-яёA-Za-z-]{1,30})/i);
 if(name)return{...memory,name:name[1]};
 const fact=text.match(/(?:запомни(?:,)? что|сохрани в памяти(?:,)? что)\s+(.+)/i);
 if(fact){const value=fact[1].trim().slice(0,240);if(value&&!memory.facts.includes(value))return{...memory,facts:[...memory.facts,value].slice(-30)}}
 return memory;
}
function App(){
 const savedSettings=readSettings();
 const[neuralVoice,setNeuralVoice]=useState(typeof savedSettings.neuralVoice==='string'?savedSettings.neuralVoice:'ru_RU-dmitri-medium');
 const[messages,setMessages]=useState(()=>{try{const saved=JSON.parse(localStorage.getItem('ai-assistant-history')||'null');return Array.isArray(saved)&&saved.length?saved:[WELCOME]}catch{return[WELCOME]}});
 const[memory,setMemory]=useState(readMemory),[videoPrompt,setVideoPrompt]=useState('Красочный качественный 3D-мультфильм о деревенской жизни. Бабушка Нюра работает в уютном огороде, поливает грядки и с улыбкой смотрит в камеру. Мягкий солнечный свет, плавное движение камеры, естественная анимация, вертикальное видео 9:16. Если загружено фото персонажа, точно сохрани его внешний вид.');
 const[videoMode,setVideoMode]=useState('text'),[videoNotice,setVideoNotice]=useState(''),[videoNarration,setVideoNarration]=useState('');
 const[comfyUrl,setComfyUrl]=useState(()=>{try{return localStorage.getItem('ai-comfy-url')||''}catch{return''}});
 const[comfyWorkflow,setComfyWorkflow]=useState(()=>{try{return localStorage.getItem('ai-comfy-workflow')||''}catch{return''}});
 const[comfyToken,setComfyToken]=useState(''),[comfyNegative,setComfyNegative]=useState(''),[comfyBusy,setComfyBusy]=useState(false),[comfyStatus,setComfyStatus]=useState('Не подключено'),[comfyResult,setComfyResult]=useState(null);
 const[comfyImage,setComfyImage]=useState(null),[importedVideo,setImportedVideo]=useState(null),[gpuReport,setGpuReport]=useState(null);
 const comfyImageRef=useRef(null),comfyWorkflowFileRef=useRef(null),comfyAbortRef=useRef(null),videoImportRef=useRef(null),gpuReportRef=useRef(null);

 const[memoryDraft,setMemoryDraft]=useState('');
 const[voiceChat,setVoiceChat]=useState(false),[speaking,setSpeaking]=useState(false),[liveApiKey,setLiveApiKey]=useState(''),[liveConnecting,setLiveConnecting]=useState(false),[liveConnected,setLiveConnected]=useState(false);
 const[input,setInput]=useState(''),[busy,setBusy]=useState(false),[listening,setListening]=useState(false),[voice,setVoice]=useState(savedSettings.voice!==false),[status,setStatus]=useState('Готов к быстрому облачному ответу'),[attachment,setAttachment]=useState(null);
 const[voices,setVoices]=useState([]),[voiceName,setVoiceName]=useState(typeof savedSettings.voiceName==='string'?savedSettings.voiceName:'');
 const end=useRef(null),recognition=useRef(null),memoryFile=useRef(null),attachmentFile=useRef(null),ttsModule=useRef(null),ttsSessionRef=useRef(null),audioContextRef=useRef(null),audioSourceRef=useRef(null),requestController=useRef(null),voiceChatRef=useRef(false),voiceRequestRef=useRef(false),voiceRestartTimer=useRef(null),voiceSessionRef=useRef(0),lastVoiceTranscriptRef=useRef(''),speechEpochRef=useRef(0),speechResolveRef=useRef(null),liveVoiceRef=useRef(null),liveTranscriptRef=useRef({input:'',output:''}),bargeStreamRef=useRef(null),bargeSourceRef=useRef(null),bargeAnalyserRef=useRef(null),bargeFrameRef=useRef(null);
 useEffect(()=>{end.current?.scrollIntoView({behavior:'smooth'});},[messages,busy]);
 useEffect(()=>{try{localStorage.setItem('ai-assistant-history',JSON.stringify(messages.slice(-80)))}catch{}},[messages]);
 useEffect(()=>{try{localStorage.setItem(MEMORY_KEY,JSON.stringify(memory))}catch{setStatus('Не удалось сохранить память: возможно, хранилище браузера заполнено.')}},[memory]);
 useEffect(()=>{try{localStorage.setItem(SETTINGS_KEY,JSON.stringify({voice,voiceName,neuralVoice}))}catch{}},[voice,voiceName,neuralVoice]);
 useEffect(()=>{try{localStorage.setItem('ai-comfy-url',comfyUrl);localStorage.setItem('ai-comfy-workflow',comfyWorkflow)}catch{}},[comfyUrl,comfyWorkflow]);
 useEffect(()=>()=>{if(importedVideo?.url)URL.revokeObjectURL(importedVideo.url)},[importedVideo]);
 useEffect(()=>()=>{for(const item of comfyResult?.media||[])if(item.objectUrl)URL.revokeObjectURL(item.objectUrl)},[comfyResult]);

 useEffect(()=>{if(!('speechSynthesis'in window))return;let initialized=false;const load=()=>{const all=window.speechSynthesis.getVoices().filter(v=>v.lang?.toLowerCase().startsWith('ru'));setVoices(all);if(!initialized&&all.length){initialized=true;const preferred=all.find(v=>/male|муж|dmitri|dmitry|dmitriy|pavel|yuri|yuriy|ivan|boris|mikhail|sergey|alexander|александр|дмитри|иван|павел|сергей|михаил/i.test(v.name));const saved=all.find(v=>v.name===voiceName);setVoiceName(saved?.name||preferred?.name||all[0].name);if(!saved&&!preferred)setStatus('На устройстве не найден явно мужской русский голос. Можно выбрать доступный голос или установить мужской голос в настройках Android.')}};load();window.speechSynthesis.onvoiceschanged=load;return()=>{window.speechSynthesis.onvoiceschanged=null}},[]);
 function clearChat(){setMessages([WELCOME]);stopSpeech();setStatus('История диалога очищена. Память сохранена.');}
 function stopBargeInMonitor(){
  if(bargeFrameRef.current!==null){cancelAnimationFrame(bargeFrameRef.current);bargeFrameRef.current=null}
  if(bargeSourceRef.current){try{bargeSourceRef.current.disconnect()}catch{}bargeSourceRef.current=null}
  if(bargeStreamRef.current){bargeStreamRef.current.getTracks().forEach(track=>track.stop());bargeStreamRef.current=null}
  bargeAnalyserRef.current=null;
 }
 async function startBargeInMonitor(epoch){
  stopBargeInMonitor();
  if(!voiceChatRef.current||!navigator.mediaDevices?.getUserMedia||epoch!==speechEpochRef.current)return;
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
   if(epoch!==speechEpochRef.current||!voiceChatRef.current){stream.getTracks().forEach(track=>track.stop());return}
   const ctx=audioContextRef.current||new (window.AudioContext||window.webkitAudioContext)();
   audioContextRef.current=ctx;
   const source=ctx.createMediaStreamSource(stream),analyser=ctx.createAnalyser();
   analyser.fftSize=1024;source.connect(analyser);
   bargeStreamRef.current=stream;bargeSourceRef.current=source;bargeAnalyserRef.current=analyser;
   const samples=new Float32Array(analyser.fftSize);let loudSince=0;
   const inspect=()=>{
    if(epoch!==speechEpochRef.current||!voiceChatRef.current){stopBargeInMonitor();return}
    analyser.getFloatTimeDomainData(samples);let sum=0;
    for(let i=0;i<samples.length;i++)sum+=samples[i]*samples[i];
    const rms=Math.sqrt(sum/samples.length),now=performance.now();
    if(rms>.065){if(!loudSince)loudSince=now;if(now-loudSince>320){stopBargeInMonitor();interruptVoice();return}}
    else loudSince=0;
    bargeFrameRef.current=requestAnimationFrame(inspect);
   };
   bargeFrameRef.current=requestAnimationFrame(inspect);
  }catch(e){console.warn('Barge-in microphone monitor unavailable:',e);setStatus('Не удалось включить контроль перебивания. Можно нажать кнопку «Перебить ответ».')}
 }
 function stopSpeech(){speechEpochRef.current++;stopBargeInMonitor();setSpeaking(false);window.speechSynthesis?.cancel();if(audioSourceRef.current){try{audioSourceRef.current.stop()}catch{}audioSourceRef.current=null}const resolve=speechResolveRef.current;speechResolveRef.current=null;if(resolve)resolve()}
 function exportChat(){const text=messages.map(m=>(m.role==='user'?'Ты':'AI Assistant')+':\n'+m.content).join('\n\n');const blob=new Blob([text],{type:'text/plain;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ai-assistant-chat.txt';a.click();URL.revokeObjectURL(url);setStatus('История диалога экспортирована в TXT.')}
 async function copyMessage(text){try{await navigator.clipboard.writeText(text);setStatus('Ответ скопирован.')}catch{setStatus('Не удалось скопировать. Выдели текст вручную.')}}
 function retryLast(){const last=[...messages].reverse().find(m=>m.role==='user');if(last)send(last.content)}
 function clearMemory(){setMemory({name:'',facts:[]});setStatus('Сохранённая память очищена.');}
 function addMemoryFact(){const value=memoryDraft.trim().slice(0,240);if(!value)return;setMemory(prev=>({...prev,facts:[...prev.facts.filter(x=>x!==value),value].slice(-30)}));setMemoryDraft('');setStatus('Факт добавлен в память этого браузера.')}
 function removeMemoryFact(index){setMemory(prev=>({...prev,facts:prev.facts.filter((_,i)=>i!==index)}));setStatus('Факт удалён из памяти.')}
 function exportMemory(){const payload={format:'ai-assistant-memory',version:1,exportedAt:new Date().toISOString(),memory};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ai-assistant-memory-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setStatus('Резервная копия памяти подготовлена.');}
 async function importMemory(file){if(!file)return;try{const payload=JSON.parse(await file.text());const data=payload?.format==='ai-assistant-memory'?payload.memory:payload;if(!data||typeof data!=='object'||(typeof data.name!=='string'&&!Array.isArray(data.facts)))throw new Error('Файл не похож на резервную копию памяти AI Assistant.');const restored={name:typeof data.name==='string'?data.name.slice(0,60):'',facts:Array.isArray(data.facts)?data.facts.filter(x=>typeof x==='string').map(x=>x.trim().slice(0,240)).filter(Boolean).slice(-30):[]};setMemory(restored);setStatus('Память успешно восстановлена из резервной копии.')}catch(e){setStatus(e.message||'Не удалось прочитать файл резервной копии.')}finally{if(memoryFile.current)memoryFile.current.value=''}}
 function speakSystem(text){if(!('speechSynthesis'in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='ru-RU';u.rate=.94;u.pitch=.82;const selected=voices.find(v=>v.name===voiceName)||voices[0];if(selected)u.voice=selected;window.speechSynthesis.speak(u);}
 function unlockAudio(){try{const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)return;if(!audioContextRef.current)audioContextRef.current=new AudioCtx();if(audioContextRef.current.state==='suspended')audioContextRef.current.resume().catch(()=>{});}catch(e){console.warn('Audio unlock failed:',e)}}
 async function speak(text,shouldContinue=()=>true){
  if(!voice)return;
  const epoch=speechEpochRef.current;
  const active=()=>epoch===speechEpochRef.current&&shouldContinue();
  return new Promise(async resolve=>{
   let finished=false;
   const done=()=>{if(!finished){finished=true;stopBargeInMonitor();setSpeaking(false);if(speechResolveRef.current===done)speechResolveRef.current=null;resolve()}};
   speechResolveRef.current=done;
   try{
    window.speechSynthesis?.cancel();unlockAudio();
    const ctx=audioContextRef.current;if(!ctx)throw new Error('Браузер не поддерживает AudioContext');
    if(ctx.state==='suspended')await ctx.resume();
    if(!ttsModule.current)ttsModule.current=import('@realtimex/piper-tts-web');
    const tts=await ttsModule.current;
    if(!active()){done();return}
    setStatus('Готовлю первую фразу нейросетевого голоса…');
    if(!ttsSessionRef.current||ttsSessionRef.current.voiceId!==neuralVoice){
     ttsSessionRef.current={voiceId:neuralVoice,session:new tts.TtsSession({voiceId:neuralVoice,allowLocalModels:true,fallbackStrategy:'auto',progress:p=>{if(p?.total)setStatus('Загружаю голос: '+Math.round(p.loaded/p.total*100)+'%')}})}
    }
    const parts=String(text).replace(/\s+/g,' ').match(/[^.!?…]+[.!?…]*/g)||[String(text)];
    const chunks=[];let chunk='';
    for(const part of parts){const next=(chunk+' '+part).trim();if(next.length>220&&chunk){chunks.push(chunk);chunk=part.trim()}else chunk=next}
    if(chunk)chunks.push(chunk);
    setSpeaking(true);
    if(voiceChatRef.current)startBargeInMonitor(epoch);
    for(let i=0;i<chunks.length;i++){
     if(!active()){done();return}
     const wav=await ttsSessionRef.current.session.predict(chunks[i].slice(0,500));
     if(!active()){done();return}
     const buffer=await ctx.decodeAudioData(await wav.arrayBuffer());
     if(!active()){done();return}
     const source=ctx.createBufferSource();source.buffer=buffer;source.connect(ctx.destination);audioSourceRef.current=source;
     await new Promise(resolvePart=>{
      source.onended=()=>{if(audioSourceRef.current===source)audioSourceRef.current=null;resolvePart()};
      if(!active()){try{source.stop()}catch{}resolvePart();return}
      source.start(0);
      setStatus('Говорю фразами '+(i+1)+' из '+chunks.length+' · '+(neuralVoice.includes('dmitri')?'Дмитрий':neuralVoice.includes('denis')?'Денис':'Руслан'));
     });
    }
    done();
   }catch(e){
    if(!active()){done();return}
    console.warn('Neural TTS unavailable; using device voice:',e);
    setStatus('Ошибка нейроголоса: '+(e?.message||String(e)).slice(0,140)+' — использую голос телефона.');
    try{
     window.speechSynthesis?.cancel();const u=new SpeechSynthesisUtterance(String(text));u.lang='ru-RU';u.rate=.94;u.pitch=.82;
     const selected=voices.find(v=>v.name===voiceName)||voices[0];if(selected)u.voice=selected;
     setSpeaking(true);if(voiceChatRef.current)startBargeInMonitor(epoch);u.onend=done;u.onerror=done;window.speechSynthesis.speak(u);
    }catch{done()}
   }
  });
 }
 function interruptVoice(){stopSpeech();setStatus('Ответ прерван. Возвращаюсь к прослушиванию…')}
 function testVoice(){unlockAudio();speak('Привет, брат. Я твой AI-помощник. Рад тебя слышать. Чем займёмся сегодня?');}
 async function cloudReply(history,currentMemory,signal,voiceMode=false){setStatus('Отправляю запрос облачному ИИ…');const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({messages:history,memory:currentMemory,voiceMode})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'Бесплатный облачный ИИ временно недоступен. Попробуй ещё раз чуть позже.');return{reply:data.reply||'Облачный ИИ вернул пустой ответ.',provider:data.provider||'Провайдер не указан',model:data.model||'Модель не указана'}}
 async function send(text=input,fromVoice=false){
  const typed=text.trim();const q=[typed,attachment?'\\n\\n[Содержимое файла '+attachment.name+']\\n'+attachment.content:''].filter(Boolean).join('\\n\\n');
  if(!q||busy)return;
  const voiceSession=voiceSessionRef.current;if(fromVoice)voiceRequestRef.current=true;
  unlockAudio();setInput('');setAttachment(null);if(attachmentFile.current)attachmentFile.current.value='';
  const next=[...messages,{role:'user',content:q}];setMessages(next);const updatedMemory=learnFromMessage(memory,q);if(updatedMemory!==memory)setMemory(updatedMemory);setBusy(true);
  const controller=new AbortController();requestController.current=controller;
  const history=next.filter(m=>m.role==='user'||m.role==='assistant').slice(-10);
  try{
   const result=await cloudReply(history,updatedMemory,controller.signal,fromVoice||voiceChatRef.current);
   setMessages(x=>[...x,{role:'assistant',content:result.reply+'\\n\\n☁️ Облачный сервис: '+result.provider+' · '+result.model}]);
   const sessionStillActive=!fromVoice||(voiceChatRef.current&&voiceSessionRef.current===voiceSession);
   if(sessionStillActive){if(voiceChatRef.current||fromVoice)await speak(result.reply,()=>!fromVoice||(voiceChatRef.current&&voiceSessionRef.current===voiceSession));else speak(result.reply);}
   setStatus('Ответ через '+result.provider+' · '+result.model);
  }catch(e){
   if(e?.name==='AbortError'){setStatus('Запрос остановлен.');}
   else{console.warn('Cloud AI unavailable:',e);const errorText='Облачный ИИ сейчас недоступен: '+e.message+' Повтори попытку немного позже.';setMessages(x=>[...x,{role:'assistant',content:errorText}]);setStatus('Облако недоступно. Локальный режим отключён, чтобы не нагружать телефон.');if(fromVoice&&voiceChatRef.current&&voiceSessionRef.current===voiceSession)await speak('Сейчас не удалось подключиться к облачному помощнику. Попробуй ещё раз через минуту.');}
  }finally{
   if(requestController.current===controller)requestController.current=null;setBusy(false);if(fromVoice)voiceRequestRef.current=false;
   if(voiceChatRef.current&&(!fromVoice||voiceSessionRef.current===voiceSession)){clearTimeout(voiceRestartTimer.current);voiceRestartTimer.current=setTimeout(()=>startListening(),650);}
  }
 }
 function stopRequest(){requestController.current?.abort();stopSpeech();setStatus('Останавливаю запрос и озвучивание…')}
 async function readAttachment(file){
  if(!file)return;
  const ext=file.name.split('.').pop()?.toLowerCase();
  const isPdf=ext==='pdf',isImage=['jpg','jpeg','png','webp'].includes(ext);
  const allowed=['txt','md','csv','json','pdf','jpg','jpeg','png','webp'];
  if(!allowed.includes(ext)){setStatus('Поддерживаются TXT, MD, CSV, JSON, PDF, JPG, PNG и WEBP.');return}
  if(file.size>(isPdf||isImage?5*1024*1024:100000)){setStatus('Файл больше допустимого размера: 5 МБ для PDF/фото или 100 КБ для текста.');return}
  let ocrWorker=null;
  async function recognizeCanvas(canvas,label){
   if(!ocrWorker){setStatus('Загружаю OCR для русского и английского текста… При первом запуске нужны интернет и загрузка языковой модели.');const Tesseract=await import('tesseract.js');ocrWorker=await Tesseract.createWorker('rus+eng',1,{logger:m=>{if(m.status==='recognizing text')setStatus('Распознаю '+label+': '+Math.round((m.progress||0)*100)+'%');else if(m.status==='loading language traineddata')setStatus('Загружаю языковые данные OCR… '+Math.round((m.progress||0)*100)+'%')}})}
   const result=await ocrWorker.recognize(canvas);
   return (result?.data?.text||'').trim();
  }
  function fitCanvas(source,width,height,maxSide=1500){
   const scale=Math.min(1,maxSide/Math.max(width,height));
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
   const ctx=canvas.getContext('2d',{willReadFrequently:false});if(!ctx)throw new Error('Не удалось подготовить изображение для распознавания.');
   ctx.drawImage(source,0,0,canvas.width,canvas.height);return canvas;
  }
  try{
   let content='';
   if(isPdf){
    setStatus('Читаю PDF на устройстве…');
    const pdfjs=await import('pdfjs-dist');
    const workerUrl=(await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    pdfjs.GlobalWorkerOptions.workerSrc=workerUrl;
    const pdf=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWorkerFetch:false}).promise;
    const pageLimit=Math.min(pdf.numPages,12),chunks=[];let total=0,scannedPages=0;
    for(let pageNo=1;pageNo<=pageLimit&&total<8000;pageNo++){
     const page=await pdf.getPage(pageNo),textContent=await page.getTextContent();
     let pageText=textContent.items.map(item=>item.str||'').join(' ').trim();
     if(pageText.length<25&&scannedPages<3){
      scannedPages++;
      const viewport=page.getViewport({scale:1});
      const pageScale=Math.min(1,1400/Math.max(viewport.width,viewport.height));
      const renderCanvas=document.createElement('canvas');renderCanvas.width=Math.max(1,Math.round(viewport.width*pageScale));renderCanvas.height=Math.max(1,Math.round(viewport.height*pageScale));
      const ctx=renderCanvas.getContext('2d');if(!ctx)throw new Error('Не удалось подготовить страницу PDF.');
      await page.render({canvasContext:ctx,viewport:page.getViewport({scale:renderCanvas.width/viewport.width})}).promise;
      pageText=await recognizeCanvas(renderCanvas,'страницу '+pageNo);
      renderCanvas.width=0;renderCanvas.height=0;
     }
     if(pageText){const chunk='[Страница '+pageNo+']\\n'+pageText;chunks.push(chunk);total+=chunk.length}
    }
    content=chunks.join('\\n\\n');
    if(!content.trim())throw new Error('В PDF не удалось извлечь текст. Возможно, документ защищён или содержит только изображения с плохим качеством.');
    const extra=pdf.numPages>pageLimit?' Обработаны первые '+pageLimit+' из '+pdf.numPages+' страниц.':'';
    setAttachment({name:file.name,content:content.slice(0,8000)});
    setStatus('PDF обработан на устройстве. Извлечён текст до 8 000 символов.'+(scannedPages?' Распознано сканированных страниц: '+scannedPages+'.':'')+extra);
   }else if(isImage){
    setStatus('Подготавливаю фотографию для распознавания…');
    const bitmap=await createImageBitmap(file);
    const canvas=fitCanvas(bitmap,bitmap.width,bitmap.height,1800);bitmap.close?.();
    content=await recognizeCanvas(canvas,'фотографию');
    canvas.width=0;canvas.height=0;
    if(!content)throw new Error('На фото не удалось распознать текст. Попробуй более чёткое и ровное изображение.');
    setAttachment({name:file.name,content:content.slice(0,8000)});
    setStatus('Текст на фото распознан локально. В запрос войдёт до 8 000 символов.');
   }else{
    content=await file.text();
    if(content.includes('\\u0000'))throw new Error('Файл похож на бинарный, а не текстовый.');
    setAttachment({name:file.name,content:content.slice(0,8000)});
    setStatus(content.length>8000?'Файл прочитан; в запрос войдут первые 8 000 символов.':'Файл прочитан и готов к отправке.');
   }
  }catch(e){console.warn('Attachment read failed:',e);setStatus(e.message||'Не удалось прочитать файл.')}
  finally{if(ocrWorker){try{await ocrWorker.terminate()}catch{}}if(attachmentFile.current)attachmentFile.current.value=''}
 }
 function startListening(){
  if(!voiceChatRef.current||recognition.current||voiceRequestRef.current||busy)return;
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){voiceChatRef.current=false;voiceSessionRef.current++;setVoiceChat(false);setStatus('Голосовой ввод не поддерживается. Открой приложение в Chrome на Android.');return}
  try{
   const r=new SR();recognition.current=r;r.lang='ru-RU';r.continuous=false;r.interimResults=true;r.maxAlternatives=1;
   r.onstart=()=>{setListening(true);setStatus('Слушаю тебя… Говори спокойно, я не тороплю.')};
   r.onresult=e=>{
    let transcript='';for(let i=e.resultIndex;i<e.results.length;i++){const part=e.results[i]?.[0]?.transcript||'';if(e.results[i].isFinal)transcript+=part}
    transcript=transcript.trim();if(transcript&&transcript!==lastVoiceTranscriptRef.current){lastVoiceTranscriptRef.current=transcript;voiceRequestRef.current=true;try{r.stop()}catch{}send(transcript,true)}
   };
   r.onerror=e=>{
    setListening(false);
    if(e?.error==='not-allowed'||e?.error==='service-not-allowed'||e?.error==='audio-capture'){
     voiceChatRef.current=false;voiceSessionRef.current++;setVoiceChat(false);setStatus(e.error==='audio-capture'?'Не найден микрофон. Проверь подключение микрофона.':'Нет доступа к микрофону. Разреши его для сайта в настройках браузера.');
    }else if(e?.error==='network')setStatus('Служба распознавания временно недоступна. Пробую восстановить соединение…');
    else if(e?.error==='no-speech')setStatus('Не услышал речь. Продолжаю слушать…');
   };
   r.onend=()=>{
    if(recognition.current===r)recognition.current=null;setListening(false);
    if(voiceChatRef.current&&!voiceRequestRef.current){clearTimeout(voiceRestartTimer.current);voiceRestartTimer.current=setTimeout(()=>startListening(),750)}
   };
   r.start();setStatus('Запускаю микрофон…');
  }catch(e){recognition.current=null;setListening(false);setStatus('Не удалось включить микрофон: '+(e?.message||String(e)).slice(0,120));if(voiceChatRef.current){clearTimeout(voiceRestartTimer.current);voiceRestartTimer.current=setTimeout(()=>startListening(),1200)}}
 }
 async function toggleLiveVoice(){
  if(liveVoiceRef.current){liveVoiceRef.current.stop();liveVoiceRef.current=null;setLiveConnected(false);setSpeaking(false);setStatus('Потоковый разговор завершён.');return}
  if(liveConnecting)return;
  if(!liveApiKey.trim()){setStatus('Введи ключ Google AI Studio в поле рядом с кнопкой «Живой разговор».');return}
  if(voiceChatRef.current){voiceChatRef.current=false;voiceSessionRef.current++;setVoiceChat(false);clearTimeout(voiceRestartTimer.current);requestController.current?.abort();try{recognition.current?.stop()}catch{}recognition.current=null;stopSpeech()}
  setLiveConnecting(true);setStatus('Запускаю настоящий потоковый голосовой канал…');
  try{
   const session=await startGeminiLiveVoice(liveApiKey.trim(),{
    onStatus:setStatus,
    onConnected:()=>setLiveConnected(true),
    onSpeaking:setSpeaking,
    onInputTranscript:(value)=>{liveTranscriptRef.current.input=value},
    onOutputTranscript:(value)=>{liveTranscriptRef.current.output=value},
    onTurnComplete:turn=>{
     const userText=(turn.input||liveTranscriptRef.current.input||'').trim();
     const assistantText=(turn.output||liveTranscriptRef.current.output||'').trim();
     setMessages(prev=>[...prev,...(userText?[{role:'user',content:userText}]:[]),...(assistantText?[{role:'assistant',content:assistantText+'\\n\\n☁️ Облачный сервис: Google Gemini Live · gemini-3.8-live'}]:[])]);
     liveTranscriptRef.current={input:'',output:''};
    },
    onDisconnected:message=>{liveVoiceRef.current=null;setLiveConnected(false);setSpeaking(false);setStatus(message)},
    onError:message=>{setLiveConnected(false);setSpeaking(false);setStatus(message)}
   },JSON.stringify({memory:{name:memory.name,facts:memory.facts},recentConversation:messages.filter(m=>m?.role==='user'||m?.role==='assistant').slice(-6).map(m=>({role:m.role,content:String(m.content||'').slice(0,800)}))}));
   if(liveVoiceRef.current){session.stop();return}
   liveVoiceRef.current=session;setLiveConnected(true);setStatus('Живой разговор подключён. Говори — я слушаю.');
  }catch(e){setLiveConnected(false);setStatus('Не удалось запустить Gemini Live: '+(e?.message||String(e)).slice(0,220))}
  finally{setLiveConnecting(false)}
 }
 function toggleVoiceChat(){
  if(voiceChatRef.current){
   voiceChatRef.current=false;voiceSessionRef.current++;voiceRequestRef.current=false;setVoiceChat(false);clearTimeout(voiceRestartTimer.current);
   requestController.current?.abort();try{recognition.current?.stop()}catch{}recognition.current=null;stopSpeech();setListening(false);setBusy(false);setStatus('Голосовой разговор завершён.');return;
  }
  unlockAudio();voiceSessionRef.current++;lastVoiceTranscriptRef.current='';voiceChatRef.current=true;setVoiceChat(true);setStatus('Включаю голосовой разговор…');startListening();
 }
 useEffect(()=>()=>{voiceChatRef.current=false;voiceSessionRef.current++;clearTimeout(voiceRestartTimer.current);try{recognition.current?.stop()}catch{}liveVoiceRef.current?.stop();window.speechSynthesis?.cancel();stopBargeInMonitor();if(audioSourceRef.current){try{audioSourceRef.current.stop()}catch{}}},[]);
 function mic(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){setStatus('Голосовой ввод не поддерживается этим браузером');return}if(listening){recognition.current?.stop();setListening(false);return}const r=new SR();recognition.current=r;r.lang='ru-RU';r.interimResults=false;r.onresult=e=>send(e.results[0][0].transcript);r.onerror=()=>{setListening(false);setStatus('Не удалось распознать речь')};r.onend=()=>setListening(false);r.start();setListening(true);setStatus('Слушаю…')}

 const [diag,setDiag]=useState({running:false,checkedAt:'',items:[]});
 const [providerDiag,setProviderDiag]=useState({running:false,checkedAt:'',results:[]});
 async function checkProviders(){if(providerDiag.running)return;setProviderDiag({running:true,checkedAt:'',results:[]});try{const r=await fetch('/api/diagnostics',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Не удалось проверить провайдеры.');setProviderDiag({running:false,checkedAt:new Date().toLocaleString('ru-RU'),results:Array.isArray(d.results)?d.results:[]})}catch(e){setProviderDiag({running:false,checkedAt:new Date().toLocaleString('ru-RU'),results:[{name:'Проверка серверов',ok:false,detail:e.message||'Сетевая ошибка'}]})}}
 async function runDiagnostics(){
  if(diag.running)return;
  setDiag({running:true,checkedAt:'',items:[]});
  const items=[];const add=(name,ok,detail)=>items.push({name,ok,detail});
  try{const k='ai-assistant-diagnostic-test';localStorage.setItem(k,'ok');const ok=localStorage.getItem(k)==='ok';localStorage.removeItem(k);add('Локальное хранилище',ok,ok?'Память браузера доступна.':'Тестовая запись не прочитана.')}catch(e){add('Локальное хранилище',false,e.message||'Доступ запрещён.')}
  try{const h=JSON.parse(localStorage.getItem('ai-assistant-history')||'[]');add('История чата',Array.isArray(h),'Сообщений: '+(Array.isArray(h)?h.length:0))}catch{add('История чата',false,'Не удалось прочитать историю.')}
  const sr=!!(window.SpeechRecognition||window.webkitSpeechRecognition);
  add('Голосовой ввод',sr,sr?'Web Speech API доступен.':'API распознавания речи не найден.');
  add('Системное озвучивание',!!window.speechSynthesis,window.speechSynthesis?'SpeechSynthesis доступен.':'SpeechSynthesis недоступен.');
  add('Микрофон API',!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia),navigator.mediaDevices?.getUserMedia?'API доступен; разрешение проверяется при записи.':'API микрофона недоступен.');
  add('Piper',!!ttsModule.current,ttsModule.current?'Модуль загружался в этой вкладке.':'Не проверялся полностью; нажми «Проверить» в настройках голоса.');
  setDiag({running:true,checkedAt:new Date().toLocaleString('ru-RU'),items:[...items]});
  try{setStatus('Проверяю реальный ответ облачного ИИ…');const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:[{role:'user',content:'Ответь одним словом: ПРОВЕРКА'}],memory:{}})});const data=await response.json().catch(()=>({}));add('Облачный ИИ',response.ok&&typeof data.reply==='string'&&!!data.reply.trim(),response.ok?'Ответ получен через '+(data.provider||'неизвестный провайдер')+'. Модель: '+(data.model||'название не сообщено'):'Ошибка '+response.status+': '+(data.error||'нет подробностей'))}catch(e){add('Облачный ИИ',false,e.message||'Сетевая ошибка.')}
  setDiag({running:false,checkedAt:new Date().toLocaleString('ru-RU'),items});setStatus('Диагностика завершена. Результаты показаны на экране.');
 }

 function comfyBase(){const raw=comfyUrl.trim().replace(/\/$/,'');if(!raw)throw new Error('Введи HTTPS-адрес ComfyUI API.');const u=new URL(raw);if(u.protocol!=='https:'&&u.hostname!=='localhost'&&u.hostname!=='127.0.0.1')throw new Error('Для удалённого сервера нужен HTTPS.');return raw}
 function replaceComfyTokens(value,vars){if(typeof value==='string')return Object.entries(vars).reduce((s,[k,v])=>s.split('{{'+k+'}}').join(v??''),value);if(Array.isArray(value))return value.map(v=>replaceComfyTokens(v,vars));if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,replaceComfyTokens(v,vars)]));return value}
 async function comfyHeaders(){return comfyToken.trim()?{Authorization:'Bearer '+comfyToken.trim()}:{ }}
 async function importComfyWorkflow(file){if(!file)return;try{if(file.size>2*1024*1024)throw new Error('Workflow слишком большой: максимум 2 МБ.');const raw=await file.text();const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||!Object.keys(parsed).length)throw new Error('Файл не похож на API workflow ComfyUI.');if(!JSON.stringify(parsed).includes('{{PROMPT}}'))throw new Error('В workflow не найден маркер {{PROMPT}}. Добавь его в positive prompt.');setComfyWorkflow(JSON.stringify(parsed,null,2));setComfyStatus('Workflow загружен и проверен · '+Object.keys(parsed).length+' узлов');}catch(e){setComfyStatus('Workflow не загружен: '+(e.message||'ошибка чтения'));}finally{if(comfyWorkflowFileRef.current)comfyWorkflowFileRef.current.value=''}}
 async function testComfy(){try{const base=comfyBase();setComfyStatus('Проверяю сервер…');const res=await fetch(base+'/system_stats',{headers:await comfyHeaders()});if(!res.ok)throw new Error('HTTP '+res.status);const data=await res.json();setComfyStatus('Подключено · ComfyUI отвечает'+(data.system?.comfyui_version?' · '+data.system.comfyui_version:''));}catch(e){setComfyStatus('Нет соединения: '+(e.message||'проверь адрес, HTTPS и CORS'));}}
 async function startComfyGeneration(){
  if(comfyBusy)return;
  let base;
  try{
   base=comfyBase();
   if(!comfyWorkflow.trim())throw new Error('Сначала загрузи API workflow JSON из ComfyUI (Save API Format).');
   if(videoMode==='image'&&!comfyImage)throw new Error('Для режима «Фото → видео» сначала выбери исходное фото.');
   if(comfyImage&&(!['image/png','image/jpeg','image/webp'].includes(comfyImage.type)||comfyImage.size>20*1024*1024))throw new Error('Фото должно быть PNG/JPG/WEBP и не больше 20 МБ.');
   let workflow=JSON.parse(comfyWorkflow);
   if(!workflow||typeof workflow!=='object'||Array.isArray(workflow)||!Object.keys(workflow).length)throw new Error('Workflow должен быть непустым JSON-объектом ComfyUI API.');
   const workflowText=JSON.stringify(workflow);
   if(!workflowText.includes('{{PROMPT}}'))throw new Error('В workflow не найден {{PROMPT}}. Добавь этот маркер в поле positive prompt.');
   if(videoMode==='image'&&!workflowText.includes('{{IMAGE_FILENAME}}'))throw new Error('Для режима фото добавь {{IMAGE_FILENAME}} в поле LoadImage workflow.');
   if(videoNarration.trim()&&!workflowText.includes('{{NARRATION}}'))throw new Error('В workflow не найден {{NARRATION}}. Добавь маркер в совместимый текстовый/TTS-узел или очисти поле диктора.');
   if(videoNarration.trim())setVideoNotice('Текст диктора передаётся в workflow. Для слышимой речи сам workflow должен содержать совместимые узлы TTS/аудио.');
   setComfyBusy(true);setComfyResult(null);setComfyStatus('Проверяю GPU-сервер…');
   const controller=new AbortController();comfyAbortRef.current=controller;
   const headers=await comfyHeaders();
   const ping=await fetch(base+'/system_stats',{headers,signal:controller.signal});
   if(!ping.ok)throw new Error('ComfyUI не отвечает: HTTP '+ping.status);
   const serverInfo=await ping.json().catch(()=>({}));
   if(serverInfo.system?.comfyui_version)setComfyStatus('ComfyUI '+serverInfo.system.comfyui_version+' · проверяю workflow…');
   let imageName='';
   if(comfyImage&&videoMode==='image'){
    setComfyStatus('Загружаю исходное фото в ComfyUI…');
    const form=new FormData();form.append('image',comfyImage);form.append('overwrite','true');
    const uploaded=await fetch(base+'/upload/image',{method:'POST',headers,body:form,signal:controller.signal});
    const up=await uploaded.json().catch(()=>({}));
    if(!uploaded.ok||!up.name)throw new Error('Не удалось загрузить фото: '+(up.error||uploaded.status));
    imageName=up.name;
   }
   const graph=replaceComfyTokens(workflow,{PROMPT:videoPrompt,NEGATIVE_PROMPT:comfyNegative,IMAGE_FILENAME:imageName,NARRATION:videoNarration});
   setComfyStatus('Отправляю задачу в очередь ComfyUI…');
   const submitted=await fetch(base+'/prompt',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({prompt:graph}),signal:controller.signal});
   const job=await submitted.json().catch(()=>({}));
   if(!submitted.ok||!job.prompt_id){const details=job.node_errors?JSON.stringify(job.node_errors).slice(0,900):'';throw new Error((job.error?.message||job.error||'ComfyUI не принял workflow · HTTP '+submitted.status)+(details?' · Узлы: '+details:''));}
   setComfyStatus('Задача '+job.prompt_id.slice(0,8)+' в очереди. Генерация идёт на GPU-сервере…');
   let history=null;
   for(let attempt=0;attempt<480;attempt++){
    await new Promise((resolve,reject)=>{const abort=()=>{clearTimeout(t);reject(new DOMException('Stopped','AbortError'))};const t=setTimeout(()=>{controller.signal.removeEventListener('abort',abort);resolve()},2500);controller.signal.addEventListener('abort',abort,{once:true})});
    const poll=await fetch(base+'/history/'+encodeURIComponent(job.prompt_id),{headers,signal:controller.signal});
    if(!poll.ok)continue;
    const data=await poll.json();history=data[job.prompt_id]||data;
    if(history?.status?.status_str==='error')throw new Error('ComfyUI сообщил об ошибке генерации. Проверь очередь и консоль ComfyUI.');
    if(history?.status?.completed===true||history?.status?.status_str==='success')break;
    if(attempt%8===0){let queueText='';try{const qr=await fetch(base+'/queue',{headers,signal:controller.signal});if(qr.ok){const q=await qr.json();const running=Array.isArray(q.queue_running)?q.queue_running.length:0;const pending=Array.isArray(q.queue_pending)?q.queue_pending.length:0;queueText=' · в очереди: '+pending+', выполняется: '+running;}}catch{}setComfyStatus('Генерация выполняется… прошло '+Math.round((attempt+1)*2.5)+' сек.'+queueText);}
   }
   if(!history?.outputs)throw new Error('Задача ещё выполняется или не вернула результат. Открой очередь ComfyUI и проверь статус по ID '+job.prompt_id);
   const media=[];
   for(const node of Object.values(history.outputs))for(const kind of ['videos','gifs','images'])for(const file of (node?.[kind]||[])){
    if(!file?.filename)continue;
    const url=base+'/view?'+new URLSearchParams({filename:file.filename,subfolder:file.subfolder||'',type:file.type||'output'}).toString();
    setComfyStatus('Загружаю результат: '+file.filename+'…');
    const asset=await fetch(url,{headers,signal:controller.signal});
    if(!asset.ok)throw new Error('Не удалось получить '+file.filename+' · HTTP '+asset.status);
    const blob=await asset.blob();
    if(!blob.size)throw new Error('ComfyUI вернул пустой файл: '+file.filename);
    const objectUrl=URL.createObjectURL(blob);
    media.push({url:objectUrl,objectUrl,sourceUrl:url,filename:file.filename,kind,mime:blob.type});
   }
   if(!media.length)throw new Error('Workflow завершился, но в outputs нет видео или изображений. Добавь SaveVideo или SaveImage в workflow.');
   setComfyResult({promptId:job.prompt_id,media});setComfyStatus('Готово · '+media.length+' файл(а) получено из ComfyUI.');
  }catch(e){setComfyStatus(e.name==='AbortError'?'Остановлено отслеживание. Задача на сервере может продолжать выполняться.':'Ошибка: '+(e.message||'неизвестная ошибка'))}
  finally{comfyAbortRef.current=null;setComfyBusy(false)}
 }
 function stopComfyTracking(){comfyAbortRef.current?.abort();setComfyBusy(false);setComfyStatus('Отслеживание остановлено. Это не отменяет уже запущенную задачу на GPU.')}
 const remembered=memory.name||memory.facts.length;
 return <main className="shell"><header><div className="logo">AI</div><div><h1>AI Assistant <span>2.0.1</span></h1><p>Персональный помощник</p></div><div className="live"><i/> готов</div><button type="button" className="clear" onClick={exportChat} title="Скачать переписку">Экспорт</button><button type="button" className="clear" onClick={clearChat} title="Очистить историю диалога">Очистить чат</button></header>
 <section className="hero"><div className="orb">✦</div><div><h2>Чем займёмся сегодня?</h2><p>Облачный ИИ · без тяжёлой нагрузки на телефон.</p></div></section> 
 <section className="diagnostics"><div className="diagnostic-head"><div><b>🩺 Самодиагностика</b><p>Проверка браузера, памяти, голосовых интерфейсов и реального облачного ответа.</p></div><button type="button" onClick={runDiagnostics} disabled={diag.running}>{diag.running?'Проверяю…':'Запустить проверку'}</button></div>{diag.checkedAt&&<small className="diag-time">Последняя проверка: {diag.checkedAt}</small>}{diag.items.length>0&&<div className="diag-results">{diag.items.map((item,i)=><div className="diag-item" key={i}><span className={item.ok?'diag-ok':'diag-bad'}>{item.ok?'✓':'!'}</span><div><b>{item.name}</b><p>{item.detail}</p></div></div>)}</div>}<div className="provider-check"><button type="button" onClick={checkProviders} disabled={providerDiag.running}>{providerDiag.running?'Проверяю оба сервиса…':'Проверить каждый облачный сервис отдельно'}</button>{providerDiag.checkedAt&&<small>Проверено: {providerDiag.checkedAt}</small>}{providerDiag.results.map((p,i)=><div className="diag-item" key={i}><span className={p.ok?'diag-ok':'diag-bad'}>{p.ok?'✓':'!'}</span><div><b>{p.name}</b><p>{p.detail} {p.status?'· HTTP '+p.status:''} {p.latencyMs?'· '+p.latencyMs+' мс':''}</p></div></div>)}</div><small>Проверка каждого сервиса отправляет отдельный короткий запрос и может расходовать бесплатную квоту. Активный провайдер последнего ответа отображается внизу экрана. Piper полностью проверяется только при воспроизведении.</small></section>
 <section className="video-studio">
  <div className="video-heading"><div><b>🎬 AI-видеостудия · HD + ComfyUI</b><p>Подготовь сцену и озвучку, затем открой подходящий бесплатный генератор.</p></div><span className="free-tag">FREE DEMO</span></div>
  <div className="video-modes"><button type="button" className={videoMode==='text'?'chosen':''} onClick={()=>setVideoMode('text')}>Текст → видео</button><button type="button" className={videoMode==='image'?'chosen':''} onClick={()=>setVideoMode('image')}>Фото + голос → видео</button></div>
  <label className="video-label">Промпт сцены</label>
  <textarea className="video-prompt" value={videoPrompt} onChange={e=>setVideoPrompt(e.target.value)} placeholder="Опиши сцену, движение персонажей, камеру, свет и стиль…"/>
  <label className="video-label">Текст диктора / реплики (для совместимого workflow)</label>
  <textarea className="video-prompt video-script" value={videoNarration} onChange={e=>setVideoNarration(e.target.value)} placeholder="Текст передаётся только через маркер {{NARRATION}}. Чтобы в MP4 действительно был голос, workflow должен содержать узлы синтеза речи и сведения аудио с видео."/>
  <div className="video-actions">
   <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(videoPrompt);setVideoNotice('Промпт сцены скопирован.')}catch{setVideoNotice('Не удалось скопировать промпт.')}}}>Копировать промпт</button>
   <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(videoNarration);setVideoNotice('Текст озвучки скопирован.')}catch{setVideoNotice('Не удалось скопировать текст.')}}} disabled={!videoNarration.trim()}>Копировать озвучку</button>
   <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText('VIDEO PROMPT:\n'+videoPrompt+'\n\nRUSSIAN VOICEOVER:\n'+videoNarration);setVideoNotice('Пакет промпта и озвучки скопирован.')}catch{setVideoNotice('Не удалось скопировать пакет.')}}}>Копировать всё</button>
  </div>
  <details className="comfy-panel">
   <summary>⚙️ Подключить собственный GPU через ComfyUI · реальная генерация</summary>
   <p>Это подключение к настоящему ComfyUI API. Модель запускается на твоём GPU или арендованном GPU-сервере; Vercel не выполняет генерацию видео.</p>
   <div className="comfy-actions"><a href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/video_hunyuan_video_1.5_720p_t2v.json" target="_blank" rel="noreferrer">Шаблон Hunyuan T2V ↗</a><a href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/video_hunyuan_video_1.5_720p_i2v.json" target="_blank" rel="noreferrer">Шаблон Hunyuan I2V ↗</a><a href="https://huggingface.co/Comfy-Org/HunyuanVideo_1.5_repackaged" target="_blank" rel="noreferrer">Веса модели ↗</a></div>
   <label className="video-label">HTTPS-адрес ComfyUI API</label>
   <input className="comfy-input" value={comfyUrl} onChange={e=>setComfyUrl(e.target.value)} placeholder="https://твой-gpu-сервер:8188"/>
   <div className="comfy-actions"><button type="button" onClick={testComfy}>Проверить подключение</button><input type="password" autoComplete="off" value={comfyToken} onChange={e=>setComfyToken(e.target.value)} placeholder="Bearer token (если требуется)"/></div>
   <label className="video-label">Negative prompt (необязательно)</label><textarea className="video-prompt video-script" value={comfyNegative} onChange={e=>setComfyNegative(e.target.value)} placeholder="Что исключить из кадра…"/>
   <label className="video-label">ComfyUI API workflow JSON</label>
   <div className="comfy-actions"><button type="button" onClick={()=>comfyWorkflowFileRef.current?.click()}>Загрузить workflow JSON</button><input ref={comfyWorkflowFileRef} type="file" accept="application/json,.json" hidden onChange={e=>importComfyWorkflow(e.target.files?.[0])}/><span>{comfyWorkflow?'Workflow готов':'Файл не выбран'}</span></div>
   <textarea className="video-prompt comfy-workflow" value={comfyWorkflow} onChange={e=>setComfyWorkflow(e.target.value)} placeholder={'Вставь JSON из ComfyUI → Save (API Format). В positive prompt добавь {{PROMPT}}; для LoadImage используй {{IMAGE_FILENAME}}; при необходимости добавь {{NEGATIVE_PROMPT}}.'}/>
   <div className="comfy-actions"><button type="button" onClick={()=>comfyImageRef.current?.click()}>Выбрать фото для I2V</button><input ref={comfyImageRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file&&file.size>20*1024*1024){setComfyStatus('Фото слишком большое: максимум 20 МБ.');e.target.value='';return}setComfyImage(file||null)}}/></div>
   {comfyImage&&<small>Фото: {comfyImage.name}</small>}
   <div className="comfy-actions"><button type="button" className="video-open" onClick={startComfyGeneration} disabled={comfyBusy}>{comfyBusy?'Генерирую…':'🚀 Создать видео на GPU'}</button>{comfyBusy&&<button type="button" onClick={stopComfyTracking}>Остановить отслеживание</button>}</div>
   <small className="comfy-status">{comfyStatus}</small>
   {comfyResult&&<div className="comfy-results">{comfyResult.media.map((item,i)=><div key={i}>{item.kind==='videos'||/\.(mp4|webm|mov)$/i.test(item.filename)?<video controls playsInline preload="metadata" src={item.url}/>:<img src={item.url} alt="Результат ComfyUI"/>}<a href={item.url} download={item.filename}>Скачать {item.filename}</a></div>)}</div>}
   <small>Подготовка: установи ComfyUI с Wan 2.2 или LTX Video на GPU-машине; включи API и CORS для домена этого приложения (например, --enable-cors-header https://aiassistant201.vercel.app). Экспортируй workflow через Save (API Format). Замени текст позитивного промпта маркером {{PROMPT}}, поле negative prompt — {{NEGATIVE_PROMPT}}, а имя файла в LoadImage — {{IMAGE_FILENAME}}. Для S2V добавь в граф загрузчик аудио и укажи имя аудиофайла вручную через сам ComfyUI. API-токен не сохраняется. Не публикуй открытый GPU endpoint без защиты.</small>
  </details>
  <div className="video-provider-list">
   <div className="video-provider"><b>Бесплатный GPU · Kaggle Notebooks</b><p>Kaggle выдаёт временную GPU-сессию для экспериментов, а не постоянный API-сервер. Доступность ускорителя и недельная квота меняются. После генерации скачай MP4 из Kaggle и загрузи его сюда — AI Assistant покажет готовый ролик.</p><a className="video-open secondary" href="https://www.kaggle.com/code" target="_blank" rel="noreferrer">Открыть Kaggle Notebooks ↗</a><a className="video-open secondary" href="https://www.kaggle.com/notebooks/welcome?src=https://raw.githubusercontent.com/mirav933-stack/AI-Assistant-2.0.1/feat/openx-flow-video-engine/notebooks/kaggle_gpu_diagnostics.ipynb" target="_blank" rel="noreferrer">Открыть диагностику GPU в Kaggle ↗</a><button type="button" className="video-open secondary" onClick={()=>gpuReportRef.current?.click()}>Загрузить отчёт о GPU</button><input ref={gpuReportRef} type="file" accept="application/json,.json" hidden onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;if(file.size>100*1024){setVideoNotice("Отчёт слишком большой: максимум 100 КБ.");return}const reader=new FileReader();reader.onload=()=>{try{const data=JSON.parse(String(reader.result||""));if(typeof data.gpu_detected!=="boolean"||typeof data.vram_gib!=="number"||!Number.isFinite(data.vram_gib)||typeof data.recommendation!=="string")throw new Error("Неверный формат отчёта");setGpuReport(data);setVideoNotice("Отчёт GPU загружен: "+(data.gpu_name||"видеокарта не определена"))}catch{setVideoNotice("Не удалось прочитать отчёт GPU. Используй JSON из диагностического ноутбука.")}};reader.onerror=()=>setVideoNotice("Ошибка чтения файла отчёта.");reader.readAsText(file)}}/>{gpuReport&&<div className="gpu-report"><b>Отчёт о GPU</b><span>{gpuReport.gpu_detected?"Видеокарта: "+(gpuReport.gpu_name||"обнаружена"):"Видеокарта не обнаружена"}</span><span>Видеопамять: {gpuReport.vram_gib} ГБ</span><span>CUDA: {gpuReport.cuda_runtime||"не указана"}</span><p>{gpuReport.recommendation}</p></div>}<a className="video-open secondary" href="https://www.kaggle.com/docs/efficient-gpu-usage" target="_blank" rel="noreferrer">Официальные условия бесплатного GPU Kaggle ↗</a><a className="video-open secondary" href="https://github.com/mirav933-stack/AI-Assistant-2.0.1/blob/main/docs/KAGGLE_WAN22.md" target="_blank" rel="noreferrer">Инструкция и проверка GPU ↗</a><button type="button" className="video-open secondary" onClick={()=>videoImportRef.current?.click()}>Загрузить готовый ролик из Kaggle</button><input ref={videoImportRef} type="file" accept="video/mp4,video/webm,video/quicktime" hidden onChange={e=>{const file=e.target.files?.[0];if(file)setImportedVideo({url:URL.createObjectURL(file),name:file.name});e.target.value=''}}/>{importedVideo&&<div className="comfy-results"><div><video controls playsInline src={importedVideo.url}/><a href={importedVideo.url} download={importedVideo.name}>Скачать / сохранить {importedVideo.name}</a></div></div>}</div>
   <div className="video-provider"><b>🤖 Агент длинных видео · OpenX Flow (MIT)</b><p>Автономный конвейер: сценарий, сцены, Wan 2.2, сохранение визуальной непрерывности, диктор, музыка, субтитры и сборка. Код бесплатный и MIT, но для генерации всё равно нужен собственный GPU или отдельный GPU backend; бесплатное облако без лимита не предоставляется.</p><div className="comfy-actions"><a href="https://github.com/OpenX-Inc/flow" target="_blank" rel="noreferrer">GitHub OpenX Flow ↗</a><a href="https://github.com/mirav933-stack/AI-Assistant-2.0.1/blob/main/docs/VIDEO_ENGINE_SETUP.md" target="_blank" rel="noreferrer">План установки ↗</a></div></div>
   <div className="video-provider"><b>Локальная AI-студия · WanGP Showrunner / Deepy</b><p>Очень мощная отдельная локальная студия с агентом, очередью и моделями Wan, LongCat, LTX и другими. Важно: лицензия WanGP Community License 2.0 разрешает бесплатное локальное использование и продажу созданных видео, но запрещает без отдельного письменного разрешения встраивать WanGP в платный продукт или предоставлять платный hosted/API/SaaS-доступ. Это отдельное приложение, не backend этого сайта.</p><div className="comfy-actions"><a href="https://github.com/DeepBeepMeep/WanGP" target="_blank" rel="noreferrer">GitHub WanGP ↗</a><a href="https://github.com/DeepBeepMeep/WanGP/blob/main/LICENSE.txt" target="_blank" rel="noreferrer">Лицензия WanGP ↗</a></div></div>
   <div className="video-provider"><b>1. MiniMax H3 · видео со встроенным звуком</b><p>Текст/фото → ролик с синхронным звуком. Бесплатная публичная GPU-демонстрация, очередь может быть занята.</p><a className="video-open" href="https://wan2.video/minimax-h3" target="_blank" rel="noreferrer">Открыть H3 · видео + звук ↗</a></div>
   <div className="video-provider"><b>2. Wan 2.2 S2V · оживить фото под голос</b><p>Загрузи портрет и готовую аудиодорожку MP3/WAV/M4A. Доступно 480p и 720p; длина ролика зависит от аудио.</p><a className="video-open" href="https://wan2.video/wan2.2-s2v" target="_blank" rel="noreferrer">Открыть S2V · фото + аудио · 720p ↗</a></div>
   <div className="video-provider"><b>3. OmniVoice · сделать голосовую дорожку</b><p>Создай аудио из текста или настрой голос. После скачивания аудио используй его в Wan S2V.</p><a className="video-open secondary" href="https://wan2.video/omnivoice" target="_blank" rel="noreferrer">Открыть бесплатный TTS ↗</a></div>
   <div className="video-provider"><b>4. Wan / LTX · обычная генерация</b><p>Короткий ролик по тексту или фотографии без обязательной озвучки.</p><a className="video-open secondary" href="https://wan2.video/" target="_blank" rel="noreferrer">Открыть генератор ↗</a></div>
  </div>
  <small>{videoNotice||'Важно: сейчас генерация выполняется на внешних публичных демо, а не внутри сервера AI Assistant. Бесплатные GPU имеют очереди и лимиты. Для фото + точной русской речи: сначала создай аудио в OmniVoice, затем загрузи фото и аудио в Wan S2V. Для звука, который модель генерирует вместе с видео, попробуй H3. 720p подтверждено для S2V; 1080p зависит от выбранной модели и не гарантируется. Не загружай конфиденциальные фото или чужой голос без согласия.'}</small>
 </section>
 <section className="memory"><div className="memory-info"><b>Память помощника</b><p>{memory.name?'Имя: '+memory.name+'. ':''}{memory.facts.length?('Фактов: '+memory.facts.length):(!memory.name?'Пока нет сохранённых фактов.':'')}</p>{memory.facts.length>0&&<div className="memory-facts">{memory.facts.map((fact,i)=><div className="memory-fact" key={i}><span>{fact}</span><button type="button" aria-label="Удалить факт" onClick={()=>removeMemoryFact(i)}>×</button></div>)}</div>}<form className="memory-add" onSubmit={e=>{e.preventDefault();addMemoryFact()}}><input value={memoryDraft} onChange={e=>setMemoryDraft(e.target.value)} maxLength={240} placeholder="Добавить факт в память…"/><button type="submit" disabled={!memoryDraft.trim()}>Сохранить</button></form></div><div className="memory-actions"><button type="button" onClick={exportMemory} disabled={!remembered}>Скачать копию</button><button type="button" onClick={()=>memoryFile.current?.click()}>Восстановить</button><button type="button" onClick={clearMemory} disabled={!remembered}>Очистить</button><input ref={memoryFile} type="file" accept="application/json,.json" hidden onChange={e=>importMemory(e.target.files?.[0])}/></div></section>
 <section className="chat">{messages.map((m,i)=><article key={i} className={'msg '+m.role}><b>{m.role==='user'?'Ты':'AI Assistant'}</b><p>{m.content}</p>{m.role==='assistant'&&<div className="message-tools"><button type="button" onClick={()=>copyMessage(m.content)}>Копировать</button><button type="button" onClick={()=>speak(m.content)}>Озвучить</button></div>}</article>)}{busy&&<article className="msg assistant"><b>AI Assistant</b><p className="dots">{status}</p></article>}<div ref={end}/></section>
 <form onSubmit={e=>{e.preventDefault();send()}}><button type="button" className={'mic '+(listening?'active':'')} onClick={mic} aria-label="Голосовой ввод">🎙</button><input value={input} onChange={e=>setInput(e.target.value)} placeholder="Напиши сообщение…" disabled={busy}/><button type="button" className="clear" onClick={()=>attachmentFile.current?.click()} disabled={busy} aria-label="Прикрепить файл или фотографию">📎</button><input ref={attachmentFile} type="file" accept=".txt,.md,.csv,.json,.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp,text/plain,text/markdown,text/csv,application/json" hidden onChange={e=>readAttachment(e.target.files?.[0])}/><button className="send" disabled={busy||(!input.trim()&&!attachment)}>Отправить ↗</button></form>{attachment&&<div className="attachment-chip"><span>📄 {attachment.name}</span><button type="button" onClick={()=>{setAttachment(null);setStatus('Файл удалён из запроса.')}}>Убрать</button></div>}
 <footer><span>{status}</span><div className="voice-controls"><button type="button" className="voice-chat-toggle" onClick={toggleVoiceChat} aria-pressed={voiceChat}>{voiceChat?'■ Завершить разговор':'🎧 Начать разговор'}</button>{voiceChat&&speaking&&<button type="button" className="clear" onClick={interruptVoice}>Перебить ответ</button>}<input className="live-key" type="password" autoComplete="off" value={liveApiKey} onChange={e=>setLiveApiKey(e.target.value)} placeholder="Ключ Google AI Studio · не сохраняется" aria-label="Ключ Google AI Studio"/><button type="button" className="voice-chat-toggle" onClick={toggleLiveVoice} disabled={liveConnecting}>{liveConnected?'■ Завершить Live':liveConnecting?'Подключаю…':'⚡ Живой разговор'}</button><button type="button" className="clear" onClick={retryLast} disabled={busy||!messages.some(m=>m.role==='user')}>Повторить</button><button type="button" className="clear" onClick={stopRequest} disabled={!busy}>Стоп ответ</button><button type="button" className="clear" onClick={stopSpeech}>Стоп звук</button><label><input type="checkbox" checked={voice} onChange={e=>{setVoice(e.target.checked);window.speechSynthesis?.cancel();if(audioSourceRef.current){try{audioSourceRef.current.stop()}catch{}audioSourceRef.current=null}}}/> Нейроголос</label><select aria-label="Мужской нейроголос" value={neuralVoice} onChange={e=>setNeuralVoice(e.target.value)}><option value="ru_RU-dmitri-medium">Дмитрий · мужской</option><option value="ru_RU-denis-medium">Денис · мужской</option><option value="ru_RU-ruslan-medium">Руслан · мужской</option></select><button type="button" className="clear" onClick={testVoice}>Проверить</button></div></footer>
 <small className="note">Потоковый голос Gemini Live работает через постоянное двустороннее аудиосоединение, автоматическое определение речи и прерывание ответа на стороне модели. Для него нужен личный ключ Google AI Studio: он не сохраняется в истории или localStorage, а отправляется серверу только для выпуска одноразового временного токена. Бесплатная квота зависит от доступности модели и ограничений Google; условия бесплатного тарифа допускают использование отправленного контента для улучшения сервисов Google. Для продолжения контекста в Live отправляются до 6 последних реплик чата (до 800 символов каждая) и сохранённая память. Не включай Live для конфиденциальных бесед. Важно: Россия отсутствует в официальном списке поддерживаемых регионов Google AI Studio и Gemini API, поэтому при подключении из России сервис может отказать в доступе. <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer">Создать ключ Google AI Studio</a>. Если ключ не введён, прежний бесплатный голосовой режим продолжает работать. Прикрепление поддерживает TXT, MD, CSV и JSON до 100 КБ, PDF и фото JPG/PNG/WEBP до 5 МБ. OCR русского и английского текста выполняется на устройстве; для сканированных PDF распознаются до 3 страниц, для фото — до 10 000 символов. Для PDF извлекается до 12 страниц и 12 000 символов. Первый OCR-запуск загружает языковые данные из интернета; распознанный текст отправляется облачному ИИ вместе с вопросом, исходный файл не отправляется. История и память хранятся в этом браузере на устройстве. Память добавляется по фразам «Меня зовут…» и «Запомни, что…». Её можно скачать в резервный JSON-файл и восстановить на другом устройстве. Для ответа сохранённая память передаётся облачному ИИ вместе с сообщениями. Не отправляй пароли и личные документы. Нейроголос Piper синтезирует русскую речь прямо на устройстве. Первая загрузка выбранного голоса — около 63 МБ; затем модель кэшируется. Текст ответа не отправляется сервису озвучки. При ошибке используется системный голос телефона.</small></main>
}
createRoot(document.getElementById('root')).render(<App/>);
