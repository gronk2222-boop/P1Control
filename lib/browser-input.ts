export type SpeechInput={
 lang:string;interimResults:boolean;
 onresult:((event:{results:SpeechRecognitionResultList})=>void)|null;
 onerror:(()=>void)|null;onend:(()=>void)|null;
 start():void;abort():void;stop():void;
};
type SpeechConstructor=new()=>SpeechInput;
export function speechConstructor(){
 const browser=window as Window & {SpeechRecognition?:SpeechConstructor;webkitSpeechRecognition?:SpeechConstructor};
 return browser.SpeechRecognition??browser.webkitSpeechRecognition;
}
