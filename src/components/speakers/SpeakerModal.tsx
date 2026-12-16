import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Save,
  UserPlus,
} from 'lucide-react';
import { StoredPhoto } from '../StoredPhoto';
import { supabase } from '../../lib/supabase';
import { uploadCommunityPhoto, discardPhoto, photoRef, photoPath } from '../../lib/photoStorage';
import { Speaker, SpeakerFormData } from '../../types/speaker';
import { createSpeaker, updateSpeaker, validateSpeakerData } from '../../lib/supabaseSpeakers';

interface SpeakerModalProps {
  isOpen: boolean;
  onClose: () => void;
  speaker?: Speaker | null;
  onSuccess: () => void;
  contributorId?: string|null;
  canManage?: boolean;
}

const initialFormData: SpeakerFormData = {
  full_name: '',
  title: '',
  company: '',
  email: '',
  phone: '',
  image_url: '',
  description: '',
  status: 'neutral',
  added_by: null,
};

export const SpeakerModal: React.FC<SpeakerModalProps> = ({
  isOpen,
  onClose,
  speaker,
  onSuccess,
  contributorId=null,
  canManage=true,
}) => {
  const [formData, setFormData] = useState<SpeakerFormData>(initialFormData);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submissionInFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const [file,setFile]=useState<File|null>(null);
  const [preview,setPreview]=useState('');
  useEffect(()=>{if(!file){setPreview('');return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url)},[file]);
  const isEditing = !!speaker;

useEffect(() => {
    if (speaker) {
      setFormData({
        full_name: speaker.full_name,
        title: speaker.title || '',
        company: speaker.company || '',
        email: speaker.email || '',
        phone: speaker.phone || '',
        image_url: speaker.image_url || '',
        description: speaker.description || '',
        status: speaker.status,
        added_by: speaker.added_by,
      });
    } else {
      setFormData(initialFormData);
    }
    setFile(null);setError(null);
  }, [speaker, isOpen]);

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submissionInFlight.current || (!canManage&&(!contributorId||isEditing))) return;
    const validation = validateSpeakerData(formData);
    if (!validation.valid) {
      setError(validation.errors.join(', '));
      return;
    }
    submissionInFlight.current = true;
    setIsSubmitting(true);
    setError(null);

    let uploaded:string|null=null;let committed=false;
    try {
      if(file)uploaded=await uploadCommunityPhoto(supabase,file,'speaker');
      const savedForm={...formData,image_url:uploaded?photoRef(uploaded):formData.image_url};
      if (isEditing && speaker) {
        // Send only CHANGED fields as Partial<SpeakerFormData>
        const changedData: Partial<SpeakerFormData> = {};
        
        // Compare with original speaker data
        if (formData.full_name !== speaker.full_name) changedData.full_name = formData.full_name;
        if (formData.title !== speaker.title) changedData.title = formData.title;
        if (formData.company !== speaker.company) changedData.company = formData.company;
        if (formData.email !== speaker.email) changedData.email = formData.email;
        if (formData.phone !== speaker.phone) changedData.phone = formData.phone;
        if (savedForm.image_url !== speaker.image_url) changedData.image_url = savedForm.image_url;
        if (formData.description !== speaker.description) changedData.description = formData.description;
        if (formData.status !== speaker.status) changedData.status = formData.status;
        if (formData.added_by !== speaker.added_by) changedData.added_by = formData.added_by;

        // Only send if there are changes
        if (Object.keys(changedData).length > 0) {
          await updateSpeaker(speaker.id, changedData);
        } else {
          // No changes - just close
          onSuccess();
          onClose();
          return;
        }
      } else {
        await createSpeaker({...savedForm,added_by:canManage?(savedForm.added_by??contributorId):contributorId,status:canManage?savedForm.status:'neutral'});
      }
      committed=true;
      const old=photoPath(speaker?.image_url);if(old&&old!==photoPath(savedForm.image_url))await discardPhoto(supabase,old);
      onSuccess();
      onClose();
    } catch (err) {if(uploaded&&!committed)await discardPhoto(supabase,uploaded);
      setError(err instanceof Error?err.message:'Konuşmacı kaydedilemedi. Yetkinizi ve bağlantınızı kontrol edip tekrar deneyin.');
    } finally {
      submissionInFlight.current = false;
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Glassmorphism Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-xl"
        onClick={() => { if (!submissionInFlight.current) onClose(); }}
      />

      {/* Modal Card */}
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10 bg-coal-800/60 backdrop-blur-2xl shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/10">
              <UserPlus className="h-5 w-5 text-amber-500" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-silver-100">
                {isEditing ? 'Konuşmacı Düzenle' : 'Yeni Konuşmacı Ekle'}
              </h2>
              <p className="text-xs text-silver-600">
                {isEditing
                  ? 'Konuşmacı bilgilerini güncelleyin'
                  : 'Yeni bir topluluk konuşmacısı ekleyin'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="p-2 rounded-lg text-silver-500 hover:text-silver-200 hover:bg-white/[0.05] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit}>
          {error && (
            <div role="alert" className="mx-6 mt-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-sm text-red-400">
              {error}
            </div>
          )}

<div className="p-6 space-y-4">
            {/* Full Name - Required */}
            <div>
              <label className="block text-sm font-semibold text-silver-300 mb-2">
                Ad Soyad <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                name="full_name"
                value={formData.full_name}
                onChange={handleChange}
                required
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/20 text-silver-100 placeholder-silver-600 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/50 transition-all"
                placeholder="Ad Soyad"
              />
            </div>

            <div className="flex items-center gap-4">
              <div className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--border-color)] text-sm font-semibold">{formData.full_name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toLocaleUpperCase('tr-TR')||'?'}{preview?<img src={preview} alt="" className="absolute inset-0 h-full w-full object-cover"/>:formData.image_url?<StoredPhoto src={formData.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" onError={e=>{e.currentTarget.style.display='none'}}/>:null}</div>
              <div className="min-w-0 flex-1"><label className="block text-sm font-semibold text-silver-300">Profil fotoğrafı<input type="file" accept="image/jpeg,image/png,image/webp" disabled={isSubmitting} className="mt-2 block w-full text-xs" onChange={e=>{const chosen=e.target.files?.[0];e.target.value='';if(chosen){if(chosen.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(chosen.type)){setError('JPEG, PNG veya WebP seçin (en fazla 5 MB).');return;}setFile(chosen);setError(null)}}}/></label><p className="mt-1 text-xs text-silver-500">Aktif topluluk üyeleri görüntüleyebilir · JPEG, PNG, WebP · 5 MB</p>{(file||formData.image_url)&&<button type="button" disabled={isSubmitting} className="mt-2 text-xs underline" onClick={()=>{setFile(null);setFormData(prev=>({...prev,image_url:''}))}}>Fotoğrafı kaldır</button>}</div>
            </div>

            {/* Title & Company */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-silver-300 mb-2">
                  Ünvan / Title
                </label>
                <input
                  type="text"
                  name="title"
                  value={formData.title || ''}
                  onChange={handleChange}
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/20 text-silver-100 placeholder-silver-600 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/50 transition-all"
                  placeholder="Konuşmacı ünvanı"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-silver-300 mb-2">
                  Şirket
                </label>
                <input
                  type="text"
                  name="company"
                  value={formData.company || ''}
                  onChange={handleChange}
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/20 text-silver-100 placeholder-silver-600 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/50 transition-all"
                  placeholder="Şirket adı"
                />
              </div>
            </div>

            {/* Status */}
            {canManage&&<div>
              <label className="block text-sm font-semibold text-silver-300 mb-2">
                Durum
              </label>
              <select
                name="status"
                value={formData.status || 'neutral'}
                onChange={handleChange}
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/20 text-silver-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/50 transition-all"
              >
                <option value="neutral">Neutral</option>
                <option value="green">Green</option>
                <option value="red">Red</option>
              </select>
            </div>}

            {/* Email & Phone */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-silver-300 mb-2">
                  E-posta
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email || ''}
                  onChange={handleChange}
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/20 text-silver-100 placeholder-silver-600 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/50 transition-all"
                  placeholder="E-posta adresi"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-silver-300 mb-2">
                  Telefon
                </label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone || ''}
                  onChange={handleChange}
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/20 text-silver-100 placeholder-silver-600 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/50 transition-all"
                  placeholder="Telefon numarası"
                />
              </div>
            </div>

            

            {/* Description */}
            <div>
              <label className="block text-sm font-semibold text-silver-300 mb-2">
                Açıklama
              </label>
              <textarea
                name="description"
                value={formData.description || ''}
                onChange={handleChange}
                rows={4}
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/20 text-silver-100 placeholder-silver-600 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/50 transition-all resize-y"
                placeholder="Konuşmacı hakkında açıklama..."
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 px-6 pb-6 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-silver-400 hover:text-silver-200 hover:bg-white/[0.05] transition-colors"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 hover:text-amber-300 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="h-4 w-4" />
              {isSubmitting
                ? 'Kaydediliyor...'
                : isEditing
                ? 'Güncelle'
                : 'Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
