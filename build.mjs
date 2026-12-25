import {readFile,writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";

const root=new URL("../",import.meta.url);
const read=file=>readFile(new URL(file,root),"utf8");
const archive=process.argv[2];
if(!archive) throw new Error("Provide the @fontsource-variable/vazirmatn tarball path.");
const extract=name=>execFileSync("tar",["-xOzf",archive,`package/${name}`],{maxBuffer:1024*1024});
const fontStyles=extract("index.css").toString().replace(/url\(\.\/(files\/[^)]+)\)/g,
  (_,file)=>`url(data:font/woff2;base64,${extract(file).toString("base64")})`)
  .replace(/Vazirmatn Variable/g,"Vazirmatn");
const [template,base,theme,finance,xlsx,reader,analytics,app]=await Promise.all([
  "static-web/template.html","public/style.css","static-web/style.css",
  "app/finance.mjs","public/xlsx.mjs","static-web/reader.js","static-web/analytics.js","static-web/app.js"
].map(read));
const script=[finance,xlsx,reader,analytics,app].map(source=>source.replace(/^export /gm,"")).join("\n");
if(/<\/script/i.test(script))throw new Error("Unexpected closing script tag in bundle.");
const license=extract("LICENSE").toString().replace(/--/g,"—");
const output=template.replace("/* STYLES */",()=>fontStyles+"\n"+base+"\n"+theme)
  .replace("/* SCRIPT */",()=>script).replace("</head>",()=>`<!-- Vazirmatn license\n${license}\n-->\n</head>`);
await writeFile(new URL("static-web/index.html",root),output,"utf8");
