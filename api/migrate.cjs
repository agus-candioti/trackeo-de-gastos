const {google}=require('googleapis');
const fs=require('fs');
const data=require('./migration-data.json');
const settings=JSON.parse(fs.readFileSync('./local.settings.json','utf8')).Values;
for(const [k,v] of Object.entries(settings)) if(!process.env[k]) process.env[k]=v;
(async()=>{
 const sheets=google.sheets({version:'v4',auth:new google.auth.GoogleAuth({scopes:['https://www.googleapis.com/auth/spreadsheets']})});
 const spreadsheetId=process.env.GOOGLE_SPREADSHEET_ID;
 const names=Object.keys(data);
 const existing=await sheets.spreadsheets.values.batchGet({spreadsheetId,ranges:names.map(n=>`${n}!A2:Z`)});
 if(existing.data.valueRanges.some(r=>r.values?.length)) throw Error('Hay datos existentes. Se cancela para evitar duplicados.');
 await sheets.spreadsheets.values.batchUpdate({spreadsheetId,requestBody:{valueInputOption:'RAW',data:names.filter(n=>data[n].length).map(n=>({range:`${n}!A2`,values:data[n]}))}});
 const check=await sheets.spreadsheets.values.batchGet({spreadsheetId,ranges:names.map(n=>`${n}!A2:A`)});
 check.data.valueRanges.forEach((r,i)=>{const count=r.values?.length||0;if(count!==data[names[i]].length)throw Error('Conteo incorrecto: '+names[i]);console.log(names[i],count)});
})().catch(e=>{console.error(e.message);process.exitCode=1});
