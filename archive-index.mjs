import {readdir,writeFile} from "node:fs/promises";
import {archiveItems} from "./archive-dates.mjs";

const archive=new URL("./archive/",import.meta.url);
const files=await readdir(archive,{withFileTypes:true});
const items=archiveItems(files.filter(f=>f.isFile())).map(({name,date})=>({name,date}));
await writeFile(new URL("index.json",archive),JSON.stringify({files:items},null,2)+"\n","utf8");
console.log(`${items.length} dated XLSX file(s) listed.`);
