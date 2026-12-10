-- Change only the original system copy. Do not overwrite administrator-authored templates.
UPDATE public.email_templates
SET html_content = '<p>Merhaba {{member_name}},</p><p><strong>{{task_name}}</strong> görevine atandınız.</p><p>{{task_name}} görevi için teslim tarihiniz: <strong>{{deadline}}</strong>.</p><p><a href="{{portal_url}}">Göreve git</a></p>'
WHERE template_code = 'portal_task_assigned' AND brevo_template_id IS NULL
AND html_content = '<p>Merhaba {{member_name}},</p><p>{{task_name}} görevine atandınız. Teslim tarihi {{deadline}}.</p><p><a href="{{portal_url}}">Görevi görüntüle</a></p>';

UPDATE public.email_templates
SET html_content = '<p>Merhaba {{member_name}},</p><p>Hatırlatma: <strong>{{task_name}}</strong> görevi için teslim tarihiniz: <strong>{{deadline}}</strong>.</p><p><a href="{{portal_url}}">Göreve git</a></p>'
WHERE template_code = 'portal_task_reminder' AND brevo_template_id IS NULL
AND html_content = '<p>Merhaba {{member_name}},</p><p>{{task_name}} için teslim tarihi {{deadline}}.</p><p><a href="{{portal_url}}">Görevi görüntüle</a></p>';
