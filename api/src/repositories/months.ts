export interface Month { name: string; income: number; rate: number; expenses: number[] }
const months: Month[] = [{name:'Diciembre 2026',income:6560000,rate:1640,expenses:[2400000,2200000,90000,700000,1500000,850000,26000]},{name:'Enero 2027',income:6560000,rate:1640,expenses:[2700000,2100000,80000,0,400000,850000,0]},{name:'Febrero 2027',income:6560000,rate:1640,expenses:[2700000,1900000,80000,0,300000,850000,0]},{name:'Marzo 2027',income:6560000,rate:1640,expenses:[2700000,650000,80000,0,200000,850000,0]}]

export function getMonths(): Month[] { return months.map(m => ({ ...m, expenses: [...m.expenses] })); }
