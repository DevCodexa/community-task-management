import {StoredPhoto} from '../StoredPhoto';
import React, { useEffect, useMemo, useState } from 'react';
import { X, Search, UserCheck, Building2, Trash2,  } from 'lucide-react';
import { Input } from '../ui/Input';
import { useTheme } from '../../context/ThemeContext';

import { supabase } from '../../lib/supabase';
import { OrgArea, getAreaMembersByAreaId, createArea, setAreaMembers, updateArea, deleteArea } from '../../lib/supabaseOrgHierarchy';
import { searchMembers } from '../../lib/supabaseMembers';

type MemberPick = {
  id: string;
  name: string;
  email: string;
  avatar: string;
};

interface AreaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  departmentId: string;
  area?: OrgArea | null;
}

type Mode = 'create' | 'edit';

export const AreaModal: React.FC<AreaModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  departmentId,
  area,
}) => {
  const { isIceBlue } = useTheme();

  const mode: Mode = area?.id ? 'edit' : 'create';

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  // leader selection (single)
  const [leaderQuery, setLeaderQuery] = useState('');
  const [leaderCandidates, setLeaderCandidates] = useState<MemberPick[]>([]);
  const [selectedLeaderId, setSelectedLeaderId] = useState<string | null>(null);
  const [leaderLoading, setLeaderLoading] = useState(false);

  // team selection (multi)
  const [teamQuery, setTeamQuery] = useState('');
  const [teamCandidates, setTeamCandidates] = useState<MemberPick[]>([]);
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [teamLoading, setTeamLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allSelectedIds = useMemo(() => {
    const ids = new Set<string>();
    if (selectedLeaderId) ids.add(selectedLeaderId);
    selectedTeamIds.forEach((id) => ids.add(id));
    return Array.from(ids);
  }, [selectedLeaderId, selectedTeamIds]);

  const fetchLeaderCandidates = async (q: string) => {
    const query = q.trim();
    if (!query || query.length < 2) {
      setLeaderCandidates([]);
      return;
    }
    setLeaderLoading(true);
    setError(null);
    try {
      const res = await searchMembers(query);
      const mapped: MemberPick[] = (res || []).map((m: any) => ({
        id: m.id,
        name: m.name,
        email: m.email,
        avatar: m.avatar,
      }));
      setLeaderCandidates(mapped);
    } catch (e: any) {
      setError(e?.message || 'Sözcü adayları yüklenemedi.');

    } finally {
      setLeaderLoading(false);
    }
  };

  const fetchTeamCandidates = async (q: string) => {
    const query = q.trim();
    if (!query || query.length < 2) {
      setTeamCandidates([]);
      return;
    }
    setTeamLoading(true);
    setError(null);
    try {
      const res = await searchMembers(query);
      const mapped: MemberPick[] = (res || []).map((m: any) => ({
        id: m.id,
        name: m.name,
        email: m.email,
        avatar: m.avatar,
      }));
      setTeamCandidates(mapped);
    } catch (e: any) {
      setError(e?.message || 'Ekip adayları yüklenemedi.');
    } finally {
      setTeamLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setDescription('');

    setLeaderQuery('');
    setLeaderCandidates([]);
    setSelectedLeaderId(null);
    setLeaderLoading(false);

    setTeamQuery('');
    setTeamCandidates([]);
    setSelectedTeamIds([]);
    setTeamLoading(false);

    setSubmitting(false);
    setError(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && area) {
      setName(area.name);
      setDescription(area.description || '');

      // area_leader already populated by getAreasByDepartmentId
      setSelectedLeaderId(area.area_leader_id);

      // members will be fetched
      (async () => {
        try {
          const members = await getAreaMembersByAreaId(area.id);
          const leaderMember = members.find((m) => m.role === 'LEADER');
          if (leaderMember) setSelectedLeaderId(leaderMember.user_id);

          const teamIds = members
            .filter((m) => m.role === 'TEAM_MEMBER')
            .map((m) => m.user_id);
          setSelectedTeamIds(teamIds);
        } catch (e: any) {
          setError(e?.message || 'Alan üyeleri yüklenemedi.');
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode, area?.id]);

  useEffect(() => {
    if (!isOpen) return;
    fetchLeaderCandidates(leaderQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaderQuery, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    fetchTeamCandidates(teamQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamQuery, isOpen]);

  const handleToggleTeamMember = (memberId: string) => {
    // team list should not contain leaderId explicitly (we still keep it separate)
    if (selectedLeaderId === memberId) return;

    setSelectedTeamIds((prev) => {
      if (prev.includes(memberId)) return prev.filter((id) => id !== memberId);
      return [...prev, memberId];
    });
  };

  const handleRemoveTeamChip = (memberId: string) => {
    if (selectedLeaderId === memberId) return;
    setSelectedTeamIds((prev) => prev.filter((id) => id !== memberId));
  };


  const handleSubmit = async () => {
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Ad alanı zorunludur.');
      return;
    }
    if (!departmentId) {
      setError('Bölüm ID bulunamadı.');
      return;
    }
    if (mode === 'create' && !selectedLeaderId) {
      setError('Sözcü seçmelisiniz.');
      return;
    }

    const leaderId = selectedLeaderId;
    const teamIds = selectedTeamIds;

    setSubmitting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        setError('Oturum gerekli: alan işlemleri için giriş yapmalısınız.');
        return;
      }

      if (mode === 'create') {
        const created = await createArea({
          department_id: departmentId,
          name: trimmedName,
          description: description.trim() ? description.trim() : null,
          area_leader_id: leaderId,
        });

        const memberIdsForRelation = Array.from(new Set(leaderId ? [leaderId, ...teamIds] : teamIds));

        await setAreaMembers({
          area_id: created.id,
          memberIds: memberIdsForRelation,
          leaderId,
        });

      } else {
        if (!area?.id) throw new Error('Güncellenecek alan bulunamadı.');

        await updateArea({
          area_id: area.id,
          name: trimmedName,
          description: description.trim() ? description.trim() : null,
          area_leader_id: leaderId,
        });

        const memberIdsForRelation = Array.from(new Set(leaderId ? [leaderId, ...teamIds] : teamIds));

        await setAreaMembers({
          area_id: area.id,
          memberIds: memberIdsForRelation,
          leaderId,
        });

      }

      onSuccess();
      onClose();
    } catch (e: any) {
      setError(e?.message || 'Alan kaydedilemedi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (mode !== 'edit' || !area?.id) return;
    const ok = window.confirm(`"${area.name}" alanını silmek istediğinize emin misiniz? Bu alana bağlı projeler ve üye atamaları da silinir.`);
    if (!ok) return;

    setSubmitting(true);
    setError(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        setError('Oturum gerekli: silme işlemi için giriş yapmalısınız.');
        return;
      }

      await deleteArea(area.id);
      onSuccess();
      onClose();
    } catch (e: any) {
      setError(e?.message || 'Alan silinemedi.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-xl" onClick={onClose} />

      <div
        className="relative w-full max-w-2xl rounded-3xl border border-white/10 bg-coal-900/95 shadow-3xl overflow-hidden max-h-[calc(100vh-4rem)]"
        style={{ background: isIceBlue ? 'rgba(255,255,255,0.92)' : undefined }}
      >
        <div className="p-6 border-b border-white/10 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-ice-500/10 border border-ice-500/20">
                <Building2 className="h-4 w-4 text-ice-400" />
              </span>
              <h2 className="text-lg font-bold text-silver-100">{mode === 'edit' ? 'Alan Düzenle' : 'Alan Ekle'}</h2>

            </div>
            <p className="mt-1 text-sm text-silver-600">Sözcü ve ekip üyelerini atayın.</p>

          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl border border-white/10 text-silver-400 hover:text-silver-200 hover:bg-white/[0.05] transition-colors"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto max-h-[calc(100vh-20rem)]">
          {error && (
            <div className="mb-4 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-200">
              {error}
            </div>
          )}

          <div className="space-y-5">
            <Input
              label="Alan Adı"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: Yazılım"
            />

            <Input
              label="Açıklama"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Kısa açıklama (opsiyonel)"
            />

            {/* Leader */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-silver-500">Sözcü</p>
                  <p className="text-sm text-silver-400 mt-1">İsim veya e-posta ile ara.</p>


                </div>
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs border border-ice-500/20 bg-ice-500/10 text-ice-300">
                  <UserCheck className="h-3.5 w-3.5" />
                  Tekli seçim
                </span>
              </div>

              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-silver-600" />
                <input
                  value={leaderQuery}
                  onChange={(e) => setLeaderQuery(e.target.value)}
                  placeholder="Sözcü ara..."

                  className="w-full pl-10 pr-3 py-2.5 rounded-lg bg-white/[0.03] border border-white/10 text-silver-100 text-sm placeholder:text-silver-700 focus:outline-none focus:border-ice-500/50 focus:ring-1 focus:ring-ice-500/20 transition-all"
                />
              </div>

              {leaderLoading ? (
                <p className="text-sm text-silver-400 py-2">Sözcü adayları aranıyor...</p>

              ) : (
                <div className="max-h-52 overflow-auto pr-1">
                  {leaderCandidates.length === 0 ? (
                    <p className="text-sm text-silver-600 py-2">Sözcü adayı bulunamadı.</p>

                  ) : (
                    <div className="space-y-2">
                      {leaderCandidates.map((m) => {
                        const active = m.id === selectedLeaderId;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSelectedLeaderId(m.id);
                            }}
                            className={`w-full text-left rounded-xl border px-3 py-2 flex items-center gap-3 transition-all ${
                              active
                                ? 'bg-ice-500/15 border-ice-500/30'
                                : 'bg-white/[0.02] border-white/10 hover:bg-white/[0.04]'
                            }`}
                          >
                            <div className="h-9 w-9 rounded-full border border-white/10 bg-white/[0.03] overflow-hidden flex items-center justify-center shrink-0">
                              {m.avatar ? (
                                <StoredPhoto src={m.avatar} alt={m.name} className="h-full w-full object-cover" />
                              ) : (
                                <span className="text-xs font-bold text-silver-600">{m.name?.[0]?.toUpperCase() ?? '—'}</span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-silver-100 truncate">{m.name}</p>
                              <p className="text-xs text-silver-600 truncate">{m.email}</p>
                            </div>
                            <div className="shrink-0">
                              {active ? (
                                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-ice-500/20 border border-ice-500/30 text-ice-300">
                                  ✓
                                </span>
                              ) : (
                                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 text-silver-500">
                                  +
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Team */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-silver-500">Ekip Üyeleri</p>
                  <p className="text-sm text-silver-400 mt-1">Çoklu seçim (Sözcü dahil otomatik).</p>

                </div>
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs border border-ice-500/20 bg-ice-500/10 text-ice-300">
                  <UserCheck className="h-3.5 w-3.5" />
                  N kişi
                </span>
              </div>

              {/* chips summary */}
              <div className="mb-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-silver-500 mb-2">Seçilenler</div>
                <div className="flex flex-wrap gap-2">
                  {allSelectedIds.length === 0 ? (
                    <span className="text-sm text-silver-600">Henüz seçim yok.</span>
                  ) : (
                    allSelectedIds.map((id) => {
                      const candidate = [...leaderCandidates, ...teamCandidates].find((m) => m.id === id);
                      const nameText = candidate?.name || (id === selectedLeaderId ? 'Sözcü' : 'Üye');

                      return (
                        <span
                          key={id}
                          className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-white/[0.03] border border-white/10 text-silver-200"
                        >
                          {nameText}
                          {id !== selectedLeaderId && (
                            <button
                              type="button"
                              onClick={() => handleRemoveTeamChip(id)}
                              className="text-silver-400 hover:text-silver-200"
                              aria-label={`Remove ${nameText}`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-silver-600" />
                <input
                  value={teamQuery}
                  onChange={(e) => setTeamQuery(e.target.value)}
                  placeholder="Ekip üyesi ara..."
                  className="w-full pl-10 pr-3 py-2.5 rounded-lg bg-white/[0.03] border border-white/10 text-silver-100 text-sm placeholder:text-silver-700 focus:outline-none focus:border-ice-500/50 focus:ring-1 focus:ring-ice-500/20 transition-all"
                />
              </div>

              {teamLoading ? (
                <p className="text-sm text-silver-400 py-2">Ekip üyeleri aranıyor...</p>
              ) : (
                <div className="max-h-52 overflow-auto pr-1">
                  {teamCandidates.length === 0 ? (
                    <p className="text-sm text-silver-600 py-2">Ekip adayı bulunamadı.</p>
                  ) : (
                    <div className="space-y-2">
                      {teamCandidates.map((m) => {
                        const isLeader = m.id === selectedLeaderId;
                        const active = selectedTeamIds.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              if (isLeader) return;
                              handleToggleTeamMember(m.id);
                            }}
                            className={`w-full text-left rounded-xl border px-3 py-2 flex items-center gap-3 transition-all ${
                              active
                                ? 'bg-ice-500/15 border-ice-500/30'
                                : 'bg-white/[0.02] border-white/10 hover:bg-white/[0.04]'
                            }`}
                            disabled={isLeader}
                          >
                            <div className="h-9 w-9 rounded-full border border-white/10 bg-white/[0.03] overflow-hidden flex items-center justify-center shrink-0">
                              {m.avatar ? (
                                <StoredPhoto src={m.avatar} alt={m.name} className="h-full w-full object-cover" />
                              ) : (
                                <span className="text-xs font-bold text-silver-600">{m.name?.[0]?.toUpperCase() ?? '—'}</span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-silver-100 truncate">{m.name}</p>
                              <p className="text-xs text-silver-600 truncate">{m.email}</p>
                            </div>
                            <div className="shrink-0">
                              {isLeader ? (
                                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.03] border border-white/10 text-silver-500">
                                  •
                                </span>
                              ) : active ? (
                                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-ice-500/20 border border-ice-500/30 text-ice-300">
                                  ✓
                                </span>
                              ) : (
                                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 text-silver-500">
                                  +
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-6">
            {mode === 'edit' && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-500/20 bg-red-500/10 text-red-200 hover:bg-red-500/15 transition-all disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                Sil
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-white/20 text-silver-400 hover:bg-white/10 transition-all text-sm font-medium"
              disabled={submitting}
            >
              Vazgeç
            </button>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-ice-500/20 border border-ice-500/20 text-ice-300 hover:bg-ice-500/25 hover:border-ice-500/30 transition-all text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? 'Kaydediliyor...' : mode === 'edit' ? 'Güncelle' : 'Kaydet'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

