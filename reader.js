function excelFiles(bytes) {
  const view=new DataView(bytes);
  const text=new TextDecoder();
  const fail=()=>new Error("ساختار فایل اکسل خواندنی نیست. فایل XLSX یا XLSM معتبر انتخاب کنید.");
  let end=bytes.byteLength-22;
  while(end>=Math.max(0,bytes.byteLength-65557)&&view.getUint32(end,true)!==0x06054b50) end--;
  if(end<Math.max(0,bytes.byteLength-65557)) throw fail();
  const count=view.getUint16(end+10,true);
  let position=view.getUint32(end+16,true);
  const entries=new Map();
  for(let i=0;i<count;i++){
    if(position+46>bytes.byteLength||view.getUint32(position,true)!==0x02014b50) throw fail();
    const length=view.getUint16(position+28,true);
    const name=text.decode(new Uint8Array(bytes,position+46,length));
    entries.set(name,{method:view.getUint16(position+10,true),size:view.getUint32(position+24,true),
      length:view.getUint32(position+20,true),offset:view.getUint32(position+42,true)});
    position+=46+length+view.getUint16(position+30,true)+view.getUint16(position+32,true);
  }
  return async name=>{
    const entry=entries.get(name);
    if(!entry) return null;
    const {size,method,length,offset}=entry;
    if(size>24*1024*1024||offset+30>bytes.byteLength||view.getUint32(offset,true)!==0x04034b50) throw fail();
    const start=offset+30+view.getUint16(offset+26,true)+view.getUint16(offset+28,true);
    if(start+length>bytes.byteLength) throw fail();
    const raw=new Uint8Array(bytes,start,length);
    if(method===0){if(length!==size) throw fail();return text.decode(raw);}
    if(method!==8) throw fail();
    const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const output=new Uint8Array(size);
    let cursor=0;
    try {
      for(;;){
        const {done,value}=await reader.read();
        if(done) break;
        if(cursor+value.length>size) throw fail();
        output.set(value,cursor);cursor+=value.length;
      }
    } finally {await reader.cancel();}
    if(cursor!==size) throw fail();
    return text.decode(output);
  };
}

const xmlNodes=(document,name)=>[...document.getElementsByTagNameNS("*",name)];
function excelColumn(index) {
  let name="";
  for(let n=index+1;n>0;n=Math.floor((n-1)/26)) name=String.fromCharCode(65+(n-1)%26)+name;
  return name;
}
async function loadExcel(file,wanted) {
  if(!file.size||file.size>30*1024*1024) throw new Error("حجم فایل باید کمتر از ۳۰ مگابایت باشد.");
  const entry=excelFiles(await file.arrayBuffer());
  const parse=async path=>{
    const xml=await entry(path);
    if(!xml)return null;
    const document=new DOMParser().parseFromString(xml,"application/xml");
    if(document.querySelector("parsererror")) throw new Error("یکی از بخش‌های XML فایل خواندنی نیست.");
    return document;
  };
  const book=await parse("xl/workbook.xml");
  const links=await parse("xl/_rels/workbook.xml.rels");
  if(!book||!links)throw new Error("دفتر اکسل پیدا نشد.");
  const map=new Map(xmlNodes(links,"Relationship").map(el=>[el.getAttribute("Id"),el.getAttribute("Target")]));
  const strings=await parse("xl/sharedStrings.xml");
  const shared=strings?xmlNodes(strings,"si").map(el=>xmlNodes(el,"t").map(t=>t.textContent).join("")):[];
  const sheets={};
  for(const sheet of xmlNodes(book,"sheet")){
    const name=normalize(sheet.getAttribute("name"));
    if(!wanted.includes(name)) continue;
    const id=sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id")||sheet.getAttribute("r:id");
    const target=map.get(id);
    if(!target) continue;
    const document=await parse(target.startsWith("/")?target.slice(1):`xl/${target}`);
    if(!document) continue;
    sheets[name]=xmlNodes(document,"row").map(row=>{
      const cells={};
      const errors=[];
      let cursor=0;
      for(const cell of xmlNodes(row,"c")){
        const explicit=cell.getAttribute("r")?.replace(/[0-9]/g,"");
        const column=explicit||excelColumn(cursor);
        cursor=[...column].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
        const type=cell.getAttribute("t"),value=xmlNodes(cell,"v")[0]?.textContent;
        if(type==="e") errors.push(column);
        const stored=type==="s"?shared[Number(value)]:type==="inlineStr"?xmlNodes(cell,"t").map(x=>x.textContent).join(""):value;
        if(stored!=null&&stored!=="") cells[column]=stored;
      }
      return {row:Number(row.getAttribute("r")),cells,errors};
    }).filter(row=>Object.keys(row.cells).length);
  }
  return sheets;
}
