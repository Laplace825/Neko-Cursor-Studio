'use strict';

// A field, its slider and the reset button all read from the same setting.
// During a keystroke the browser owns the text (including incomplete decimals).
function resetControl(host,key,restore){
  const button=document.createElement('button');
  button.type='button';
  button.id=key+'Reset';
  button.className='resetValue';
  button.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 9a6.5 6.5 0 1 1 1.6 5.3M3.5 3.8V9h5.2"/></svg>';
  host.append(button);
  button.onclick=restore;
  return (name,baseline,changed)=>{
    const text=lang==='en'?'Reset '+name+' to '+baseline:'将'+name+'还原为 '+baseline;
    if(button.title!==text){
      button.title=text;
      button.setAttribute('aria-label',text);
    }
    button.classList.toggle('changed',changed);
  };
}

function numberControl({key,host,label,unit='',min,max,step,read,write,baseline,range,onFocus}){
  const field=document.createElement('span'), input=document.createElement('input');
  const suffix=document.createElement('span');
  field.className='numberField';
  input.id=key+'Value';
  Object.assign(input,{type:'number',min,step,inputMode:step>=1?'numeric':'decimal',autocomplete:'off'});
  suffix.className='unit';
  suffix.setAttribute('aria-hidden','true');
  field.append(input,suffix);
  host.append(field);
  const limit=()=>typeof max==='function'?max():max;
  const units=()=>typeof unit==='function'?unit():unit;
  const digits=(String(step).split('.')[1]||'').length;
  let original,editing=false;
  const reset=resetControl(host,key,()=>commit(baseline()));
  function refresh(){
    const value=read(), base=baseline(), name=label(), tail=units(), high=limit();
    if(input.max!==String(high))input.max=high;
    const title=name+' · '+min+'–'+high+(typeof unit==='string'?tail:'');
    if(input.title!==title){
      input.title=title;
      input.setAttribute('aria-label',lang==='en'?name+' value':name+'数值');
    }
    if(suffix.textContent!==tail)suffix.textContent=tail;
    if(range){
      range.setAttribute('aria-valuetext',value+tail);
      range.title=title;
      if(range.classList.contains('track')){
        const ratio=(value-min)/(high-min||1);
        range.parentElement.style.setProperty('--position',(ratio*100)+'%');
      }
    }
    if(!editing){
      // Imported projects may have a more precise anchor than the slider step.
      const aligned=Math.abs((value-min)/step-Math.round((value-min)/step))<1e-7;
      const pattern=aligned?String(step):'any';
      if(input.step!==pattern)input.step=pattern;
      if(input.valueAsNumber!==value)input.value=value;
    }
    reset(name,base+tail,value!==base);
  }
  function commit(value){
    write(value);
    refresh();
  }
  function normalized(){
    const value=input.valueAsNumber;
    if(!Number.isFinite(value))return original;
    // Keep exact project values such as the bundled 210/256 foot line.
    if(value===original||value===baseline())return value;
    const rounded=min+Math.round((value-min)/step+1e-8)*step;
    return clamp(+rounded.toFixed(digits),min,limit());
  }
  input.onfocus=()=>{
    onFocus?.();
    original=read();
    editing=true;
    input.select();
  };
  input.oninput=()=>{
    const value=input.valueAsNumber;
    if(value>=min&&value<=limit())commit(normalized());
  };
  input.onblur=()=>{
    if(!editing)return;
    editing=false;
    const next=normalized();
    if(read()!==next)commit(next);
    else refresh();
  };
  input.onkeydown=e=>{
    if(e.isComposing)return;
    if(input.step==='any'&&['ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();
      input.value=read()+(e.key==='ArrowUp'?step:-step);
      input.value=normalized();
      commit(input.valueAsNumber);
      return;
    }
    if(!['Enter','Escape'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    if(e.key==='Escape')input.value=original;
    input.blur();
  };
  if(range)range.oninput=()=>commit(range.valueAsNumber);
  return {refresh,commit,field};
}

// Native range inputs keep their keyboard and touch behavior. Only the
// painted track interpolates. Absolute pointer tracking must not lag a drag.
function track(range){
  const shell=document.createElement('span');
  shell.className='rail';
  range.classList.add('track');
  range.before(shell);
  shell.append(range);
}

// The layout settles on the actual measured height in both languages.
function revealGroup(node,show){
  if(node.hidden===!show)return;
  node.hidden=!show;
  if(!show||reduced.matches||!node.offsetHeight)return;
  accent(node,[{height:'0px',overflow:'clip',opacity:0,transform:'translateY(-4px)'},
               {height:node.offsetHeight+'px',overflow:'clip',opacity:1,transform:'none'}],215);
}

function accent(node,frames,duration=260){
  if(reduced.matches||!node?.animate)return;
  node.animate(frames,{duration,easing:'cubic-bezier(.2,.72,.25,1)'});
}
document.addEventListener('click',event=>{
  const button=event.target.closest('.resetValue,#resetMotion,#resetSettings,#reset');
  if(button)accent(button.querySelector('svg'),[
    {transform:'rotate(0)'},{transform:'rotate(-305deg) scale(.86)',offset:.63},
    {transform:'rotate(-360deg)'}
  ],360);
});
