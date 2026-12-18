# Zentra Work / Turkish Tech Community branding (#125)
Turkish Tech Community (TTC) is the current user-facing management brand. Zentra Work remains a technical repository identifier. The separate member application is Görev Yöneticisi.
The approved TTC logo is bundled independently with both builds, rather than depending on the retired Orion or Render host. Known legacy settings values are normalized on read; arbitrary user-configured text/logo remain untouched. An admin can save the normalized values through Community Settings. Technical identifiers/migration history and deployment URLs stay unchanged (#126).

## Hosted Supabase Auth email branding (manual release gate)
Under Authentication > Email Templates use the approved production callback configuration in docs/portal-entry.md. Suggested subject: "TTC | Görev Yöneticisi giriş bağlantınız". Use this Turkish body for Magic Link; use the same fragment-based confirmation link for Confirm Signup, with a signup-specific subject. 
```html
<h2>Turkish Tech Community · Görev Yöneticisi</h2>
<p>Merhaba,</p>
<p>Görevlerinizi takip etmek için altı haneli giriş kodunuz: <strong>{{ .Token }}</strong></p>
<p>Dilerseniz aşağıdaki güvenli giriş bağlantısını da kullanabilirsiniz.</p>
<p><a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=email">Görev Yöneticisi'ne giriş yap</a></p>
<p>Bu isteği siz oluşturmadıysanız e-postayı yok sayabilirsiniz. Bağlantı tek kullanımlıdır ve süresi dolabilir.</p>
```
Set the configured SMTP sender display name to Turkish Tech Community only after checking existing management/signup flows; sender domain verification is separate. Do not modify Notify Flow delivery templates here. Test actual email in staging with approved account. Hosted Auth settings and stored community settings have not been changed.

## 18 December transparent logo refresh
The approved user-supplied artwork is cropped and resized to a transparent 192px PNG for compact headers and favicons (same verified blob in both builds). Known local JPG settings normalize to the PNG; explicit custom tenant values remain intact. Historical JPG files are retained for compatibility only. The source artwork is not redrawn.
