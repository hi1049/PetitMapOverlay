// The installed version and the two public links live in index.html.
// Never send an editor document, a capture or a local bridge credential.
(() => {
  'use strict';
  const el=id=>document.getElementById(id);
  const info=el('releaseInfo'), button=el('checkRelease'), link=el('releaseLink');
  const version=el('appVersion').textContent.trim();
  const endpoint='https://api.github.com/repos'+new URL(el('repoLink').href).pathname+'/releases/latest';
  const key='petit-overlay.updates',host=typeof globalThis.PetitHostUpdates==='boolean';
  const row=document.createElement('p'),label=document.createElement('label');
  const toggle=document.createElement('input'),caption=document.createElement('span');
  const warning=document.createElement('p'),privacy=document.createElement('p');
  row.className='between switches';
  toggle.type='checkbox';toggle.id='autoRelease';
  label.append(toggle,document.createElement('i'),caption);
  row.append(label);
  warning.hidden=true;warning.setAttribute('role','alert');
  privacy.hidden=!host;
  el('demo').after(row,warning,privacy);
  let enabled=true,saveInHost,pending;
  if(host)enabled=globalThis.PetitHostUpdates;
  else try{enabled=localStorage.getItem(key)!=='off'}catch{ /* Session only. */ }
  toggle.checked=enabled;
  const labels={
    manual:'자동 확인 꺼짐',
    checking:'업데이트 확인 중…',
    current:'최신 버전',
    available:'{0} 업데이트 보기',
    different:'다른 릴리스 {0} 보기',
    unpublished:'공개 릴리스 없음',
    offline:'버전 확인 불가'
  };
  let state='checking',tag='';
  function render(){
    caption.textContent=PetitI18n.t('시작할 때 GitHub에서 업데이트 확인');
    warning.textContent=PetitI18n.t('업데이트 설정을 저장하지 못했습니다. 저장 권한이나 도우미 연결을 확인하세요.');
    if(host)privacy.textContent=PetitI18n.t('도우미 주소에는 임시 연결 정보가 있습니다. 화면을 공유하거나 오류를 제보할 때 주소창을 가려 주세요.');
    const show=state==='available'||state==='different';
    info.dataset.state=state;
    button.disabled=state==='checking';
    const text=PetitI18n.t(labels[state],tag);
    el('releaseStatus').textContent=show?'':text;
    link.hidden=!show;
    link.textContent=show?text+' ↗':'';
  }
  // Treat 1.2, v1.2.0 and V1.2.0.0 as the same version. A custom tag or an
  // older release warrants a link, but should not be advertised as an upgrade.
  function compare(a,b){
    const parts=s=>/^v?\d+(\.\d+)*$/i.test(s)?s.replace(/^v/i,'').split('.').map(Number):null;
    const remote=parts(a),local=parts(b);
    if(!remote||!local)return a===b?'current':'different';
    for(let i=0;i<Math.max(remote.length,local.length);i++){
      const x=remote[i]??0,y=local[i]??0;
      if(!Number.isSafeInteger(x)||!Number.isSafeInteger(y))return 'different';
      if(x!==y)return x>y?'available':'different';
    }
    return 'current';
  }
  async function check(){
    if(pending)return;
    const controller=pending=new AbortController();
    state='checking';render();
    const timer=setTimeout(()=>controller.abort(),6000);
    try{
      const response=await fetch(endpoint,{
        headers:{Accept:'application/vnd.github+json'},
        signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',
        cache:'no-store',redirect:'error'
      });
      if(pending!==controller)return;
      if(response.status===404){state='unpublished';return}
      if(!response.ok){state='offline';return}
      const release=await response.json();
      if(pending!==controller)return;
      tag=typeof release?.tag_name==='string'?release.tag_name.trim():'';
      if(!tag||tag.length>128||release.draft||release.prerelease){state='offline';return}
      state=compare(tag,version);
    }catch{if(pending===controller)state='offline'}
    finally{
      clearTimeout(timer);
      if(pending===controller){pending=null;render()}
    }
  }
  toggle.addEventListener('change',async()=>{
    const next=toggle.checked;
    toggle.disabled=true;warning.hidden=true;
    if(!next){
      pending?.abort();pending=null;
      state='manual';render();
    }
    try{
      if(host)await saveInHost(next);
      else localStorage.setItem(key,next?'on':'off');
      enabled=next;
    }catch{
      toggle.checked=enabled;warning.hidden=false;
      if(enabled&&state==='manual')state='offline';
    }finally{
      toggle.disabled=false;render();
    }
    if(enabled&&next&&warning.hidden)check();
  });
  globalThis.PetitRelease={render,setHostPreference(write){saveInHost=write}};
  button.addEventListener('click',check);
  if(enabled)check();
  else{state='manual';render()}
})();
