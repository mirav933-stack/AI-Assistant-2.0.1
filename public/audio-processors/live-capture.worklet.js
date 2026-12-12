class LiveCaptureProcessor extends AudioWorkletProcessor {
 constructor(){
  super();
  this.targetRate=16000;
  this.phase=0;
  this.output=new Float32Array(1600);
  this.offset=0;
 }
 process(inputs,outputs){
  const input=inputs[0]?.[0];
  const output=outputs[0];
  if(output)for(const channel of output)channel.fill(0);
  if(!input)return true;
  const step=this.targetRate/sampleRate;
  for(let i=0;i<input.length;i++){
   this.phase+=step;
   if(this.phase>=1){
    this.phase-=1;
    this.output[this.offset++]=input[i];
    if(this.offset===this.output.length){
     const chunk=this.output;
     this.output=new Float32Array(1600);
     this.offset=0;
     this.port.postMessage({type:'audio',data:chunk},[chunk.buffer]);
    }
   }
  }
  return true;
 }
}
registerProcessor('gemini-live-capture',LiveCaptureProcessor);
