const LS_KEY='larek_game_v1';
const PRODUCTS={
  bread:{name:'Хлеб',emoji:'🍞',buy:25,sell:40,unlock:'larek'},
  milk:{name:'Молоко',emoji:'🥛',buy:40,sell:65,unlock:'larek'},
  sugar:{name:'Сахар',emoji:'🧂',buy:35,sell:55,unlock:'shop'},
  coffee:{name:'Кофе',emoji:'☕',buy:120,sell:180,unlock:'chain'}
};
const STAGES={
  larek:{name:'Ларёк',emoji:'🏪',next:'shop',need:15000},
  shop:{name:'Магазин',emoji:'🏬',next:'chain',need:50000},
  chain:{name:'Торговая сеть',emoji:'🏢',next:null,need:null}
};
function defaultState(){
  return{
    day:1,stage:'larek',
    shops:[{id:1,name:'Ларёк №1',money:3000,stock:{bread:10,milk:8,sugar:0,coffee:0},prices:{bread:40,milk:65,sugar:55,coffee:180}}],
    currentShop:1,withdrewTotal:0,ops:[],autoRules:[],autoLog:[],
    salesHistory:{bread:0,milk:0,sugar:0,coffee:0},
    adaptation:{bread:1,milk:1,sugar:1,coffee:1},nextOpId:1,nextShopId:2,
    lastBuyers:0
  };
}
let state=loadState();
function loadState(){try{const raw=localStorage.getItem(LS_KEY);if(raw){const s=JSON.parse(raw);if(!s.lastBuyers)s.lastBuyers=0;return s;}}catch(e){}return defaultState();}
function saveState(){localStorage.setItem(LS_KEY,JSON.stringify(state));}
function toast(msg){const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),1800);}
function getShop(id=state.currentShop){return state.shops.find(s=>s.id===id);}
function currentShop(){return getShop(state.currentShop);}
function availableProducts(){const order={larek:0,shop:1,chain:2};return Object.keys(PRODUCTS).filter(p=>order[PRODUCTS[p].unlock]<=order[state.stage]);}
function addOp(type,shopId,product,qty,amount,stockAfter,moneyAfter,note=''){
  state.ops.unshift({id:state.nextOpId++,type,shopId,product,qty,amount,stockAfter,moneyAfter,day:state.day,note});
  if(state.ops.length>500)state.ops.length=500;
}
function supply(shop,product,qty,isAuto=false){
  const cost=PRODUCTS[product].buy*qty;
  if(shop.money<cost){toast(`Не хватает денег на закупку ${PRODUCTS[product].name}`);return false;}
  shop.money-=cost;shop.stock[product]=(shop.stock[product]||0)+qty;
  addOp(isAuto?'auto':'supply',shop.id,product,qty,-cost,shop.stock[product],shop.money,isAuto?'Автозаказ по правилу':'Ручная поставка');
  return true;
}
function sell(shop,product,qty){
  const have=shop.stock[product]||0;
  if(have<qty){toast(`Нельзя продать ${qty} ед. ${PRODUCTS[product].name}: на складе только ${have}`);return false;}
  const price=shop.prices[product]||PRODUCTS[product].sell;
  const revenue=price*qty;
  shop.stock[product]-=qty;shop.money+=revenue;
  addOp('sale',shop.id,product,qty,revenue,shop.stock[product],shop.money,'Продажа');
  state.salesHistory[product]=(state.salesHistory[product]||0)+qty;
  return true;
}
function withdraw(shop,amount){
  if(amount<=0||shop.money<amount){toast('Некорректная сумма для вывода');return;}
  shop.money-=amount;state.withdrewTotal+=amount;
  addOp('withdraw',shop.id,null,0,-amount,null,shop.money,'Забрано владельцем');
}
function runAutomation(){
  const results=[];
  state.autoRules.forEach(rule=>{
    const shop=getShop(rule.shopId);if(!shop)return;
    const have=shop.stock[rule.product]||0;
    if(have<rule.threshold){
      const ok=supply(shop,rule.product,rule.qty,true);
      if(ok){const msg=`День ${state.day}: остаток ${PRODUCTS[rule.product].name} (${have}) < ${rule.threshold} → заказано ${rule.qty} ед.`;results.push(msg);state.autoLog.unshift(msg);}
    }
  });
  return results;
}
function applyAdaptation(){
  for(const p of Object.keys(PRODUCTS)){
    const sold=state.salesHistory[p]||0;
    state.adaptation[p]=+(1+Math.min(1.5,sold/50)).toFixed(2);
  }
}
function simulateDays(days){
  const msgs=[];
  for(let d=0;d<days;d++){
    state.day++;
    const autoRes=runAutomation();autoRes.forEach(m=>msgs.push(m));
    let dayBuyers=0;
    state.shops.forEach(shop=>{
      const numBuyers=2+Math.floor(Math.random()*4);
      dayBuyers+=numBuyers;
      for(let i=0;i<numBuyers;i++){
        const prods=availableProducts().filter(p=>(shop.stock[p]||0)>0);
        if(!prods.length)continue;
        const weights=prods.map(p=>state.adaptation[p]||1);
        const totalW=weights.reduce((a,b)=>a+b,0);
        let r=Math.random()*totalW,chosen=prods[0];
        for(let j=0;j<prods.length;j++){r-=weights[j];if(r<=0){chosen=prods[j];break;}}
        const qty=1+Math.floor(Math.random()*2);
        sell(shop,chosen,Math.min(qty,shop.stock[chosen]||0));
      }
    });
    state.lastBuyers=dayBuyers;
    applyAdaptation();
  }
  saveState();render();
  if(msgs.length)toast('Автоматизация: '+msgs[msgs.length-1]);else toast(`Прошло дней: ${days}`);
}
function upgradeStage(){
  const st=STAGES[state.stage];
  if(!st.next){toast('Вы уже на максимальном этапе');return;}
  const shop=currentShop();
  if(shop.money<st.need){toast(`Нужно минимум ${st.need.toLocaleString('ru-RU')} ₽ для перехода к этапу «${STAGES[st.next].name}»`);return;}
  state.stage=st.next;
  const cost=Math.round(st.need*0.5);
  shop.money-=cost;
  addOp('upgrade',shop.id,null,0,-cost,null,shop.money,`Переход на этап «${STAGES[state.stage].name}»`);
  toast(`🎉 Поздравляем! Новый этап: ${STAGES[state.stage].name}`);
  saveState();render();
}
function openNewShop(){
  const base=currentShop();
  const cost=state.stage==='shop'?10000:25000;
  if(base.money<cost){toast(`Нужно ${cost.toLocaleString('ru-RU')} ₽ для открытия нового магазина`);return;}
  base.money-=cost;
  const newId=state.nextShopId++;
  const name=state.stage==='shop'?`Магазин №${newId}`:`Точка сети №${newId}`;
  state.shops.push({id:newId,name,money:2000,stock:{bread:10,milk:10,sugar:5,coffee:0},prices:{bread:42,milk:68,sugar:58,coffee:185}});
  addOp('upgrade',base.id,null,0,-cost,null,base.money,`Открыт новый объект: ${name}`);
  state.currentShop=newId;toast(`Открыт ${name}!`);
  saveState();render();
}
function switchShop(id){state.currentShop=id;saveState();render();}
function resetGame(){if(confirm('Сбросить весь прогресс?')){state=defaultState();saveState();render();toast('Игра сброшена');}}

