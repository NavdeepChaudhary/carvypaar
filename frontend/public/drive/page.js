// Price check, auction and admin desk. The 3D world draws window.BOARD on its hoardings.
{
const $=i=>document.getElementById(i);
window.BOARD={};
document.querySelectorAll('[data-p]').forEach(i=>i.src=PHOTOS[i.dataset.p]);

// Buttons that choose what a hoarding shows
const mark=(g,k)=>[...g.children].forEach((b,j)=>b.setAttribute('aria-pressed',j===k));
document.querySelectorAll('.tabs').forEach(g=>{mark(g,0);[...g.children].forEach((b,k)=>b.onclick=()=>{mark(g,k);dispatchEvent(new CustomEvent('slide',{detail:{stop:+g.dataset.stop,k,user:true}}))})});
addEventListener('slide',e=>{const g=document.querySelector(`.tabs[data-stop="${e.detail.stop}"]`);if(g)mark(g,e.detail.k)});

// Price check: reads the model's saved estimates and blends between distances
const KM=[10000,30000,60000,100000], names={Swift:'Maruti Swift',Creta:'Hyundai Creta',Thar:'Mahindra Thar',Nexon:'Tata Nexon',City:'Honda City'};
const rs=n=>'₹'+Math.round(n).toLocaleString('en-IN'), lakh=n=>'₹'+(n/100).toFixed(2)+' lakh';
$('pm').innerHTML=Object.keys(PRICES).map(k=>`<option value="${k}">${names[k]}</option>`).join('');$('pm').value='Nexon';
$('py').innerHTML=[2024,2023,2022,2021,2020,2019,2018].map(y=>`<option>${y}</option>`).join('');$('py').value='2021';
function price(fresh){
  const r=PRICES[$('pm').value][$('py').value-2018],km=+$('pk').value;let i=0;while(i<2&&km>KM[i+1])i++;
  const u=(km-KM[i])/(KM[i+1]-KM[i]),[e,lo,hi]=[0,1,2].map(k=>r[i][k]+(r[i+1][k]-r[i][k])*u);
  if(fresh)$('pa').value=Math.round(e*1.02/10)*10000;
  const ask=$('pa').value/1000,d=ask/e,deal=d<=.9?'Great deal':d>=1.12?'Overpriced':'Fair price';
  $('pkt').textContent=km.toLocaleString('en-IN')+' km';$('pat').textContent=rs(ask*1000);
  $('pe').textContent=lakh(e);$('pr').textContent='Likely between '+lakh(lo)+' and '+lakh(hi);
  $('pd').textContent=deal;$('pd').className='deal'+(d<=.9?' g':d>=1.12?' o':'');
  BOARD.price={name:$('py').value+' '+names[$('pm').value],km:km.toLocaleString('en-IN')+' km',e,lo,hi,ask,deal,text:lakh(e)};dispatchEvent(new Event('price'));
}
for(const i of['pm','py'])$(i).onchange=()=>price(true);for(const i of['pk','pa'])$(i).oninput=()=>price();price(true);

// Auction simulation: a bid in the last 2 minutes adds 2 minutes, as on CarVypaar
const STEP=10000, WINDOW=120, inr=n=>'₹'+n.toLocaleString('en-IN');
const mmss=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
let s, tick=0, reply=0;
function draw(msg){
  $('amt').textContent=inr(s.p); $('clk').textContent=mmss(s.t);
  $('bid').textContent=s.over?'Run it again':'Bid '+inr(s.p+STEP);
  $('bid').disabled=!s.over&&s.lead==='You';
  $('skip').disabled=s.over||!s.on||s.t<=10;
  if(msg)$('who').textContent=msg;
  BOARD.auction={bid:inr(s.p),time:s.over?'SOLD':mmss(s.t),lead:s.lead};
  dispatchEvent(new Event('auction'));
}
function place(who){
  s.p+=STEP; s.lead=who; const ext=s.t<=WINDOW; if(ext)s.t+=WINDOW;
  if(ext){const c=$('clk');c.classList.remove('hit');void c.offsetWidth;c.classList.add('hit')}
  draw(who==='You'?(ext?'You’re winning, but the clock just gained two minutes.':'You’re winning.'):'Rohit had time to answer. He’s winning again.');
}
function answer(){clearTimeout(reply);if(s.p<s.max)reply=setTimeout(()=>{if(!s.over&&s.lead==='You')place('Rohit')},2600)}
function end(){s.over=true;clearInterval(tick);clearTimeout(reply);
  draw(s.lead==='You'?'Sold to you for '+inr(s.p)+'. Rohit had time, but he’d reached his limit.':'Sold to Rohit for '+inr(s.p)+'.')}
function reset(){clearInterval(tick);clearTimeout(reply);
  s={p:1070000,t:12,lead:'Rohit',on:false,over:false,max:1110000+STEP*2*Math.floor(Math.random()*3)};
  draw('Rohit is winning. The clock starts when you bid.')}
$('bid').onclick=()=>{if(s.over)return reset();
  if(!s.on){s.on=true;tick=setInterval(()=>{s.t--;s.t<=0?(s.t=0,end()):draw()},1000)}
  place('You');answer()};
$('skip').onclick=()=>{s.t=10;draw('Ten seconds left.');if(s.lead==='You')answer()};
reset();

// Admin desk: three made-up listings to judge
const Q=[
 {p:'nexon',t:'2022 Tata Nexon, ₹8,40,000',d:'27,500 km, petrol, manual. The AI expects about ₹8,23,000.',ok:true,y:'Right. The photo matches and the price is fair. It’s live now, and the seller has been told.',n:'This one was fine: the photo matches and the price is fair. The seller would have to send it again.'},
 {p:'vitara',t:'2023 Mahindra Thar, ₹14,20,000',d:'15,000 km, diesel, automatic. Four-seater hard top.',ok:false,y:'Look again. That’s a Maruti Grand Vitara in the photo, not a Thar.',n:'Good catch. That’s a Grand Vitara, not a Thar. The seller gets your reason and can fix the listing.'},
 {p:'scorpio',t:'2020 Mahindra Scorpio, ₹95,000',d:'“Urgent sale, army officer. Send ₹10,000 now to hold the car.”',ok:false,y:'That’s a common scam: a price too good to be true, and money up front.',n:'Well spotted. A tiny price and money up front are signs of a scam. No buyer will ever see it.'}];
let q=0,done=false,score=0;
function show(){const c=Q[q];done=false;$('rt').textContent=c.t;$('rd').textContent=c.d;$('yes').textContent='Approve';$('no').hidden=false;BOARD.review={...c,stamp:''};dispatchEvent(new Event('review'))}
function judge(ok){
  if(done){q=(q+1)%Q.length;if(!q)score=0;show();$('rm').textContent='Listing '+(q+1)+' of 3. Approve or reject?';$('yes').classList.add('ok');return}
  const c=Q[q];done=true;if(ok===c.ok)score++;
  $('rm').textContent=(ok?c.y:c.n)+(q===2?' You got '+score+' of 3 right.':'');
  $('no').hidden=true;$('yes').textContent=q===2?'Start again':'Next listing';$('yes').classList.remove('ok');
  BOARD.review={...c,stamp:ok?'Approved':'Rejected'};dispatchEvent(new Event('review'));
  dispatchEvent(new CustomEvent('slide',{detail:{stop:6,k:0,user:true}}));
}
$('yes').onclick=()=>judge(true);$('no').onclick=()=>judge(false);show();

$('go').onclick=()=>{if(document.documentElement.classList.contains('flat'))$('buy').scrollIntoView();else $('cruise').click()};
}
