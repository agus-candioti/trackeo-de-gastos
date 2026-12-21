import { useEffect, useState } from 'react'
import { apiRequest, profileUrl, profileNames, type Profile } from '../services/api'
const input='block w-full bg-slate-900 border border-slate-700 rounded-lg p-3 mt-2'
export default function SettingsManager({month,profile,sharedRate,onChange}:{month:string;profile:Profile;sharedRate:number;onChange:()=>void}){
 const [salary,setSalary]=useState('0'),[salaryArs,setSalaryArs]=useState('0'),[rate,setRate]=useState(''),[locked,setLocked]=useState(true),[busy,setBusy]=useState(true),[message,setMessage]=useState('')
 const url=profileUrl('/api/settings',profile)
 useEffect(()=>{const c=new AbortController()
 apiRequest<{rows:(string|number)[][]}>(url,{signal:c.signal}).then(({rows})=>{
   if(c.signal.aborted)return
   const base=rows.filter(r=>String(r[1])<=month).sort((a,b)=>String(a[1]).localeCompare(String(b[1]))).at(-1)
   setSalary(String(base?.[2]||0));setSalaryArs(String(base?.[6]||0));setRate(String(sharedRate||''));setLocked(rows.some(r=>r[4]==='actual'&&String(r[1])>=month))
 }).catch(e=>{if(!c.signal.aborted)setMessage(String(e))}).finally(()=>{if(!c.signal.aborted)setBusy(false)})
 return()=>c.abort()},[month,url,sharedRate])
 const save=async()=>{setBusy(true);setMessage('');try{await apiRequest(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({month,salary:Number(salary),salaryArs:Number(salaryArs),rate:Number(rate)})});setMessage('Configuración guardada');onChange()}catch(e){setMessage(String(e))}finally{setBusy(false)}}
 return <section className="panel max-w-2xl"><h2 className="font-semibold text-lg">Ingresos de {profileNames[profile]} · {month}</h2><p className="text-sm text-slate-400 mt-2">Los ingresos se mantienen hasta el próximo mes configurado. Podés ingresar pesos, dólares o ambos.</p><form className="space-y-4 mt-6" onSubmit={e=>{e.preventDefault();void save()}}><label className="block">Sueldo mensual (ARS)<input className={input} type="number" min="0" step="0.01" required value={salaryArs} disabled={locked||busy} onChange={e=>setSalaryArs(e.target.value)}/></label><label className="block">Sueldo mensual (USD)<input className={input} type="number" min="0" step="0.01" required value={salary} disabled={locked||busy} onChange={e=>setSalary(e.target.value)}/></label><label className="block">AstroPay · Cotización compartida (ARS/USD)<input className={input} type="number" min="0.01" step="0.01" required value={rate} disabled={profile==='pauli'||locked||busy} onChange={e=>setRate(e.target.value)}/></label>{profile==='pauli'&&<p className="text-xs text-slate-400">Se edita desde la configuración de Agustín y se usa para ambos perfiles.</p>}<button className="bg-teal-700 rounded-lg px-4 py-2 disabled:opacity-40" disabled={locked||busy}>Guardar</button></form>{locked&&!busy&&<p className="text-slate-400 mt-4">Mes histórico protegido o configuración no disponible.</p>}{message&&<p role="status" className="mt-4">{message}</p>}</section>
}
