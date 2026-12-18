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

// Google Calendar's template URL does not guarantee a reminder. Offer a portable calendar file with explicit alarms.
type ReminderEntry={kind:'task';title:string;deadline?:string|null}|{kind:'event';title:string;start?:string|null;end?:string|null;location?:string|null};
const icsText=(v:string)=>v.replaceAll('\\','\\\\').replace(/\r\n|\r|\n/g,'\\n').replaceAll(';','\\;').replaceAll(',','\\,');
function foldIcs(line:string){const encoder=new TextEncoder();let out='',part='',size=0;for(const char of line){const n=encoder.encode(char).length;if(size+n>75){out+=part+'\r\n';part=' ';size=1}part+=char;size+=n}return out+part}
export function reminderCalendarFile(entry:ReminderEntry,uid:string,now=new Date()):string|null{
 if(!entry.title.trim()||!/^[a-zA-Z0-9-]{1,100}$/.test(uid))return null;
 const end=instant(entry.kind==='task'?entry.deadline:entry.end);
 const start=entry.kind==='task'&&end?new Date(end.getTime()-15*60000):entry.kind==='event'?instant(entry.start):null;
 if(!start||!end||end<=start)return null;
 const anchor=entry.kind==='task'?end:start;
 const title=entry.kind==='task'?'Görev: '+entry.title.trim():entry.title.trim();
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Turkish Tech Community//Calendar//TR','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+uid+'@ttc-calendar','DTSTAMP:'+compact(now),'DTSTART:'+compact(start),'DTEND:'+compact(end),'SUMMARY:'+icsText(title)];
 if(entry.kind==='event'&&entry.location?.trim())lines.push('LOCATION:'+icsText(entry.location.trim()));
 for(const minutes of [60,30]){const alarm=new Date(anchor.getTime()-minutes*60000);if(alarm>now)lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER;VALUE=DATE-TIME:'+compact(alarm),'DESCRIPTION:'+icsText(title+' · '+minutes+' dakika kaldı'),'END:VALARM')}
 lines.push('END:VEVENT','END:VCALENDAR');return lines.map(foldIcs).join('\r\n')+'\r\n';
}
