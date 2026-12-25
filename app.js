const $=s=>document.querySelector(s);
const fa=new Intl.NumberFormat("fa-IR",{maximumFractionDigits:2});
const n=x=>x==null?"—":fa.format(x);
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const digits=x=>esc(String(x??"").replace(/[0-9]/g,k=>"۰۱۲۳۴۵۶۷۸۹"[k]));
const range="ABCDEFGHI";
const headings={
 income:["تاریخ پرداخت","ماه","واحد","طرف حساب","نگین","بال","مبلغ","نوع پرداختی","توضیحات"],
 treasury:["تاریخ پرداخت","ماه پرداخت","موارد مصرف","مبلغ","محل مصرف","بال","توضیحات"],
 petty:["تاریخ پرداخت","ماه","موارد مصرف","مبلغ","محل مصرف","بال","نوع پرداختی"]
};
const labels={home:["داشبورد","◈"],analytics:["تحلیل مالی","▥"],ledger:["دفتر ثبت","≡"],wings:["گزارش ۱۲ بال","▦"],charges:["شارژ واحدها","▤"],shared:["مشاعات","◉"],petty:["تنخواه","▣"],cash:["موجودی خزانه","◒"],stock:["انبار","□"],check:["کنترل ورودی","✓"]};
const state={rows:[],asset:null,stock:null,source:"",view:"home",wing:"1/A",month:"",kind:"income",query:"",ledgerWing:"",ledgerCategory:"",analysisBuilding:"",page:0,opening:33239205};
let uploadKind="inputs", excelOutput=[], toastTimer;
const button=(text,action,attrs="",kind="secondary")=>`<button class="button ${kind}" data-do="${action}" ${attrs}>${text}</button>`;
const option=(items,selected)=>items.map(([v,t])=>`<option value="${esc(v)}" ${v===selected?"selected":""}>${esc(t)}</option>`).join("");
const monthOptions=[["","همه ماه‌ها"],...months.map(m=>[m,m])];
const wingOptions=wings.map(w=>[w,`بال ⁦${w}⁩`]);
const title=(name,desc="")=>`<div class="page-title"><h1>${name}</h1>${desc?`<p>${desc}</p>`:""}</div>`;
const panel=(name,content,desc="")=>`<section class="panel"><div class="panel-head"><div><h2>${name}</h2>${desc?`<p>${desc}</p>`:""}</div></div>${content}</section>`;
const notice=s=>`<p class="notice">${s}</p>`;
const empty=(msg="ردیفی برای نمایش وجود ندارد.")=>`<div class="empty">${msg}</div>`;
const metric=(name,value,unit="ریال")=>`<article class="metric"><div class="metric-top">${name}</div><div class="metric-value"><bdi>${n(value)}</bdi>${unit?`<small>${unit}</small>`:""}</div></article>`;
const metrics=(values)=>`<div class="metrics">${values.map(args=>metric(...args)).join("")}</div>`;
const field=(key,caption,list,selected)=>`<label>${caption} <select aria-label="${caption}" data-filter="${key}">${option(list,selected)}</select></label>`;
const tools=(content="",extra="")=>`<div class="tools toolbar no-print">${content}<span class="push"></span>${extra}${button("Excel گزارش","export")}${button("چاپ / PDF","print")}</div>`;
const monthField=()=>field("month","ماه",monthOptions,state.month);
const wingField=()=>field("wing","انتخاب بال",wingOptions,state.wing);
const sumBy=(items,key)=>items.reduce((sum,r)=>sum+(r[key]??0),0);
const round=x=>Math.round(x*100)/100;
const info=(text,err=false)=>{
  const toast=$("#toast");toast.textContent=text;toast.style.background=err?"#8b3041":"#123935";
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.textContent="",4500);
};
function table(head,rows,{exportable=true}={}){
  if(exportable)excelOutput.push([head,...rows]);
  return rows.length?`<div class="table-wrap"><table class="wide-table"><thead><tr>${head.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>typeof c==="object"&&c!==null?`<td>${c.html}</td>`:typeof c==="number"?`<td class="number"><bdi>${n(c)}</bdi></td>`:
    `<td>${c==null?"—":/^[123]\/[A-D]$/.test(c)?`<bdi dir="ltr">${esc(c)}</bdi>`:digits(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:empty();
}
const original=(kind,r)=>headings[kind].map((_,i)=>r.raw[range[i]]??"");
const monetaryColumn=kind=>kind==="income"?6:3;
const validDate=value=>/^14\d{2}\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])$/.test(latin(value));
const amountValue=(cells,kind)=>mapSource(kind,0,cells).amount;
const lookup=(kind,row)=>state.rows.find(item=>item.kind===kind&&item.row===row);
const monthsOf=r=>r.reportMonth||r.month;
const showMonth=r=>!state.month||monthsOf(r)===state.month;

