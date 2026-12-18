const DAY=/^\d{4}-\d{2}-\d{2}$/;
const TZ='Europe/Istanbul';
function dateOnly(s:string){if(!DAY.test(s))return null;const x=new Date(s+'T00:00:00Z');return Number.isFinite(x.getTime())&&x.toISOString().slice(0,10)===s?x:null}
function instant(s:string|null|undefined){if(!s||!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2}|[+-]\d{4})$/i.test(s))return null;const x=new Date(s);return Number.isFinite(x.getTime())?x:null}
function compact(x:Date){return x.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')}
function build(title:string,dates:string,location?:string|null){if(!title.trim())return null;const u=new URL('https://calendar.google.com/calendar/render');u.searchParams.set('action','TEMPLATE');u.searchParams.set('text',title.trim());u.searchParams.set('dates',dates);u.searchParams.set('ctz',TZ);if(location?.trim())u.searchParams.set('location',location.trim());return u.toString()}
export function taskCalendarUrl(title:string,deadline?:string|null){
 if(!deadline)return null;const day=dateOnly(deadline);if(day){const next=new Date(day.getTime()+86400000);return build('Görev: '+title,day.toISOString().slice(0,10).replace(/-/g,'')+'/'+next.toISOString().slice(0,10).replace(/-/g,''))}
 const end=instant(deadline);if(!end)return null;return build('Görev: '+title,compact(new Date(end.getTime()-15*60000))+'/'+compact(end));
}
export function eventCalendarUrl(title:string,start?:string|null,end?:string|null,location?:string|null){const a=instant(start),b=instant(end);if(!a||!b||b<=a)return null;return build(title,compact(a)+'/'+compact(b),location)}
