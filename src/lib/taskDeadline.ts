// datetime-local does not accept a database ISO timestamp with an offset.
export function deadlineToInput(value?:string|null):string {
 if(!value)return '';
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))return '';
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
 const get=(type:string)=>parts.find(p=>p.type===type)?.value??'';
 return get('year')+'-'+get('month')+'-'+get('day')+'T'+get('hour')+':'+get('minute');
}
export function deadlineForSave(input:string|undefined|null,original?:string|null):string|null {
 // Preserve original offset, seconds and precision unless the user changes the field.
 if(original&&input===deadlineToInput(original))return original;
 if(!input)return null;
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input))throw new Error('Geçerli bir son tarih girin.');
 // Istanbul is UTC+03 for contemporary task dates.
 const date=new Date(input+':00+03:00');
 if(!Number.isFinite(date.getTime())||deadlineToInput(date.toISOString())!==input)throw new Error('Geçerli bir İstanbul saati girin.');
 return date.toISOString();
}