function importedRows(sheets) {
  const out=[];
  for(const [kind,name] of Object.entries(sourceNames)){
    const sheet=sheets[name];
    if(!sheet)throw new Error(`شیت «${name}» در فایل وجود ندارد.`);
    const header=sheet[0]?.cells||{};
    if(headings[kind].some((h,i)=>normalize(h)!==normalize(header[range[i]])))
      throw new Error(`ستون‌های شیت «${name}» با قالب اطلاعات نهایی یکسان نیستند.`);
    for(const row of sheet.slice(1)) {
      if(headings[kind].some((_,i)=>row.cells[range[i]]!=null)) out.push(mapSource(kind,row.row,row.cells));
    }
  }
  return out;
}

function home() {
  const stats=dashboard(state.rows);
  const max=Math.max(1,...stats.months.flatMap(m=>[m.income,m.expenses]));
  const graph=stats.months.map(m=>`<div class="bar-slot" title="${m.label} · دریافت ${n(m.income)} · پرداخت ${n(m.expenses)}">
  <div class="bars"><i style="height:${Math.max(0,100*m.income/max)}%"></i><i style="height:${Math.max(0,100*m.expenses/max)}%"></i></div><small>${m.label}</small></div>`).join("");
  return `<section class="hero"><div class="hero-copy"><span class="hero-tag"><i></i> سال مالی ۱۴۰۵</span><h2>دفتر مالی نگین ماهان</h2><p>گردش مجتمع، سهم بال‌ها و گزارش‌های قابل ارائه</p>${button(state.source?"مشاهده دفتر ثبت":"انتخاب فایل اطلاعات نهایی",state.source?"ledger":"upload",'data-kind="inputs"')}</div>
  <div class="art" aria-hidden="true"><div class="orbit"></div><div class="orbit two"></div><div class="skyline"><i class="tower a"></i><i class="tower b"></i><i class="tower c"></i><i class="tower d"></i></div><i class="spark s1"></i><i class="spark s2"></i></div></section>`
  +metrics([["دریافت دوره",stats.income],["هزینه جاری",stats.expenses],["خالص گردش",stats.net],["ردیف‌های دفتر",stats.count,"ردیف"]])
  +`<div class="score-grid">${panel("گردش ماهانه",`<div class="panel-pad"><div class="legend"><span><i></i>دریافت</span><span class="out"><i></i>هزینه</span></div><div class="bar-chart" aria-label="نمودار گردش ماهانه">${graph}</div></div>`)}
  ${panel("منابع و پرونده",`<div class="panel-pad source-status">${[
   ["اطلاعات نهایی",state.source||"آماده ورود","inputs"],["گزارش موجودی خزانه",state.asset?.name||"فایل add report.xlsx","cash"],["موجودی انبار",state.stock?.name||"شیت انبار فایل پایه","stock"]
  ].map(([label,sub,key])=>`<div class="source-card"><div><strong>${label}</strong><small>${esc(sub)}</small></div>${button("انتخاب فایل","upload",`data-kind="${key}"`)}</div>`).join("")}
  <div class="inline-actions">${button("بارگذاری پروژه","project-open")}${button("ذخیره پروژه","project-save")}${button("نمونه نمایشی","demo")}</div></div>`)}</div>`
  +`<div class="tools dashboard-links no-print"><a href="#analytics" class="button primary">نمودارها و تحلیل مالی</a><a href="#wings" class="button secondary">گزارش بال‌ها</a><a href="#charges" class="button secondary">شارژ واحدها</a></div>`
  +panel("نمای کلی ۱۲ بال",table(["بال","درآمد با افتتاحیه","هزینه","مانده محاسباتی"],wings.map(w=>{
    const a=wingReport(state.rows,w);return [w,round(a.revenue),round(a.expense),round(a.revenue-a.expense)];
  })));
}

