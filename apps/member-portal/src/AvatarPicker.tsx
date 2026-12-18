import {client} from './client';
import {ProfilePhotoPicker} from '../../../src/components/ProfilePhotoPicker';
export function AvatarPicker({current,onSaved}:{current?:string|null;onSaved:()=>void}){
 return <ProfilePhotoPicker client={client} current={current} name="Üye" onSaved={()=>onSaved()}/>;
}
