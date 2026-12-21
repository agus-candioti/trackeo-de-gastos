export type Profile = 'agustin' | 'pauli'
export type Scope = Profile | 'household'
export const profileNames:Record<Scope,string>={agustin:'Agustín',pauli:'Pauli',household:'Nosotros'}
export interface Month { key:string;name:string;income:number;rate:number;expenses:number[];total:number;available:number;status:string;savings:number;fromSavings:number;incomeConfigured:boolean;breakdown?:{agustin:Month;pauli:Month} }
export function profileUrl(url:string,profile:Scope){return url+(url.includes('?')?'&':'?')+'profile='+encodeURIComponent(profile)}
export async function apiRequest<T>(url:string,init?:RequestInit):Promise<T>{
  const response=await fetch(url,init)
  if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error??`HTTP ${response.status}`)}
  if(response.status===204)return undefined as T
  return response.json()
}
export async function getDashboard(profile:Scope,signal?:AbortSignal):Promise<Month[]>{
  const data=await apiRequest<{months:Month[]}>(profileUrl('/api/dashboard',profile),{signal})
  if(!Array.isArray(data.months)||!data.months.length)throw new Error('La API no devolvió meses')
  return data.months
}
