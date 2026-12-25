function analyticsData(rows,month,building) {
  const project=dashboard(rows);
  const selectedWings=wings.filter(wing=>!building||wing.startsWith(building+"/"));
  const groups=new Map();
  const heat=[];
  const ranked=[];
  for(const wing of selectedWings){
    const report=wingReport(rows,wing);
    const income=report.income.filter(r=>!month||(r.reportMonth||r.month)===month);
    const costs=report.costs.filter(r=>!month||(r.reportMonth||r.month)===month);
    const revenue=round(sumBy(income,"share")), expense=round(sumBy(costs,"share"));
    ranked.push({wing,revenue,expense,net:round(revenue-expense)});
    for(const entry of costs) groups.set(entry.group,(groups.get(entry.group)||0)+entry.share);
    heat.push({wing,values:months.map(m=>round(sumBy(report.income.filter(r=>r.group==="شارژ"&&r.reportMonth===m),"share")))});
  }
  const categories=[...groups].map(([label,value])=>({label,value:round(value)})).sort((a,b)=>Math.abs(b.value)-Math.abs(a.value));
  let net=0;
  const timeline=project.months.map(p=>({...p,net:net+=p.income-p.expenses}));
  const petty=pettyReport(rows).map(p=>({...p,closing:p.closing+state.opening-33239205}));
  return {ranked:ranked.sort((a,b)=>b.net-a.net),heat,categories,timeline,petty};
}

function analyticPanel(heading,description,chart,headers,rows) {
  return panel(heading,`<div class="panel-pad">${chart}</div><details class="analytic-data"><summary>جدول ارقام (ریال)</summary>${table(headers,rows)}</details>`,description);
}

function trendChart(items,fields,selected) {
  const values=items.flatMap(item=>fields.map(field=>item[field.key]));
  const ceil=Math.max(0,...values), floor=Math.min(0,...values), span=ceil-floor||1;
  const baseline=100*ceil/span;
  const axis=ceil===floor?[0]:[ceil,(ceil+floor)/2,floor];
  return `<div class="analytics-legend">${fields.map(f=>`<span><i class="swatch ${f.tone}"></i>${f.label}</span>`).join("")}</div>
    <div class="trend-frame" role="img" aria-label="نمودار مقادیر ماهانه به میلیون ریال">
    <div class="trend-scale" aria-hidden="true">${axis.map(v=>`<bdi style="top:${100*(ceil-v)/span}%">${n(v/1000000)}</bdi>`).join("")}</div>
    <div class="analytics-trend">
    ${items.map(item=>`<div class="trend-slot ${item.label===selected?"is-selected":""}" title="${esc(item.label+" · "+fields.map(f=>f.label+" "+n(item[f.key])).join(" · "))}">
      <div class="trend-grid"><span class="trend-baseline" style="top:${baseline}%"></span>
      ${fields.map((f,i)=>{
        const value=item[f.key],height=100*Math.abs(value)/span;
        const top=value>=0?baseline-height:baseline;
        return value?`<i class="trend-bar ${f.tone}" style="top:${top}%;height:${height}%;inset-inline-start:${fields.length===1?32:17+i*34}%"></i>`:"";
      }).join("")}</div><small>${item.label}</small></div>`).join("")}</div></div><div class="trend-unit">مقیاس محور به میلیون ریال</div>`;
}

function rankChart(items,label) {
  const max=Math.max(1,...items.map(r=>Math.abs(r.net)));
  return `<div class="ranking" role="img" aria-label="${label}">${items.map(row=>{
    const width=50*Math.abs(row.net)/max;
    return `<div class="rank-row"><bdi dir="ltr">${row.wing}</bdi><div class="rank-track"><i class="${row.net<0?"negative":"positive"}" style="width:${width}%;${row.net<0?"left":"right"}:50%"></i></div><bdi>${n(row.net)}</bdi></div>`;
  }).join("")}</div>`;
}

function costChart(items) {
  const gross=items.reduce((sum,r)=>sum+Math.abs(r.value),0);
  if(!gross)return empty();
  const palette=["#12876d","#d39b43","#567ed5","#9f65aa","#3a99a6","#b74972"];
  let offset=0;
  const blocks=items.map((r,i)=>{
    const color=palette[i%palette.length], part=100*Math.abs(r.value)/gross;
    const fill=`${color} ${offset}% ${offset+part}%`;
    offset+=part;
    return {...r,color,fill,part};
  });
  return `<div class="composition"><div class="donut" role="img" aria-label="ترکیب هزینه‌ها بر حسب قدر مطلق" style="background:conic-gradient(${blocks.map(r=>r.fill).join(",")})"><div><small>خالص سهم هزینه</small><strong>${n(round(sumBy(items,"value")))}</strong></div></div>
    <div class="cost-key">${blocks.map(r=>`<div><span><i style="background:${r.color}"></i>${esc(r.label)}</span><bdi>${n(r.value)}</bdi>
      <small>${n(r.part)}٪</small></div>`).join("")}</div></div>`;
}