function ledger() {
  const all=state.rows.filter(r=>r.kind===state.kind);
  const categories=[...new Set(all.map(r=>r.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fa"));
  const scopes=[...new Set(all.map(r=>r.wing).filter(Boolean))].sort();
  const filtered=all.filter(r=>showMonth(r)&&(!state.ledgerWing||r.wing===state.ledgerWing)
    &&(!state.ledgerCategory||r.category===state.ledgerCategory)&&(!state.query||latin(Object.values(r.raw).join(" ")).includes(latin(state.query))));
  const size=25,start=Math.min(state.page,Math.max(0,Math.ceil(filtered.length/size)-1))*size;
  const raw=filtered.map(r=>original(state.kind,r).map((v,i)=>i===monetaryColumn(state.kind)?r.amount??v:v));
  excelOutput.push([headings[state.kind],...raw]);
  const localRows=raw.slice(start,start+size).map((r,i)=>{
    const item=filtered[start+i];
    return [item.row,...r,{html:button("ویرایش","edit",`data-row="${item.row}"`)}];
  });
  return title("دفتر ثبت","درآمد، خزانه و تنخواه · ثبت مستقیم و ویرایش ردیف‌ها")
    +tools(field("kind","دفتر",Object.entries(sourceNames),state.kind)+monthField()
      +field("ledgerWing","بال ثبت‌شده",[["","همه بال‌ها"],...scopes.map(w=>[w,`⁦${w}⁩`])],state.ledgerWing)
      +field("ledgerCategory","نوع ثبت",[["","همه انواع"],...categories.map(c=>[c,c])],state.ledgerCategory)
      +`<input type="search" value="${esc(state.query)}" id="query" placeholder="جست‌وجو در دفتر" aria-label="جست‌وجو">`
      +button("پاک‌کردن فیلتر","clear-filters"),
      button("ثبت ردیف","new","","primary")+button("Excel قابل ورود مجدد","raw"))
    +panel("گردش‌ها",table(["ردیف",...headings[state.kind],"عملیات"],localRows,{exportable:false})+
    `<div class="pagination"><span>${n(filtered.length)} ردیف · جمع ${n(sumBy(filtered,"amount"))} ریال</span><div class="inline-actions">
    ${button("قبلی","prev",start===0?"disabled":"")}${button("بعدی","next",start+size>=filtered.length?"disabled":"")}</div></div>`);
}

const groups=["موجودی ابتدای دوره","شارژ","بدهی گذشته","اجاره پارکینگ","کمک به صندوق","کمک‌هزینه","سایر دریافتی‌ها","مشاعات","قبض","هزینه اختصاصی"];
function wingData(){
  const all=wingReport(state.rows,state.wing);
  const income=all.income.filter(showMonth), costs=all.costs.filter(showMonth);
  const rows=[...income,...costs];
  const reportMonths=(state.month?[state.month]:["",...months]).filter(m=>rows.some(r=>monthsOf(r)===m));
  const grouped=reportMonths.map(m=>[m||"بدون ماه",...groups.map(g=>round(sumBy(rows.filter(r=>monthsOf(r)===m&&r.group===g),"share"))),round(sumBy(rows.filter(r=>monthsOf(r)===m&&r.kind==="income"),"share")-sumBy(rows.filter(r=>monthsOf(r)===m&&r.kind!=="income"),"share"))]);
  return {income,costs,grouped,opening:sumBy(income.filter(r=>r.group===groups[0]),"share"),revenue:sumBy(income,"share"),expense:sumBy(costs,"share")};
}
function wingReportBody({sharedOnly=false}={}) {
  const d=wingData(), notCommon=d.costs.filter(r=>r.group!=="مشاعات");
  const details=d.costs.map(r=>[sourceNames[r.kind],r.row,r.date,r.group,r.title,round(r.share)]);
  const split=Math.ceil(notCommon.length/2),expenseRow=r=>[r.date,r.title,round(r.share)];
  const columns=["تاریخ","شرح","سهم بال"];
  return title(`گزارش بال <bdi dir="ltr">${state.wing}</bdi>`,`سال ۱۴۰۵ · ${state.month||"همه ماه‌ها"} · واحد مبالغ ریال`)
     +metrics([["موجودی افتتاحیه",d.opening],["دریافت‌ها",round(d.revenue-d.opening)],["سهم هزینه",round(d.expense)],["مانده محاسباتی",round(d.revenue-d.expense)]])
     +panel("جمع ماهانه",table(["ماه",...groups,"خالص"],d.grouped))
     +(sharedOnly?"":`<div class="print-only">${panel("قبوض و هزینه اختصاصی",`<div class="print-columns">${table(columns,notCommon.slice(0,split).map(expenseRow),{exportable:false})}${table(columns,notCommon.slice(split).map(expenseRow),{exportable:false})}</div>`)}</div>
      <div class="no-print">${panel("ریز هزینه و منشأ سهم",table(["دفتر","ردیف","تاریخ","دسته","شرح","سهم"],details))}</div>`);
}
function wingPage() {return `<article class="wing-page">${tools(wingField()+monthField(),button("HTML اشتراک گزارش","share"))}${wingReportBody()}</article>`;}
function chargePage(){
  const rows=chargeReport(state.rows.filter(r=>r.date.startsWith("1405/")),state.wing);
  return title("شارژ دریافتی واحدها","تجمیع مبالغ پرداخت‌شده بر مبنای نوع پرداختی · سال ۱۴۰۵")+tools(wingField())
    +panel("دفتر شارژ",table(["واحد","طرف حساب","بدهی گذشته",...months,"جمع"],rows.map(r=>[r.unit,r.name,r.past,...r.months,r.total])));
}
function commonPage(){
  const rows=sharedReport(state.rows).filter(showMonth);
  const net=[0,1,2].map(i=>round(rows.reduce((a,r)=>a+r.shares[i],0)));
  return title("هزینه‌های مشاعات","سهم کل مجتمع بر پایه ۶۴ / ۷۲ / ۶۴ واحد")+tools(monthField())
    +metrics(net.map((s,i)=>[`سهم نگین ${n(i+1)}`,s]))
    +panel("ریز تخصیص مخارج مشترک",table(["دفتر","ردیف","شرح","ماه هزینه","مبلغ کل","نگین ۱","نگین ۲","نگین ۳"],rows.map(r=>[sourceNames[r.kind],r.row,r.title,r.reportMonth,r.amount,...r.shares.map(round)])));
}
function pettyPage(){
  const rows=pettyReport(state.rows);
  const offset=state.opening-33239205;
  const picked=rows.filter(r=>!state.month||r.label===state.month);
  return title("گزارش تنخواه","هزینه‌های ثبت‌شده با عنوان سال گذشته در فروردین منظور می‌شوند.")
    +tools(monthField()+`<label>افتتاحیه <input id="opening" inputmode="numeric" value="${esc(n(state.opening))}" size="13"></label>`)
    +panel("گردش ماهانه",table(["ماه","مانده ابتدا","دریافت","پرداخت","مانده پایان"],picked.map(r=>[r.label,r.opening+offset,r.received,r.paid,r.closing+offset])))
    +panel("ریز دریافت‌ها و پرداخت‌ها",table(["ماه گزارش","نوع","ردیف","تاریخ","شرح","مبلغ"],picked.flatMap(r=>[
      ...r.receipts.map(x=>[r.label,"دریافت",x.row,x.date,x.title,x.amount]),...r.payments.map(x=>[r.label,"پرداخت",x.row,x.date,x.title,x.amount])
    ])));
}
const cached=(row,key)=>{
  const v=row.cells[key];
  if(row.errors.includes(key))return `خطای اکسل ${v||""}`;
  if(v!=null&&v!==""&&Number.isFinite(Number(v)))return round(Number(v));
  return v??null;
};
function assetPage(isStock) {
  const item=isStock?state.stock:state.asset;
  const name=isStock?"انبار":"موجودی خزانه";
  const kind=isStock?"stock":"cash";
  const head=isStock?["ردیف","نام کالا","تعداد","فی واحد","قیمت","محل مصرف"]:
    ["ردیف","عنوان","نقدینگی","موتورخانه","آسانسور","بازسازی","متفرقه","موجودی بال","ستون H","ستون I","ستون J"];
  const report=item?.rows.filter(r=>r.row>2).map(r=>[r.row,...[...(isStock?"ABCDE":"ABCDEFGHIJ")].map(c=>c==="A"?r.cells.A||"":cached(r,c))])||[];
  const live=isStock?"":panel("مانده محاسباتی بال‌ها از دفتر جاری",table(["بال","جمع درآمد با افتتاحیه","جمع سهم هزینه","مانده محاسباتی"],wings.map(w=>{
    const r=wingReport(state.rows,w);return [w,round(r.revenue),round(r.expense),round(r.revenue-r.expense)];
  })),"محاسبه با هر ثبت یا تغییر دفتر تازه می‌شود.");
  return title(name,isStock?"اقلام و مقادیر ثبت‌شده در شیت انبار فایل پایه":"گزارش «add report.xlsx» و گردش جاری سامانه")
    +tools("",button(isStock?"ورود فایل پایه":"ورود add report.xlsx","upload",`data-kind="${kind}"`,"primary"))
    +(isStock?"":notice("ستون‌های وابسته به پیوند بیرونی با آخرین مقدار ذخیره‌شده فایل نمایش داده می‌شوند. سلول بدون مقدار به‌صورت خط تیره دیده می‌شود."))
    +panel(item?.rows[0]?.cells.A?digits(item.rows[0].cells.A):name,table(head,report))+live;
}
function checkPage(){
  const issues=[],seen=new Set();
  for(const r of state.rows){
    const key=JSON.stringify([r.kind,original(r.kind,r)]);
    if(seen.has(key)) issues.push([sourceNames[r.kind],r.row,"تکرار کامل · در محاسبه حفظ شد"]);
    seen.add(key);
    if(r.amount==null) issues.push([sourceNames[r.kind],r.row,"مبلغ معتبر نیست · از جمع مبلغ کنار گذاشته شد"]);
    if(!validDate(r.date)) issues.push([sourceNames[r.kind],r.row,"تاریخ نامعتبر یا خارج از قالب"]);
    if(r.kind==="income"&&validDate(r.date)&&!r.date.startsWith("1405/")) issues.push([sourceNames[r.kind],r.row,"درآمد خارج از سال ۱۴۰۵"]);
    if(r.kind!=="income"&&r.scope.includes("مشاعات")&&!monthIn(r.scope))issues.push([sourceNames[r.kind],r.row,"ماه مشاعات مشخص نیست"]);
  }
  return title("کنترل ورود و مغایرت‌ها","کنترل تعداد، مبلغ و ردیف‌هایی که به بازبینی نیاز دارند")+tools()
    +panel("معادل دفتر ورودی",table(["شیت","تعداد","جمع مبالغ خام"],Object.entries(sourceNames).map(([k,s])=>{
      const rows=state.rows.filter(r=>r.kind===k);return [s,rows.length,sumBy(rows,"amount")];
    })))
    +panel("ردیف‌های قابل بازبینی",table(["شیت","ردیف","مشاهده"],issues));
}

const pages={home,analytics:analyticsPage,ledger,wings:wingPage,charges:chargePage,shared:commonPage,petty:pettyPage,cash:()=>assetPage(false),stock:()=>assetPage(true),check:checkPage};
function render(){
  excelOutput=[];
  $("#nav").innerHTML=Object.entries(labels).map(([key,[name,sign]])=>`<a class="nav-link" href="#${key}" ${state.view===key?'aria-current="page"':""}><span class="nav-sign" aria-hidden="true">${sign}</span>${name}</a>`).join("");
  $("#crumb").textContent=labels[state.view][0];
  $("#main").innerHTML=pages[state.view]();
}
function navigate(){
  const view=location.hash.slice(1);
  state.view=Object.hasOwn(pages,view)?view:"home";
  state.page=0;state.month="";$("#sidebar").classList.remove("open");
  render();window.scrollTo(0,0);
}
function download(blob,name){
  const url=URL.createObjectURL(blob), a=document.createElement("a");
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function exportInput(){
  const subsets=Object.keys(headings).map(k=>[headings[k],...state.rows.filter(r=>r.kind===k).map(r=>original(k,r).map((v,i)=>i===monetaryColumn(k)?r.amount??v:v))]);
  download(workbook(subsets,Object.values(sourceNames)),"negin-input.xlsx");
}
function showEntry(item){
  const k=item?.kind||state.kind;
  const modal=$("#dialog");
  modal.innerHTML=`<div class="dialog-head"><h2>${item?"ویرایش":"ثبت"} · ${sourceNames[k]}</h2>${button("بستن","close")}</div>
    <form id="entry"><div class="form-grid">${headings[k].map((h,i)=>{
      const key=range[i],value=item?.raw[key]||"";
      if(i===1)return `<label>${h}<select name="B">${option([["","ماه تاریخ"],...monthOptions.slice(1),["سال گذشته","سال گذشته"]],value)}</select></label>`;
      return `<label>${h}<input name="${key}" value="${esc(value)}" ${[0,monetaryColumn(k),k==="income"?3:2].includes(i)?"required":""} ${i===0?'placeholder="۱۴۰۵/۰۱/۰۱" dir="ltr"':""}></label>`;
    }).join("")}</div><p class="error" role="alert"></p><div class="dialog-footer"><button class="button primary">ثبت در دفتر</button></div></form>`;
  modal.showModal();
  $("#entry").addEventListener("submit",event=>{
    event.preventDefault();
    const cells=Object.fromEntries(new FormData(event.currentTarget));
    const date=latin(cells.A);
    const [,month,day]=date.split("/").map(Number);
    if(!validDate(date)||day>(month<7?31:month<12?30:29)||amountValue(cells,k)==null){
      $("#entry .error").textContent="تاریخ شمسی و مبلغ صحیح ریالی را بررسی کنید.";return;
    }
    cells.A=date;cells.B||=months[month-1];
    const row=item?.row??Math.max(1,...state.rows.filter(r=>r.kind===k).map(r=>r.row))+1;
    const r=mapSource(k,row,cells);
    if(item) state.rows=state.rows.map(x=>x===item?r:x);
    else state.rows=[r,...state.rows];
    state.source||="دفتر ثبت دستی"; modal.close();render();info("ردیف ثبت شد. برای نگهداری، پروژه را ذخیره کنید.");
  });
}
function makeProject(){
  return {version:1,source:state.source,opening:state.opening,records:state.rows.map(r=>({kind:r.kind,row:r.row,raw:r.raw})),asset:state.asset,stock:state.stock};
}
function restore(data){
  if(data?.version!==1||!Array.isArray(data.records)||!data.records.every(r=>Object.hasOwn(headings,r.kind)&&Number.isInteger(r.row)&&r.row>1&&r.raw&&typeof r.raw==="object"))
    throw new Error("فایل پروژه نگین معتبر نیست.");
  const validAsset=a=>a&&typeof a.name==="string"&&Array.isArray(a.rows)&&a.rows.every(r=>r.cells&&Array.isArray(r.errors))?a:null;
  const ids=new Set(data.records.map(r=>r.kind+":"+r.row));
  if(ids.size!==data.records.length)throw new Error("شناسه‌های فایل پروژه یکتا نیستند.");
  state.rows=data.records.map(r=>mapSource(r.kind,r.row,r.raw));
  state.source=String(data.source||"پروژه نگین");
  state.asset=validAsset(data.asset);state.stock=validAsset(data.stock);
  state.opening=Number.isSafeInteger(data.opening)?data.opening:33239205;
}
function demo(){
  const rows=wings.map((w,i)=>mapSource("income",i+2,{A:"1405/01/12",B:"فروردین",C:"1",D:"واحد نمونه",E:`نگین ${w[0]}`,F:w[2],G:String(65000000+i*11000000),H:"فروردین"}));
  rows.push(mapSource("treasury",2,{A:"1405/01/17",B:"فروردین",C:"نگهداری محوطه نمونه",D:"195000000",E:"مشاعات فروردین",F:"abcd"}));
  rows.push(mapSource("petty",2,{A:"1405/02/10",B:"اردیبهشت",C:"تعمیر نمونه",D:"15500000",E:"نگین 1",F:"A",G:"تنخواه"}));
  state.rows=rows;state.asset=null;state.stock=null;state.source="داده ساختگی نمایشی";render();
}
function shareReport(){
  const previous=excelOutput;
  const body=wingReportBody({sharedOnly:true});
  excelOutput=previous;
  const style=document.querySelector("style").textContent;
  const page=`<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>نگین ماهان · گزارش بال</title><style>${style}</style><body class="standalone-report"><main>${body}</main></body></html>`;
  download(new Blob([page],{type:"text/html;charset=utf-8"}),`negin-report-${state.wing.replace("/","-")}.html`);
}

$("#file").addEventListener("change",async event=>{
  const file=event.target.files[0], kind=uploadKind;event.target.value="";
  if(!file)return;
  try{
    if(kind==="project"){
      if(file.size>30*1024*1024)throw new Error("فایل پروژه بیش از حد بزرگ است.");
      restore(JSON.parse(await file.text()));
    }
    else if(kind==="inputs"){state.rows=importedRows(await loadExcel(file,Object.values(sourceNames)));state.source=file.name;}
    else {
      const sheet=kind==="cash"?"موجودی":"انبار";
      const data=(await loadExcel(file,[sheet]))[sheet];
      if(!data?.length)throw new Error(`شیت «${sheet}» در فایل پیدا نشد.`);
      state[kind==="cash"?"asset":"stock"]={name:file.name,rows:data};
    }
    state.page=0;
    if(kind==="inputs"||kind==="project") {state.ledgerWing="";state.ledgerCategory="";}
    render();info("فایل با موفقیت خوانده شد.");
  }catch(error){info(error.message,true);}
});
document.addEventListener("click",event=>{
  const target=event.target.closest("[data-do]");
  if(!target)return;
  const action=target.dataset.do;
  try{
    if(action==="menu")$("#sidebar").classList.toggle("open");
    if(action==="theme")document.documentElement.dataset.theme=document.documentElement.dataset.theme==="dark"?"light":"dark";
    if(action==="ledger")location.hash="ledger";
    if(action==="upload"||action==="project-open"){
      const selected=action==="upload"?target.dataset.kind:"project";
      if((selected==="inputs"||selected==="project")&&state.rows.length&&!confirm("پرونده فعلی جایگزین می‌شود. ادامه می‌دهید؟"))return;
      uploadKind=selected;$("#file").accept=selected==="project"?".json":".xlsx,.xlsm";$("#file").click();
    }
    if(action==="demo"&&(!state.rows.length||confirm("داده نمایشی جایگزین پرونده فعلی شود؟")))demo();
    if(action==="raw")exportInput();
    if(action==="export"&&excelOutput.length) download(workbook(excelOutput),`negin-${state.view}.xlsx`);
    if(action==="project-save")download(new Blob([JSON.stringify(makeProject())],{type:"application/json"}),"negin-project.json");
    if(action==="share")shareReport();
    if(action==="print")window.print();
    if(action==="new")showEntry();
    if(action==="edit")showEntry(lookup(state.kind,Number(target.dataset.row)));
    if(action==="close")$("#dialog").close();
    if(action==="clear-filters"){Object.assign(state,{month:"",ledgerWing:"",ledgerCategory:"",query:"",page:0});render();}
    if(action==="prev"||action==="next"){state.page+=action==="next"?1:-1;render();}
  }catch(error){info(error.message,true);}
});
document.addEventListener("change",event=>{
  const fieldKey=event.target.dataset.filter;
  if(fieldKey){
    state[fieldKey]=event.target.value;
    if(fieldKey==="kind"){state.ledgerWing="";state.ledgerCategory="";}
    state.page=0;render();
  }
  if(event.target.id==="opening"){
    const raw=latin(event.target.value).replace(/[٬,]/g,"");
    if(/^-?\d+$/.test(raw)&&Number.isSafeInteger(Number(raw))){state.opening=Number(raw);render();}
    else info("مانده افتتاحیه باید عدد صحیح ریالی باشد.",true);
  }
});
document.addEventListener("input",event=>{
  if(event.target.id!=="query") return;
  const end=event.target.selectionStart;
  state.query=event.target.value;state.page=0;render();
  $("#query").focus();$("#query").setSelectionRange(end,end);
});
window.addEventListener("hashchange",navigate);
navigate();
