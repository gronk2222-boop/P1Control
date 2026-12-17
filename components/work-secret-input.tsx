'use client';

import {Eye,EyeOff} from 'lucide-react';
import {useId,useState,type ComponentProps} from 'react';

type Props=Omit<ComponentProps<'input'>,'type'|'value'>&{
 label:string;
 visibilityLabel?:string;
 value:string;
};

export default function WorkSecretInput({label,visibilityLabel='пароль',id,value,disabled,...props}:Props){
 const generatedId=useId();
 const inputId=id??generatedId;
 const [visible,setVisible]=useState(false);

 if(visible&&(!value||disabled))setVisible(false);

 const action=(visible?'Скрыть ':'Показать ')+visibilityLabel;
 const Icon=visible?EyeOff:Eye;

 return <div className="p1-secret-field">
  <label htmlFor={inputId}>{label}</label>
  <div className="p1-secret-control">
   <input autoCapitalize="none" spellCheck={false} {...props} id={inputId} type={visible?'text':'password'} value={value} disabled={disabled}/>
   <button type="button" className="p1-secret-toggle" onClick={()=>setVisible(current=>!current)} disabled={disabled} aria-label={action} aria-controls={inputId} title={action}>
    <Icon size={20} aria-hidden="true"/>
   </button>
  </div>
 </div>;
}
