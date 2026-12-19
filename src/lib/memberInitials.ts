/** Initials are derived from the member's name, never stored as a photo URL. */
export function memberInitials(name?:string|null):string {
 const parts=(name??'').trim().split(/\s+/).filter(Boolean);
 return parts.slice(0,2).map(part=>Array.from(part)[0]??'').join('').toLocaleUpperCase('tr-TR')||'?';
}
