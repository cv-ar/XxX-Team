# إعداد موقع XxX Clan — GitHub Pages + Supabase

## الملفات الجديدة
- `auth.html`: تسجيل الدخول وإنشاء حساب.
- `admin.html`: لوحة الإدارة.
- `assets/supabase-config.js`: إعدادات الاتصال العامة (Project URL و anon key فقط).
- `assets/auth.js` و `assets/admin.js`: وظائف الواجهة.
- `assets/portal.css`: تصميم لوحة الإدارة.
- `supabase/schema.sql`: الجداول وسياسات الحماية RLS.

## 1) إنشاء مشروع Supabase
1. أنشئ مشروعاً جديداً في Supabase.
2. من Authentication > Providers تأكد أن Email مفعّل.
3. من Authentication > URL Configuration أضف رابط GitHub Pages إلى Site URL و Redirect URLs، مثال:
   `https://USERNAME.github.io/REPOSITORY/`
4. من Project Settings > API انسخ Project URL و anon/public key.
5. ضع القيمتين في `assets/supabase-config.js`. لا تضع `service_role` key أبداً في ملفات GitHub.

## 2) إنشاء حساب الأونر وتثبيت الملكية
1. افتح `auth.html` بعد رفع الموقع، وأنشئ حسابك أنت بالبريد الذي ستستخدمه كأونر.
2. من Supabase > Authentication > Users انسخ UUID الخاص بحسابك.
3. افتح `supabase/schema.sql` واستبدل `OWNER_AUTH_USER_UUID` بالـ UUID الحقيقي.
4. نفّذ الملف كاملاً في Supabase SQL Editor.
5. إذا ظهر خطأ لأن الملف يحتوي UUID المثال، لا تكمل قبل استبداله. لا تشارك UUID أو بيانات الدخول علناً.

**مهم:** سجل الملكية `site_settings` لا يملك أي سياسة كتابة من المتصفح، وملكية الموقع مرتبطة بمعرّف حسابك في قاعدة البيانات وليست برتبة قابلة للتعديل من لوحة الإدارة.

## 3) رفع GitHub Pages
ارفع جميع الملفات والمجلدات مع الحفاظ على بنيتها إلى مستودع GitHub، ثم فعّل Settings > Pages واختر الفرع والمجلد الصحيح.
افتح `https://USERNAME.github.io/REPOSITORY/auth.html`.

## 4) إدارة الموقع
- سجّل دخولك بحساب الأونر.
- افتح `admin.html`.
- أنشئ الرتب الإدارية من تبويب «الرتب والصلاحيات».
- عيّن الرتبة للأعضاء من تبويب «الأعضاء».
- أضف الألعاب وأقسامها من تبويب «الألعاب».

## ملاحظات مهمة قبل النشر
- GitHub Pages لا يشغّل خادماً خاصاً؛ Supabase هو الخلفية وقاعدة البيانات.
- anon key مخصص للاستخدام في الواجهة بشرط تفعيل RLS. مفتاح `service_role` سري ولا يوضع في GitHub مطلقاً.
- تسجيل الأعضاء ذاتياً مفعّل في هذه النسخة؛ فعّل تأكيد البريد من Supabase. إذا أردت التسجيل بدعوات فقط، عطّل Signups العامة من إعدادات Authentication.
- الصفحة تعرض معلومات الأعضاء العامة. لا تخزن بيانات خاصة أو كلمات مرور داخل جدول profiles.
- هذه نسخة تأسيسية. اختبر صلاحيات الحسابات بحساب عضو عادي وحساب إداري قبل فتح الموقع للجميع.
