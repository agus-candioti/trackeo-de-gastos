// Run without arguments first (read-only), then with --apply. Keep a backup.
const {google}=require('googleapis');
const fs=require('fs');
const path=require('path');
const local=path.join(__dirname,'local.settings.json');
if(fs.existsSync(local)){
  const settings=JSON.parse(fs.readFileSync(local,'utf8')).Values??{};
  for(const [k,v] of Object.entries(settings))if(!process.env[k]&&typeof v==='string')process.env[k]=v;
}
const extensions={
  income:{offset:5,fields:['profile_id','salary_ars','created_by','updated_by']},
  expenses:{offset:12,fields:['profile_id','created_by','updated_by']},
  recurring_expenses:{offset:10,fields:['profile_id','created_by','updated_by']},
  installments:{offset:9,fields:['profile_id','created_by','updated_by']},
  reimbursements:{offset:9,fields:['profile_id','created_by','updated_by']}
};
const newTabs={
  savings_goals:['id','name','currency','target','created_by','updated_by'],
  shared_ledger:['id','payment_month','date','description','amount','currency','kind','goal_id','paid_by','notes','created_by','updated_by']
};
const col=n=>String.fromCharCode(65+n);
(async()=>{
  const spreadsheetId=process.env.GOOGLE_SPREADSHEET_ID;
  if(!spreadsheetId)throw Error('Falta GOOGLE_SPREADSHEET_ID');
  const auth=new google.auth.GoogleAuth({scopes:['https://www.googleapis.com/auth/spreadsheets'],...(process.env.GOOGLE_CREDENTIALS_JSON?{credentials:JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON)}:{})});
  const sheets=google.sheets({version:'v4',auth});
  const meta=(await sheets.spreadsheets.get({spreadsheetId,fields:'sheets(properties(sheetId,title,gridProperties(columnCount)))'})).data.sheets??[];
  const byName=new Map(meta.map(s=>[s.properties.title,s.properties]));
  const data=[],requests=[];
  for(const [name,{offset,fields}] of Object.entries(extensions)){
    const sheet=byName.get(name);if(!sheet)throw Error('Falta pestaña existente: '+name);
    const end=col(offset+fields.length-1);
    // Only read existing columns so sheets with a smaller allocated grid also work.
    const actualEnd=col(Math.min(offset+fields.length,sheet.gridProperties.columnCount)-1);
    const rows=(await sheets.spreadsheets.values.get({spreadsheetId,range:`${name}!A1:${actualEnd}`,valueRenderOption:'UNFORMATTED_VALUE'})).data.values??[];
    const header=rows[0]??[];
    if(String(header[0]).toLowerCase()!=='id'||header.slice(0,offset).length!==offset||header.slice(0,offset).some(v=>!v))throw Error('Encabezados originales inesperados: '+name);
    fields.forEach((f,i)=>{if(header[offset+i]&&header[offset+i]!==f)throw Error('Columna ocupada: '+name+' '+col(offset+i));});
    for(const r of rows.slice(1)){
      if(r[offset]&&!['agustin','pauli'].includes(r[offset]))throw Error('Perfil desconocido en '+name);
      if(!r[offset]&&r.slice(offset+1).some(v=>v!==''&&v!=null))throw Error('Datos sin perfil en columnas nuevas de '+name);
    }
    if(sheet.gridProperties.columnCount<offset+fields.length)requests.push({appendDimension:{sheetId:sheet.sheetId,dimension:'COLUMNS',length:offset+fields.length-sheet.gridProperties.columnCount}});
    if(fields.some((f,i)=>header[offset+i]!==f))data.push({range:`${name}!${col(offset)}1:${end}1`,values:[fields]});
    let legacy=0;
    for(let i=1;i<rows.length;i++)if(rows[i][0]&&!rows[i][offset]){data.push({range:`${name}!${col(offset)}${i+1}`,values:[['agustin']]});legacy++;}
    console.log(name+': '+legacy+' filas históricas para Agustín');
  }
  for(const [name,fields] of Object.entries(newTabs)){
    if(!byName.has(name)){requests.push({addSheet:{properties:{title:name}}});data.push({range:`${name}!A1:${col(fields.length-1)}1`,values:[fields]});}
    else{
      const r=(await sheets.spreadsheets.values.get({spreadsheetId,range:`${name}!A1:${col(fields.length-1)}`,valueRenderOption:'UNFORMATTED_VALUE'})).data.values??[];
      if(!r.length)data.push({range:`${name}!A1:${col(fields.length-1)}1`,values:[fields]});
      else if(fields.some((f,i)=>r[0]?.[i]!==f))throw Error('Esquema inesperado en '+name);
    }
  }
  console.log(requests.length+' cambios de estructura, '+data.length+' rangos a actualizar.');
  if(!process.argv.includes('--apply')){console.log('Simulación: no se modificó la planilla.');return;}
  if(requests.length)await sheets.spreadsheets.batchUpdate({spreadsheetId,requestBody:{requests}});
  if(data.length)await sheets.spreadsheets.values.batchUpdate({spreadsheetId,requestBody:{valueInputOption:'RAW',data}});
  console.log('Migración terminada. Ejecutá otra vez sin --apply para comprobar que no quedan cambios.');
})().catch(e=>{console.error('Migración detenida:',e.message);process.exitCode=1});