function render(){
  renderHeader();renderStats();renderWorld();renderUpgrade();renderProducts();renderAuto();renderOps();renderReconcile();
  document.getElementById('cashNow').textContent=currentShop().money.toLocaleString('ru-RU');
}
function renderHeader(){
  const st=STAGES[state.stage];
  document.getElementById('stageBadge').textContent=`Этап: ${st.emoji} ${st.name} | День ${state.day}`;
}
function renderStats(){
  const shop=currentShop();
  const stockTotal=Object.values(shop.stock).reduce((a,b)=>a+(b||0),0);
  const revenue=state.ops.filter(o=>o.type==='sale').reduce((s,o)=>s+o.amount,0);
  const expenses=state.ops.filter(o=>['supply','auto','upgrade'].includes(o.type)).reduce((s,o)=>s+Math.abs(o.amount),0);
  const stats=[
    {label:'Магазин',value:shop.name},
    {label:'Деньги в кассе',value:`${shop.money.toLocaleString('ru-RU')} ₽`},
    {label:'Забрано владельцем',value:`${state.withdrewTotal.toLocaleString('ru-RU')} ₽`},
    {label:'Остаток товаров (ед.)',value:stockTotal},
    {label:'Выручка всего',value:`${revenue.toLocaleString('ru-RU')} ₽`},
    {label:'Расходы всего',value:`${expenses.toLocaleString('ru-RU')} ₽`}
  ];
  document.getElementById('stats').innerHTML=stats.map(s=>`
    <div class="stat"><div class="label">${s.label}</div><div class="value">${s.value}</div></div>
  `).join('');
}
function renderWorld(){
  const shop=currentShop();
  const shelf=document.getElementById('shelfItems');
  shelf.innerHTML=availableProducts().map(p=>{
    const have=shop.stock[p]||0;
    const out=have<=0?' out':'';
    return `<div class="shelf-item${out}" title="${PRODUCTS[p].name}"><span>${PRODUCTS[p].emoji}</span><span class="stock">${have} шт.</span></div>`;
  }).join('');
  const buyers=document.getElementById('buyersList');
  const n=state.lastBuyers||0;
  const icons=['🧑‍💼','🧑‍🦳','👩','🧑','👨‍🦰','👩‍🦱'];
  let html='';
  for(let i=0;i<Math.min(n,12);i++){html+=`<span class="buyer">${icons[i%icons.length]}</span>`;}
  buyers.innerHTML=html||`<span class="muted" style="font-size:.85rem;">Пока никого — нажми «Прожить день»</span>`;
}
function renderUpgrade(){
  const st=STAGES[state.stage];
  const shop=currentShop();
  const info=document.getElementById('upgradeInfo');info.innerHTML='';
  const btns=document.getElementById('upgradeButtons');btns.innerHTML='';
  const bar=document.getElementById('upgradeBar');
  if(st.next){
    const pct=Math.min(100,Math.round(shop.money/st.need*100));
    bar.style.width=pct+'%';
    info.innerHTML+=`<span class="tag">Следующий этап: ${STAGES[st.next].emoji} ${STAGES[st.next].name}</span><span class="muted">Накоплено: ${shop.money.toLocaleString('ru-RU')} / ${st.need.toLocaleString('ru-RU')} ₽ (${pct}%)</span>`;
    const btn=document.createElement('button');btn.className='primary';btn.textContent=`Перейти на этап «${STAGES[st.next].name}»`;btn.onclick=upgradeStage;btns.appendChild(btn);
  } else {
    bar.style.width='100%';
    info.innerHTML+=`<span class="tag">Максимальный этап достигнут</span>`;
  }
  if(state.stage!=='larek'){
    const btn=document.createElement('button');btn.className='green';
    btn.textContent=`Открыть новый ${state.stage==='shop'?'магазин':'объект сети'} (${state.stage==='shop'?'10 000':'25 000'} ₽)`;
    btn.onclick=openNewShop;btns.appendChild(btn);
  }
  const shopSelect=document.createElement('select');
  shopSelect.innerHTML=state.shops.map(s=>`<option value="${s.id}" ${s.id===state.currentShop?'selected':''}>${s.name}</option>`).join('');
  shopSelect.onchange=(e)=>switchShop(+e.target.value);
  btns.prepend(shopSelect);
}
function renderProducts(){
  const shop=currentShop();
  const q=document.getElementById('searchProducts').value.toLowerCase();
  const f=document.getElementById('filterStock').value;
  const rows=availableProducts().filter(p=>{
    const name=PRODUCTS[p].name.toLowerCase();
    if(q&&!name.includes(q))return false;
    const have=shop.stock[p]||0;
    if(f==='low'&&!(have>0&&have<5))return false;
    if(f==='zero'&&have!==0)return false;
    return true;
  }).map(p=>{
    const have=shop.stock[p]||0;
    const price=shop.prices[p]||PRODUCTS[p].sell;
    return `<tr>
      <td>${PRODUCTS[p].emoji} ${PRODUCTS[p].name}</td><td>${have}</td>
      <td>${price} ₽ <button data-act="price" data-p="${p}" style="padding:2px 6px;">✎</button></td>
      <td>
        <button class="primary" data-act="buy" data-p="${p}">Купить 10 (${PRODUCTS[p].buy*10} ₽)</button>
        <button class="green" data-act="sell" data-p="${p}">Продать 1</button>
      </td>
    </tr>`;
  }).join('');
  document.getElementById('productsTable').innerHTML=rows||`<tr><td colspan="4" class="muted">Нет товаров</td></tr>`;
  document.getElementById('productsTable').querySelectorAll('button').forEach(b=>{
    b.onclick=()=>{
      const p=b.dataset.p;
      if(b.dataset.act==='buy'){supply(shop,p,10);saveState();render();}
      else if(b.dataset.act==='sell'){sell(shop,p,1);saveState();render();}
      else if(b.dataset.act==='price'){
        const np=prompt('Новая цена:',shop.prices[p]||PRODUCTS[p].sell);
        if(np&&!isNaN(np)){shop.prices[p]=+np;saveState();render();}
      }
    };
  });
}
function renderAuto(){
  const sel=document.getElementById('autoProduct');
  const avail=availableProducts();
  if(sel.options.length!==avail.length){sel.innerHTML=avail.map(p=>`<option value="${p}">${PRODUCTS[p].emoji} ${PRODUCTS[p].name}</option>`).join('');}
  document.getElementById('autoRules').innerHTML=state.autoRules.length
    ? state.autoRules.map((r,i)=>`<div class="row" style="margin-bottom:4px;"><span class="tag">${PRODUCTS[r.product].name}</span> если остаток &lt; ${r.threshold} → заказать ${r.qty} ед. <button class="danger" data-i="${i}" style="padding:2px 6px;">✕</button></div>`).join('')
    : '<span class="muted">Правил пока нет</span>';
  document.querySelectorAll('#autoRules button').forEach(b=>{
    b.onclick=()=>{state.autoRules.splice(+b.dataset.i,1);saveState();render();};
  });
  document.getElementById('adaptInfo').innerHTML=Object.keys(PRODUCTS)
    .filter(p=>availableProducts().includes(p))
    .map(p=>`<span class="tag">${PRODUCTS[p].name}: x${state.adaptation[p]||1}</span>`).join(' ');
}
function renderOps(){
  const q=document.getElementById('searchOps').value.toLowerCase();
  const fType=document.getElementById('filterOpsType').value;
  const fShop=document.getElementById('filterOpsShop').value;
  const shopSel=document.getElementById('filterOpsShop');
  if(shopSel.options.length!==state.shops.length+1){
    shopSel.innerHTML='<option value="all">Все магазины</option>'+state.shops.map(s=>`<option value="${s.id}">${s.name}</option>`).join('');
  }
  const typeNames={sale:'Продажа',supply:'Поставка',withdraw:'Забор',auto:'Автозаказ',upgrade:'Развитие'};
  const ops=state.ops.filter(o=>{
    if(fType!=='all'&&o.type!==fType)return false;
    if(fShop!=='all'&&o.shopId!==+fShop)return false;
    if(q){const shop=getShop(o.shopId);const txt=`${shop?.name} ${o.note} ${o.product?PRODUCTS[o.product].name:''}`.toLowerCase();if(!txt.includes(q))return false;}
    return true;
  });
  document.getElementById('opsTable').innerHTML=ops.slice(0,200).map(o=>{
    const shop=getShop(o.shopId);
    return `<tr>
      <td>${o.id}</td><td>${typeNames[o.type]||o.type}</td><td>${shop?shop.name:'-'}</td>
      <td>${o.product?PRODUCTS[o.product].name:'-'}</td><td>${o.qty??'-'}</td>
      <td style="color:${o.amount<0?'#dc2626':'#16a34a'}">${o.amount.toLocaleString('ru-RU')} ₽</td>
      <td>${o.stockAfter??'-'}</td><td>${o.moneyAfter!=null?o.moneyAfter.toLocaleString('ru-RU')+' ₽':'-'}</td>
    </tr>`;
  }).join('')||`<tr><td colspan="8" class="muted">Операций нет</td></tr>`;
  document.getElementById('opsSummary').textContent=`Показано: ${ops.slice(0,200).length} из ${state.ops.length} операций (хранение до 500).`;
}
function renderReconcile(){
  const startMoney=3000;
  const sales=state.ops.filter(o=>o.type==='sale').reduce((s,o)=>s+o.amount,0);
  const purchases=state.ops.filter(o=>['supply','auto'].includes(o.type)).reduce((s,o)=>s+o.amount,0);
  const upgrades=state.ops.filter(o=>o.type==='upgrade').reduce((s,o)=>s+o.amount,0);
  const withdraws=state.ops.filter(o=>o.type==='withdraw').reduce((s,o)=>s+o.amount,0);
  const totalAllShopsMoney=state.shops.reduce((s,sh)=>s+sh.money,0);
  const calc=startMoney+sales+purchases+upgrades+withdraws;
  document.getElementById('reconcile').innerHTML=`
    <div class="row" style="gap:16px;flex-wrap:wrap;">
      <div><b>Старт:</b> ${startMoney.toLocaleString('ru-RU')} ₽</div>
      <div><b>Продажи:</b> +${sales.toLocaleString('ru-RU')} ₽</div>
      <div><b>Закупки:</b> ${purchases.toLocaleString('ru-RU')} ₽</div>
      <div><b>Развитие:</b> ${upgrades.toLocaleString('ru-RU')} ₽</div>
      <div><b>Забрано:</b> ${withdraws.toLocaleString('ru-RU')} ₽</div>
      <div><b>Итого по формуле:</b> ${calc.toLocaleString('ru-RU')} ₽</div>
      <div><b>Фактически (кассы + забрано):</b> ${(totalAllShopsMoney+state.withdrewTotal).toLocaleString('ru-RU')} ₽</div>
    </div>
    <p class="muted" style="font-size:.85rem;margin-top:8px;">
      Формула: старт + продажи − закупки − развитие − забор = остаток в кассах.
      Забранные владельцем деньги учитываются отдельно и не смешиваются с кассой магазинов.
      ${Math.abs(totalAllShopsMoney-(startMoney+sales+purchases+upgrades))<1?'✅ Итоги сходятся.':'⚠️ Возможны расхождения из-за округлений/нескольких магазинов.'}
    </p>`;
}
document.getElementById('searchProducts').oninput=renderProducts;
document.getElementById('filterStock').onchange=renderProducts;
document.getElementById('searchOps').oninput=renderOps;
document.getElementById('filterOpsType').onchange=renderOps;
document.getElementById('filterOpsShop').onchange=renderOps;
document.getElementById('btnAddAuto').onclick=()=>{
  const product=document.getElementById('autoProduct').value;
  const threshold=+document.getElementById('autoThreshold').value;
  const qty=+document.getElementById('autoQty').value;
  if(!product||qty<1||threshold<0){toast('Некорректные параметры правила');return;}
  state.autoRules.push({shopId:currentShop().id,product,threshold,qty});
  saveState();render();
};
document.getElementById('btnResetAdapt').onclick=()=>{
  state.adaptation={bread:1,milk:1,sugar:1,coffee:1};
  state.salesHistory={bread:0,milk:0,sugar:0,coffee:0};
  saveState();render();toast('Адаптация сброшена');
};
document.getElementById('btnWithdraw').onclick=()=>{
  const amount=+document.getElementById('withdrawAmount').value;
  withdraw(currentShop(),amount);
  document.getElementById('withdrawAmount').value='';
  saveState();render();
};
document.getElementById('btnNextDay').onclick=()=>simulateDays(1);
document.getElementById('btnWeek').onclick=()=>simulateDays(7);
document.getElementById('btnResetGame').onclick=resetGame;
render();
