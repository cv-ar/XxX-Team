(function(){
 const note=document.getElementById('authNotice');
 const show=(msg,kind)=>{note.textContent=msg;note.className='notice '+(kind||'');};
 const configOk=window.SUPABASE_URL&&window.SUPABASE_ANON_KEY&&!window.SUPABASE_URL.includes('YOUR_');
 if(!configOk){show('أكمل إعداد Supabase داخل assets/supabase-config.js أولاً.','error');return;}
 const sb=window.supabase.createClient(window.SUPABASE_URL,window.SUPABASE_ANON_KEY);
 const $=id=>document.getElementById(id);
 $('showSignup').onclick=()=>{$('loginForm').classList.add('hidden');$('signupForm').classList.remove('hidden');note.classList.add('hidden')};
 $('showLogin').onclick=()=>{$('signupForm').classList.add('hidden');$('loginForm').classList.remove('hidden');note.classList.add('hidden')};
 $('loginBtn').onclick=async()=>{
  const email=$('loginEmail').value.trim(),password=$('loginPassword').value;
  if(!email||!password)return show('أدخل البريد الإلكتروني وكلمة المرور.','error');
  const {error}=await sb.auth.signInWithPassword({email,password});
  if(error)return show(error.message,'error');
  location.href='admin.html';
 };
 $('signupBtn').onclick=async()=>{
  const name=$('signupName').value.trim(),email=$('signupEmail').value.trim(),password=$('signupPassword').value;
  if(!name||!email||password.length<8)return show('أكمل البيانات وتأكد أن كلمة المرور 8 أحرف على الأقل.','error');
  const {error}=await sb.auth.signUp({email,password,options:{data:{display_name:name},emailRedirectTo:location.origin+location.pathname.replace('auth.html','auth.html')}});
  if(error)return show(error.message,'error');
  show('تم إرسال رسالة تأكيد إلى بريدك الإلكتروني. أكّد البريد ثم سجّل الدخول.','success');
 };
 $('logoutBtn').onclick=async()=>{await sb.auth.signOut();location.reload()};
 sb.auth.getSession().then(({data})=>{if(data.session){$('authForms').classList.add('hidden');$('loggedIn').classList.remove('hidden')}});
})();
