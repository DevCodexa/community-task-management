-- Read-only aggregate; never returns member names or area contents.
SELECT count(*) AS areas,
 count(*) FILTER(WHERE a.deleted_at IS NULL) AS active_areas,
 count(*) FILTER(WHERE a.deleted_at IS NOT NULL) AS deleted_areas,
 count(*) FILTER(WHERE a.area_leader_id IS NULL) AS unassigned_areas,
 count(*) FILTER(WHERE d.id IS NULL) AS orphan_areas
FROM public.org_areas a LEFT JOIN public.org_departments d ON d.id=a.department_id;