function heatChart(rows,selected) {
  const max=Math.max(1,...rows.flatMap(r=>r.values.map(Math.abs)));
  return `<div class="table-wrap"><table class="heat-map"><thead><tr><th>بال</th>${months.map(m=>`<th ${m===selected?'class="heat-active"':""}>${m}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(r=>`<tr><th><bdi dir="ltr">${r.wing}</bdi></th>${r.values.map((v,i)=>`<td class="${months[i]===selected?"heat-active":""}" style="--level:${Math.abs(v)/max};--heat:${v<0?"203,112,65":"27,160,119"}" title="${months[i]} · ${n(v)} ریال" aria-label="${months[i]}، ${n(v)} ریال">${v?n(v/1000000):"—"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function analyticsPage(){
  const {ranked,heat,categories,timeline,petty}=analyticsData(state.rows,state.month,state.analysisBuilding);
  const month=state.month;
  const period=month||"کل سال";
  const scope=state.analysisBuilding?`نگین ${n(state.analysisBuilding)}`:"هر ۱۲ بال";
  const totals=[sumBy(ranked,"revenue"),sumBy(ranked,"expense"),sumBy(ranked,"net")];
  const negative=ranked.filter(r=>r.net<0).length;
  if(!state.rows.length) return title("تحلیل مالی","روندها، ترکیب هزینه‌ها و مقایسه بال‌ها")
    +notice('برای ساخت نمودارها، از «ورود اکسل» بالای صفحه استفاده کنید یا نمونه نمایشی را باز کنید.')
    +button("نمونه نمایشی","demo");
  return `<article class="analytics-page">`
    +title("تحلیل مالی نگین ماهان","سال ۱۴۰۵ · مبلغ‌ها به ریال، مگر در جاهایی که واحد دیگری نوشته شده است")
    +tools(monthField()+field("analysisBuilding","دامنه بال‌ها",[["","همه نگین‌ها"],...["1","2","3"].map(x=>[x,`نگین ${n(x)}`])],state.analysisBuilding))
    +metrics([["درآمد گزارش بال‌ها",round(totals[0])],["سهم هزینه بال‌ها",round(totals[1])],["خالص گزارش بال‌ها",round(totals[2])],["بال با خالص منفی",negative,"بال"]])
    +notice(`شاخص‌های بالا و دو نمودار مقایسه بال و ترکیب هزینه برای ${scope} و ${period} هستند. نمودارهای روند، از دفتر کل مجتمع برای همه ماه‌ها استفاده می‌کنند و ستون ماه انتخابی را علامت می‌زنند.`)
    +`<div class="analytics-grid">`
    +analyticPanel("دریافت و هزینه ماهانه","بر مبنای تاریخ ثبت در دفتر مجتمع",trendChart(timeline,[{key:"income",label:"دریافت",tone:"mint"},{key:"expenses",label:"هزینه",tone:"gold"}],month),
      ["ماه","دریافت","هزینه","خالص ماه"],timeline.map(r=>[r.label,r.income,r.expenses,r.income-r.expenses]))
    +analyticPanel("خالص تجمعی گردش","دریافت منهای هزینه از ابتدای سال، بدون اضافه کردن مانده افتتاحیه",trendChart(timeline,[{key:"net",label:"خالص تجمعی",tone:"blue"}],month),
      ["ماه","خالص تجمعی"],timeline.map(r=>[r.label,r.net]))
    +analyticPanel("مقایسه خالص بال‌ها",`${scope} · ${period} · سبز مازاد و نارنجی کسری`,rankChart(ranked,"رتبه بال‌ها بر اساس خالص دوره"),
      ["بال","درآمد با افتتاحیه در بازه","سهم هزینه","خالص"],ranked.map(r=>[r.wing,r.revenue,r.expense,r.net]))
    +analyticPanel("ترکیب سهم هزینه‌ها",`${scope} · ${period} · درصدها از قدر مطلق دسته‌ها محاسبه شده‌اند`,costChart(categories),
      ["دسته هزینه","سهم هزینه"],categories.map(r=>[r.label,r.value]))
    +`</div>`
    +analyticPanel("نقشه وصول شارژ",`${scope} · هر خانه مبلغ وصول‌شده در ماه شارژ، به میلیون ریال`,heatChart(heat,month),
      ["بال",...months],heat.map(r=>[r.wing,...r.values]))
    +analyticPanel("مانده پایان ماه تنخواه","گردش سالانه صندوق تنخواه با افتتاحیه تنظیم‌شده در تب تنخواه",trendChart(petty,[{key:"closing",label:"مانده پایان ماه",tone:"purple"}],month),
      ["ماه","دریافت","پرداخت","مانده پایان"],petty.map(r=>[r.label,r.received,r.paid,r.closing]))
    +`</article>`;
}
