class UIManager {
  constructor(){
    this.currentScreen='title';
    this.gameMode='sandbox';
    this.credits=1200;
    this.upgrades={fuel:0,engine:0,computer:0,autopilot:0,...this.load('solarVoyageUpgrades',{fuel:0,engine:0,computer:0,autopilot:0})};
    this.contract=null;
    this.bind();
    this.bindTelemetry();
    try {
      document.getElementById('sensitivitySetting').value=localStorage.getItem('solarVoyageSensitivity')||100;
      document.getElementById('soundSetting').value=localStorage.getItem('solarVoyageVolume')||65;
    } catch(_) {}
    this.renderUpgrades();
    const fuelInput=document.getElementById('fuel');
    fuelInput.max=String(this.getFuelCapacity());
    fuelInput.value=Math.min(+fuelInput.value,this.getFuelCapacity());
    document.getElementById('fuelVal').textContent=(+fuelInput.value).toFixed(2);
    this.refreshContractBrief();
    this.updateCharges(this.getMaxCharges(),this.getMaxCharges());
    this.updateHull(100);
    this.updateFuel(+fuelInput.value,+fuelInput.value,0);
    this.updateTime(0,'500 дн.');
  }
  load(key,fallback){try{const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);}catch(_){return fallback;}}
  save(){try{localStorage.setItem('solarVoyageUpgrades',JSON.stringify(this.upgrades));localStorage.setItem('solarVoyageCredits',String(this.credits));}catch(_) {}}
  setScreen(name){
    this.currentScreen=name;
    document.body.classList.remove('title-screen','mission-screen','game-screen','hangar-screen');
    if(name==='title')document.body.classList.add('title-screen');
    if(name==='mission')document.body.classList.add('mission-screen');
    if(name==='game'||name==='aiming')document.body.classList.add('game-screen');
    if(name==='hangar')document.body.classList.add('hangar-screen');
    document.getElementById('mode-screen').classList.toggle('active',name==='mode');
    document.getElementById('hangar-screen').classList.toggle('active',name==='hangar');
    document.getElementById('combat-hud').classList.toggle('active',name==='game'||name==='aiming');
    this.refreshAutopilotButton();
  }
  bind(){
    const $=id=>document.getElementById(id);
    $('playBtn').addEventListener('click',()=>this.setScreen('mode'));
    $('modeBack').addEventListener('click',()=>this.setScreen('title'));
    $('modeSandbox').addEventListener('click',()=>this.chooseMode('sandbox'));
    $('modeChallenges').addEventListener('click',()=>this.chooseMode('challenge'));
    $('backToModes').addEventListener('click',()=>this.setScreen('mode'));
    $('rerollContract').addEventListener('click',()=>window.__solarGenerateContract?.());
    $('hangarBtn').addEventListener('click',()=>this.setScreen('hangar'));
    $('hangarBack').addEventListener('click',()=>this.setScreen('title'));
    $('missionBack').addEventListener('click',()=>this.setScreen('mode'));
    $('missionProceed').addEventListener('click',()=>$('launchBtn').click());
    $('settingsBtn').addEventListener('click',()=>$('settings-modal').hidden=false);
    document.addEventListener('click',e=>{if(e.target.closest('button'))this.playUiTone();},true);
    $('settingsClose').addEventListener('click',()=>$('settings-modal').hidden=true);
    $('sensitivitySetting').addEventListener('input',e=>{try{localStorage.setItem('solarVoyageSensitivity',e.target.value);}catch(_){}window.__solarSetSensitivity?.(+e.target.value/100);});
    $('soundSetting').addEventListener('input',e=>{try{localStorage.setItem('solarVoyageVolume',e.target.value);}catch(_){} });
    $('settings-modal').addEventListener('click',e=>{if(e.target===$('settings-modal'))$('settings-modal').hidden=true;});
    $('resetProgress').addEventListener('click',()=>this.handleProgressReset());
    $('upgradeFuel').addEventListener('click',()=>this.buy('fuel',800,5));
    $('upgradeEngine').addEventListener('click',()=>this.buy('engine',600,9));
    $('upgradeComputer').addEventListener('click',()=>this.buy('computer',500,5));
    $('upgradeAutopilot').addEventListener('click',()=>this.buy('autopilot',1000,3));
    $('autopilotBtn').addEventListener('click',()=>window.__solarAutoPilot?.());
    $('launchBtn').addEventListener('click',()=>{
      setTimeout(()=>{
        if($('launchBtn').disabled){
          this.setScreen('aiming');
          $('hudAction').textContent='ЗАПУСК';
          $('missionTarget').textContent='ЦЕЛЬ · '+$('targetPlanet').selectedOptions[0].text.toUpperCase();
          this.refreshContractBrief();
        }
      },40);
    });
    $('backToTitle').addEventListener('click',()=>this.setScreen('title'));
    ['startPlanet','targetPlanet','timeLimit','fuel'].forEach(id=>$(id).addEventListener('change',()=>this.refreshContractBrief()));
    $('fuel').addEventListener('input',()=>this.refreshContractBrief());
    $('timeLimit').addEventListener('input',()=>this.refreshContractBrief());
    $('hudAction').addEventListener('click',()=>{
      if(this.currentScreen==='aiming'){
        if(window.__solarGetNavigationMode?.()==='manual'){window.__solarManualLaunch?.();return;}
        $('applyImpulseBtn').click();
        if($('applyImpulseBtn').textContent.includes('Применить')){$('hudAction').textContent='КОРРЕКЦИЯ';this.setScreen('game');}
      } else {
        if($('hudAction').disabled)return;
        if(this.getCurrentCharges()<=0){$('impulseHint').textContent='Нет зарядов коррекции. Улучшите маневровые двигатели в ангаре.';return;}
        if(window.__solarBeginCorrection?.()===false)return;
        if(!window.__solarBeginCorrection)$('impulseTab').click();
        this.setScreen('game');
      }
    });
    $('hudPause').addEventListener('click',()=>this.togglePause());
    $('resumeFlight').addEventListener('click',()=>this.togglePause(false));
    $('pauseToMenu').addEventListener('click',()=>{$('restartBtn').click();$('pauseOverlay').hidden=true;this.setScreen('title');});
    document.querySelectorAll('[data-speed]').forEach(b=>b.addEventListener('click',()=>{
      document.querySelectorAll('[data-speed]').forEach(x=>x.classList.toggle('selected',x===b));
      if(b.dataset.speed==='pause'){this.togglePause();return;}
      const legacy=document.querySelector('.tsBtn[data-ts="'+b.dataset.speed+'"]');
      if(legacy)legacy.click();else{document.querySelector('.tsBtn[data-ts="1"]')?.click();window.__solarSetTimeScale?.(+b.dataset.speed);}
    }));
    document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{
      document.querySelectorAll('[data-view]').forEach(x=>x.classList.toggle('selected',x===b));
      window.__solarSetCameraMode?.(b.dataset.view);
      if(b.dataset.view==='ship')$('focusShipBtn').click();
    }));
  }
  chooseMode(mode){
    this.gameMode=mode==='challenge'?'challenge':'sandbox';
    window.__solarSetMode?.(this.gameMode);
    document.getElementById('modeLabel').textContent=this.gameMode==='challenge'?'РЕЖИМ · ИСПЫТАНИЯ':'РЕЖИМ · ПЕСОЧНИЦА';
    document.getElementById('challengeCard').hidden=this.gameMode!=='challenge';
    document.getElementById('briefReward').textContent=this.gameMode==='challenge'?'+ — CR':'+300 CR';
    this.setScreen('mission');
    if(this.gameMode==='challenge')window.__solarGenerateContract?.();
    else {this.contract=null;window.__solarSetMode?.('sandbox');this.refreshContractBrief();}
  }
  bindTelemetry(){
    const source=document.getElementById('targetStatus'),target=document.getElementById('hudTelemetry');
    if(!source||!target)return;
    const sync=()=>{const t=(source.textContent||'').replace(/\s+/g,' ').trim();target.textContent=t||'Ожидание расчёта сближения';};
    sync();
    if(typeof MutationObserver!=='undefined'){this.telemetryObserver=new MutationObserver(sync);this.telemetryObserver.observe(source,{childList:true,characterData:true,subtree:true});}
  }
  handleProgressReset(){
    const button=document.getElementById('resetProgress');if(!button)return;
    const now=Date.now();
    if(this.resetConfirmUntil&&now<this.resetConfirmUntil){
      clearTimeout(this.resetConfirmTimer);this.resetConfirmUntil=0;
      this.credits=1200;this.upgrades={fuel:0,engine:0,computer:0,autopilot:0};
      try{localStorage.removeItem('solarVoyageUpgrades');localStorage.removeItem('solarVoyageCredits');}catch(_){}
      this.save();this.renderUpgrades();
      const f=document.getElementById('fuel');f.max=String(this.getFuelCapacity());f.value=Math.min(+f.value,this.getFuelCapacity());document.getElementById('fuelVal').textContent=(+f.value).toFixed(2);
      this.refreshContractBrief();button.textContent='Сбросить прогресс';button.classList.remove('confirming');document.getElementById('settings-modal').hidden=true;return;
    }
    this.resetConfirmUntil=now+3000;button.textContent='Нажмите ещё раз для подтверждения';button.classList.add('confirming');
    clearTimeout(this.resetConfirmTimer);this.resetConfirmTimer=setTimeout(()=>{this.resetConfirmUntil=0;button.textContent='Сбросить прогресс';button.classList.remove('confirming');},3000);
  }
  playUiTone(){
    const level=(Number(document.getElementById('soundSetting')?.value)||0)/100;if(level<=0)return;
    const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)return;
    try{this.audioContext=this.audioContext||new AudioCtx();if(this.audioContext.state==='suspended')this.audioContext.resume();const osc=this.audioContext.createOscillator(),gain=this.audioContext.createGain(),now=this.audioContext.currentTime;osc.type='sine';osc.frequency.setValueAtTime(620,now);gain.gain.setValueAtTime(.018*level,now);gain.gain.exponentialRampToValueAtTime(.0001,now+.055);osc.connect(gain);gain.connect(this.audioContext.destination);osc.start(now);osc.stop(now+.06);}catch(_){}
  }
  togglePause(force){const overlay=document.getElementById('pauseOverlay'),want=force===undefined?overlay.hidden:force;overlay.hidden=!want;window.__solarSetPaused?.(want);}
  buy(key,cost,max){
    if(this.upgrades[key]>=max||this.credits<cost)return;
    this.credits-=cost;this.upgrades[key]++;this.save();this.renderUpgrades();
    if(key==='fuel'){const f=document.getElementById('fuel');if(this.gameMode!=='challenge'){f.max=String(this.getFuelCapacity());document.getElementById('fuelVal').textContent=(+f.value).toFixed(2);}}
    this.refreshContractBrief();this.refreshAutopilotButton();
  }
  renderUpgrades(){
    const $=id=>document.getElementById(id);this.credits=Number(this.load('solarVoyageCredits',this.credits));$('creditsValue').textContent=this.credits.toLocaleString('ru-RU');
    const defs=[['fuel',5,800,'fuelLevelText','fuelLevelBar','fuelUpgradeValue','upgradeFuel','+2 ΔV'],['engine',9,600,'engineLevelText','engineLevelBar','engineUpgradeValue','upgradeEngine','+3 заряда'],['computer',5,500,'computerLevelText','computerLevelBar','computerUpgradeValue','upgradeComputer','+20%'],['autopilot',3,1000,'autopilotLevelText','autopilotLevelBar','autopilotUpgradeValue','upgradeAutopilot',['Базовый','Ассистент','Баллистик','Полный']]];
    for(const [key,max,cost,txt,bar,val,btn,desc] of defs){const level=this.upgrades[key];$(txt).textContent='УРОВЕНЬ '+level+' / '+max;$(bar).style.width=(level/max*100)+'%';$(val).textContent=level>=max?'МАКСИМУМ':(Array.isArray(desc)?desc[level]:desc);$(btn).textContent=level>=max?'МАКС.':cost+' CR';$(btn).disabled=level>=max||this.credits<cost;}
    this.refreshAutopilotButton();
  }
  refreshContractBrief(){
    const $=id=>document.getElementById(id);if(!$('briefDays'))return;
    $('briefDays').textContent=$('timeLimit').value;
    $('briefDv').textContent=(+$('fuel').value).toFixed(1);
    const charges=window.__solarGetMissionCharges?.()||this.getMaxCharges();$('briefCharges').textContent=charges;
    if(this.gameMode==='sandbox')$('briefReward').textContent='+300 CR';
  }
  getCurrentCharges(){return window.__solarCurrentCharges===undefined?this.getMaxCharges():window.__solarCurrentCharges;}
  addCredits(amount){this.credits+=Math.max(0,Math.floor(amount));this.save();this.renderUpgrades();}
  getFuelCapacity(){return 20+this.upgrades.fuel*2;}
  getFuelUpgradeBonus(){return this.upgrades.fuel*2;}
  getChargeUpgradeBonus(){return this.upgrades.engine*3;}
  getMaxCharges(){return Math.min(30,3+this.upgrades.engine*3);}
  getPredictionMultiplier(){return 1+this.upgrades.computer*.2;}
  getAutopilotLevel(){return Math.max(0,Math.min(3,Number(this.upgrades.autopilot)||0));}
  refreshAutopilotButton(){const b=document.getElementById('autopilotBtn');if(b)b.hidden=!(this.getAutopilotLevel()>=3&&(this.currentScreen==='aiming'||this.currentScreen==='game'));}
  updateHull(percent){const value=Math.max(0,Math.min(100,Number(percent)||0));const bar=document.getElementById('hullBar'),label=document.getElementById('hullValue');if(bar)bar.style.width=value+'%';if(label)label.textContent=Math.round(value)+'%';}
  updateTime(ratio,text){const bar=document.getElementById('missionProgressBar');if(bar)bar.style.width=(Math.max(0,Math.min(1,ratio))*100)+'%';const label=document.getElementById('missionRemaining');if(label)label.textContent=text||'';}
  updateFuel(current,max,cost=0){const pct=max>0?Math.max(0,Math.min(1,current/max))*100:0;const bar=document.getElementById('fuelBar'),costBar=document.getElementById('fuelCostBar');if(bar)bar.style.width=pct+'%';if(costBar)costBar.style.width=(max>0?Math.max(0,Math.min(1,cost/max))*100:0)+'%';const n=document.getElementById('fuelNumbers');if(n)n.textContent=current.toFixed(1)+' / '+max.toFixed(1);const t=document.getElementById('fuelCostText');if(t)t.textContent='Расход манёвра: '+cost.toFixed(1)+' ΔV';}
  updateCharges(current,max){const count=document.getElementById('chargeCount'),segments=document.getElementById('chargeSegments');if(!count||!segments)return;count.textContent=current+' / '+max;segments.innerHTML='';segments.classList.toggle('dense',max>10);for(let i=0;i<max;i++){const el=document.createElement('i');el.className=i<current?'filled':'';segments.appendChild(el);}}
}
window.uiManager=new UIManager();
