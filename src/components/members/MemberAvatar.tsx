import {StoredPhoto} from '../StoredPhoto';
import {memberInitials} from '../../lib/memberInitials';
export function MemberAvatar({name,avatar,className='',label}:{name:string;avatar?:string|null;className?:string;label?:string}){
 const photo=avatar?.trim();
 return <span role="img" aria-label={label??name} className={'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-coal-700 font-semibold text-silver-100 '+className}>
  <span aria-hidden="true">{memberInitials(name)}</span>
  {photo&&<StoredPhoto key={photo} src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" onError={e=>{e.currentTarget.style.display='none'}}/>}
 </span>;
}
