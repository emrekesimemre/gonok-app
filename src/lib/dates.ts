export function todayIstanbul() { return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); }
export function weekFor(date = todayIstanbul()) {
  const d=new Date(date+'T00:00:00Z'); if (Number.isNaN(d.valueOf())) throw new Error('Geçersiz tarih');
  const day=d.getUTCDay()||7; d.setUTCDate(d.getUTCDate()-day+1); const start=d.toISOString().slice(0,10);
  const end=new Date(d); end.setUTCDate(end.getUTCDate()+6);
  const thursday=new Date(d); thursday.setUTCDate(thursday.getUTCDate()+3); const year=thursday.getUTCFullYear();
  const week=Math.ceil((((thursday.valueOf()-Date.UTC(year,0,1))/86400000)+1)/7);
  const fmt=new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  return {weekKey:`${year}-W${String(week).padStart(2,'0')}`,startDate:start,endDate:end.toISOString().slice(0,10),title:`${fmt.format(d)} – ${fmt.format(end)}`};
}
