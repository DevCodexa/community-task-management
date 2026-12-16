import React, { useEffect, useState } from 'react'
import { Save, EyeOff } from 'lucide-react'

import {
  MenuItem,
  getMenuItems,
  getCommunitySettings,
  upsertCommunitySettings,
  setBuiltInMenuActive,
} from '../lib/supabaseCommunitySettings'


import { useUserProfile } from '../context/UserProfileContext'
import { resolvedMenus } from '../lib/communityMenuCatalog'

export const CommunitySettingsPage: React.FC = () => {
 const {profile,user,isLoading}=useUserProfile();
 if(isLoading)return <p role="status">Yükleniyor…</p>;
 return user&&profile?.system_role==='Super Admin'?<SettingsWorkspace key={user.id}/>:<p role="alert">Bu sayfa yalnız Süper Admin içindir.</p>;
}
function SettingsWorkspace(){
  const [loading, setLoading] = useState(true)
  const [saving,setSaving]=useState(false)
  const [loaded,setLoaded]=useState(false)
  const [loadAttempt,setLoadAttempt]=useState(0)
  const [saveMessage,setSaveMessage]=useState('')
  const [saveError,setSaveError]=useState(false)
  const [menuItems, setMenuItemsState] = useState<MenuItem[]>([])

  // sidebar header form
  const [logoUrl, setLogoUrl] = useState('')
  const [appName, setAppName] = useState('')
  const [appSubtitle, setAppSubtitle] = useState('')
  const [dashboardTitle, setDashboardTitle] = useState('')
  const [dashboardSubtitle, setDashboardSubtitle] = useState('')

  const [menuBusy,setMenuBusy]=useState(false)
  const reloadMenuItems = async () => {
    const items = await getMenuItems()
    setMenuItemsState(items)
  }

  useEffect(() => {
    const load = async () => {
      setLoading(true);setLoaded(false);setSaveMessage('')
      try {
        const [s, items] = await Promise.all([getCommunitySettings(), getMenuItems()])
        setLogoUrl(s.logo_url || '')
        setAppName(s.app_name || '')
        setAppSubtitle(s.app_subtitle || '')
        setDashboardTitle(s.dashboard_title || '')
        setDashboardSubtitle(s.dashboard_subtitle || '')
        setMenuItemsState(items)
        setLoaded(true)
      } catch {
        setSaveError(true);setSaveMessage('Ayarlar yüklenemedi. Sayfayı yenileyin.')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [loadAttempt])

  const handleSaveSettings = async () => {
    if(saving||!loaded)return
    setSaving(true);setSaveError(false);setSaveMessage('')
    try { const saved=await upsertCommunitySettings({
      logo_url: logoUrl.trim(),
      app_name: appName.trim(),
      app_subtitle: appSubtitle.trim(),
      dashboard_title: dashboardTitle.trim(),
      dashboard_subtitle: dashboardSubtitle.trim(),
    });setLogoUrl(saved.logo_url);setAppName(saved.app_name);setAppSubtitle(saved.app_subtitle);setDashboardTitle(saved.dashboard_title);setDashboardSubtitle(saved.dashboard_subtitle);setSaveMessage('Ayarlar kaydedildi.')
    } catch {setSaveError(true);setSaveMessage('Ayarlar kaydedilemedi. Yetkinizi, logo adresini ve bağlantınızı kontrol edin.')} finally {setSaving(false)}
  }

  const handleToggleActive = async (item: ReturnType<typeof resolvedMenus>[number], next:boolean) => {
    if(menuBusy||!loaded)return
    setMenuBusy(true);setSaveMessage('');setSaveError(false)
    try{await setBuiltInMenuActive(item,next);await reloadMenuItems();setSaveMessage('Menü görünürlüğü güncellendi.')}
    catch{setSaveError(true);setSaveMessage('Menü güncellenemedi. Tekrar deneyin.')}
    finally{setMenuBusy(false)}
  }

  if (loading) {
    return (
      <div className="ttc-community-settings relative mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-8 w-56 animate-pulse rounded bg-wood-700/30" />
      </div>
    )
  }

  return (
    <div className="ttc-community-settings relative mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold tracking--tight text-silver-100 sm:text-3xl">
          Topluluk Ayarları
        </h1>
        <p className="mt-1 text-sm text-silver-600">Logo, başlıklar ve sol menü öğelerini yönet.</p>
      </div>

      {saveMessage&&<p role={saveError?'alert':'status'} className="mb-3 text-[var(--text-primary)]">{saveMessage}</p>}
      {!loaded&&<button type="button" onClick={()=>setLoadAttempt(n=>n+1)}>Ayarları yeniden yükle</button>}
      {/* Settings form */}
      <div className="mb-8 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
        <h2 className="text-sm font-semibold text-silver-100 mb-4">Uygulama Ayarları</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">Logo URL</label>
            <input
              className="w-full rounded-xl border border-white/[0.10] bg-coal-800/30 px-3 py-2 text-sm text-silver-100 outline-none focus:border-ice-400/50"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">App Name</label>
            <input
              className="w-full rounded-xl border border-white/[0.10] bg-coal-800/30 px-3 py-2 text-sm text-silver-100 outline-none focus:border-ice-400/50"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="Topluluk"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">App Subtitle</label>
            <input
              className="w-full rounded-xl border border-white/[0.10] bg-coal-800/30 px-3 py-2 text-sm text-silver-100 outline-none focus:border-ice-400/50"
              value={appSubtitle}
              onChange={(e) => setAppSubtitle(e.target.value)}
              placeholder="Görev Yönetimi"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">Dashboard Title</label>
            <input
              className="w-full rounded-xl border border-white/[0.10] bg-coal-800/30 px-3 py-2 text-sm text-silver-100 outline-none focus:border-ice-400/50"
              value={dashboardTitle}
              onChange={(e) => setDashboardTitle(e.target.value)}
              placeholder="Dashboard"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">Dashboard Subtitle</label>
            <input
              className="w-full rounded-xl border border-white/[0.10] bg-coal-800/30 px-3 py-2 text-sm text-silver-100 outline-none focus:border-ice-400/50"
              value={dashboardSubtitle}
              onChange={(e) => setDashboardSubtitle(e.target.value)}
              placeholder="Topluluk görev yönetimine genel bakış"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            onClick={handleSaveSettings} disabled={saving||!loaded}
            className="inline-flex items-center gap-2 rounded-xl bg-ice-400/20 px-4 py-2 text-sm font-medium text-ice-100 hover:bg-ice-400/25 border border-ice-400/30"
          >
            <Save className="h-4 w-4" />
            {saving?'Kaydediliyor…':'Kaydet'}
          </button>
        </div>
      </div>

      {/* Menu section */}
      <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-semibold text-silver-100">Menü Öğeleri</h2>
        </div>

        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-silver-600">
                <th className="py-2">Label</th>
                <th className="py-2">Path</th>
                <th className="py-2">Icon</th>
                <th className="py-2">Aktif</th>
                <th className="py-2 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody>
              {resolvedMenus(menuItems).map((item) => (
                <tr key={item.path} className="border-t border-[var(--border-color)]">
                  <td className="py-3">
                    <span className="text-silver-100">{item.label}</span>
                  </td>
                  <td className="py-3 text-silver-400">{item.path}</td>
                  <td className="py-3 text-silver-400">{String(item.icon_key)}</td>
                  <td className="py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium border ${
                        item.is_active
                          ? 'bg-emerald-400/10 border-emerald-400/30 text-emerald-200'
                          : 'bg-wood-400/10 border-wood-400/30 text-silver-300'
                      }`}
                    >
                      {item.is_active ? 'Aktif' : 'Pasif'}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-2">

                      <button
                        disabled={menuBusy||!loaded||item.path==='/topluluk-ayarlar'}
                        onClick={() => void handleToggleActive(item, !item.is_active)}
                        className="rounded-xl border border-white/[0.10] bg-coal-800/30 px-3 py-1.5 text-xs font-medium text-silver-100 hover:bg-coal-800/50"
                      >
                        {item.path==='/topluluk-ayarlar'?'Her zaman aktif':item.is_active ? (
                          <>
                            <EyeOff className="inline h-3.5 w-3.5 mr-2" />
                            Pasife çek
                          </>
                        ) : (
                          <>Aktif et</>
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

