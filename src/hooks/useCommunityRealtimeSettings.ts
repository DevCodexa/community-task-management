import {useEffect,useId,useState} from 'react'
import {supabase} from '../lib/supabase'
import {useUserProfile} from '../context/UserProfileContext'
import {defaultCommunitySettings,getCommunitySettings,getMenuItems,type CommunitySettings,type MenuItem} from '../lib/supabaseCommunitySettings'
type State={settings:CommunitySettings;menuItems:MenuItem[]}
const initial:State={settings:defaultCommunitySettings,menuItems:[]}
export const useCommunityRealtimeSettings=()=>{
 const {user,profile,isLoading}=useUserProfile()
 const [state,setState]=useState<State>(initial)
 const channelName='community-settings-'+useId()
 const identity=user?.id,memberId=profile?.id
 useEffect(()=>{
  if(isLoading||!identity||!memberId)return
  let active=true,sequence=0
  const refresh=()=>{
   const request=++sequence
   void Promise.all([getCommunitySettings(),getMenuItems()]).then(([settings,menuItems])=>{
    if(active&&request===sequence)setState({settings,menuItems})
   }).catch(()=>{/* retain last successful configuration */})
  }
  refresh()
  window.addEventListener('community-settings-changed',refresh)
  window.addEventListener('focus',refresh)
  const onVisible=()=>{if(document.visibilityState==='visible')refresh()}
  document.addEventListener('visibilitychange',onVisible)
  const timer=window.setInterval(onVisible,15000)
  let channel:ReturnType<typeof supabase.channel>|null=null
  try{
   channel=supabase.channel(channelName)
    .on('postgres_changes',{event:'*',schema:'public',table:'community_settings'},refresh)
    .on('postgres_changes',{event:'*',schema:'public',table:'menu_items'},refresh)
    .subscribe()
  }catch{/* polling remains available */}
  return()=>{active=false;window.clearInterval(timer);window.removeEventListener('community-settings-changed',refresh);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',onVisible);if(channel)void supabase.removeChannel(channel)}
 },[channelName,identity,memberId,isLoading])
 return state
}
