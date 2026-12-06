(function(){
 const $=id=>document.getElementById(id), note=$('notice');
 const show=(m,k)=>{note.textContent=m;note.className='notice '+(k||'');};
 const perms={manage_members:'إدارة الأعضاء',manage_games:'إدارة الألعاب',view_members:'عرض الأعضاء',edit_member_profiles:'تعديل الملفات الشخصية'};
 const configOk=window.SUPABASE_URL&&window.SUPABASE_ANON_KEY&&!window.SUPABASE_URL.includes('YOUR_');
 if(!configOk){show('أكمل إعداد Supabase داخل assets/supabase-config.js أولاً.','error');$('noAccess').classList.remove('hidden');return;}
 const sb=window.supabase.createClient(window.SUPABASE_URL,window.SUPABASE_ANON_KEY);
 let user=null,profile=null,roles=[],members=[],games=[],isOwner=false,allowed={};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const can=p=>isOwner||allowed[p]===true;
 async function init(){
  const {data:{session}}=await sb.auth.getSession();
  if(!session){location.href='auth.html';return}
  user=session.user;
  const {data:p,error}=await sb.from('profiles').select('*').eq('id',user.id).maybeSingle();
  if(error||!p){show('لم يتم إنشاء ملف العضو بعد. راجع إعداد قاعدة البيانات أو أعد تسجيل الدخول.','error');$('noAccess').classList.remove('hidden');return}
  profile=p;
  const {data:own}=await sb.rpc('is_site_owner');isOwner=own===true;
  if(!isOwner&&p.role_id){
    const {data:r}=await sb.from('admin_roles').select('permissions,name').eq('id',p.role_id).maybeSingle();
    if(r){allowed=r.permissions||{};profile.role_name=r.name}
  }
  $('whoami').textContent=(p.display_name||user.email)+' • '+(isOwner?'OWNER':(profile.role_name||'عضو'));
  const hasAccess=isOwner||Object.values(allowed).some(Boolean);
  if(!hasAccess){$('noAccess').classList.remove('hidden');return}
  $('app').classList.remove('hidden');
  $('roleSummary').textContent=isOwner?'أنت الأونر الأساسي للموقع. صلاحيات الملكية مثبتة في قاعدة البيانات.':'صلاحيات حسابك محددة من الأونر.'; if(isOwner)$('auditPanel').classList.remove('hidden');
  $('tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>activate(b.dataset.tab));
  $('logout').onclick=async()=>{await sb.auth.signOut();location.href='auth.html'};
  $('memberForm').onsubmit=saveMember;$('gameForm').onsubmit=saveGame;$('roleForm').onsubmit=saveRole;
  $('cancelMember').onclick=resetMember;$('cancelGame').onclick=resetGame;$('cancelRole').onclick=resetRole;
  await refresh();
  if(!isOwner){$('tabs').querySelector('[data-tab="roles"]').classList.add('hidden');}
 }
 async function loadAudit(){
  const {data,error}=await sb.from('audit_logs').select('action,target_id,created_at').order('created_at',{ascending:false}).limit(20);
  if(error)return;
  const box=$('auditRows'); if(!box)return;
  box.innerHTML=(data||[]).map(x=>'<div class="notice"><strong>'+esc(x.action)+'</strong> — '+esc(x.target_id)+'<div class="muted">'+new Date(x.created_at).toLocaleString('ar')+'</div></div>').join('')||'<p class="muted">لا توجد عمليات مسجلة بعد.</p>';
 }
 function activate(tab){$('tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));['overview','members','games','roles'].forEach(t=>$('tab-'+t).classList.toggle('hidden',t!==tab));}
 async function refresh(){
  if(isOwner) await loadRoles();
  if(can('view_members')||can('manage_members')) await loadMembers();
  if(can('manage_games')) await loadGames();
  if(isOwner) await loadAudit();
  $('stats').innerHTML=[['الأعضاء',members.length],['الألعاب',games.length],['الرتب الإدارية',roles.length]].map(x=>'<div class="panel"><div class="muted">'+x[0]+'</div><strong style="font-size:28px">'+x[1]+'</strong></div>').join('');
 }
 async function loadMembers(){
  const {data,error}=await sb.from('profiles').select('id,display_name,player_id,level,country,weapon,game_mode,avatar_url,role_id,created_at').order('created_at');
  if(error){show(error.message,'error');return}members=data||[];
  const roleMap=Object.fromEntries(roles.map(r=>[r.id,r.name]));
  $('membersRows').innerHTML=members.map(m=>'<tr><td>'+esc(m.display_name)+'</td><td>'+esc(m.email||'')+'</td><td>'+esc(roleMap[m.role_id]||'عضو')+'</td><td><button class="btn secondary" data-edit="'+m.id+'">تعديل</button></td></tr>').join('');
  $('membersRows').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editMember(b.dataset.edit));
  $('memberRole').innerHTML='<option value="">عضو عادي</option>'+roles.map(r=>'<option value="'+r.id+'">'+esc(r.name)+'</option>').join('');
  if(!can('manage_members')){$('memberForm').classList.add('hidden')} if(!isOwner){$('memberRole').disabled=true;$('memberRole').closest('label').classList.add('hidden')}
 }
 function editMember(id){const m=members.find(x=>x.id===id);if(!m)return;[['memberId','id'],['memberName','display_name'],['memberPlayerId','player_id'],['memberLevel','level'],['memberCountry','country'],['memberWeapon','weapon'],['memberMode','game_mode'],['memberAvatar','avatar_url'],['memberRole','role_id']].forEach(([a,b])=>$(a).value=m[b]||'');}
 function resetMember(){$('memberForm').reset();$('memberId').value=''}
 async function saveMember(e){e.preventDefault();if(!can('manage_members'))return show('لا تملك صلاحية إدارة الأعضاء.','error');const id=$('memberId').value;const payload={display_name:$('memberName').value.trim(),player_id:$('memberPlayerId').value.trim(),level:$('memberLevel').value.trim(),country:$('memberCountry').value.trim(),weapon:$('memberWeapon').value.trim(),game_mode:$('memberMode').value.trim(),avatar_url:$('memberAvatar').value.trim()||null,role_id:$('memberRole').value||null};let q=id?sb.from('profiles').update(payload).eq('id',id):null;if(!q)return show('لا يمكن إنشاء حساب عضو من لوحة التحكم؛ على العضو التسجيل أولاً.','error');const {error}=await q;if(error)return show(error.message,'error');show('تم حفظ بيانات العضو.','success');resetMember();await loadMembers()}
 async function loadGames(){const {data,error}=await sb.from('games').select('*').order('name');if(error){show(error.message,'error');return}games=data||[];$('gamesRows').innerHTML=games.map(g=>'<tr><td>'+esc(g.name)+'</td><td>'+esc(g.description)+'</td><td>'+(g.active?'مفعلة':'مخفية')+'</td><td><button class="btn secondary" data-edit="'+g.id+'">تعديل</button> <button class="btn danger" data-delete="'+g.id+'">حذف</button></td></tr>').join('');$('gamesRows').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const g=games.find(x=>x.id===b.dataset.edit);$('gameId').value=g.id;$('gameName').value=g.name;$('gameDescription').value=g.description||'';$('gameImage').value=g.image_url||'';$('gamePage').value=g.page_url||''});$('gamesRows').querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>deleteGame(b.dataset.delete));if(!can('manage_games')){$('gameForm').classList.add('hidden')}}
 function resetGame(){$('gameForm').reset();$('gameId').value=''}
 async function saveGame(e){e.preventDefault();if(!can('manage_games'))return show('لا تملك صلاحية إدارة الألعاب.','error');const id=$('gameId').value,p={name:$('gameName').value.trim(),description:$('gameDescription').value.trim(),image_url:$('gameImage').value.trim()||null,page_url:$('gamePage').value.trim()||null};const {error}=id?await sb.from('games').update(p).eq('id',id):await sb.from('games').insert(p);if(error)return show(error.message,'error');show('تم حفظ اللعبة.','success');resetGame();await loadGames()}
 async function deleteGame(id){if(!confirm('هل تريد حذف هذا القسم؟'))return;const {error}=await sb.from('games').delete().eq('id',id);if(error)return show(error.message,'error');await loadGames()}
 function renderPermissionChecks(selected={}){$('permissionChecks').innerHTML=Object.entries(perms).map(([k,v])=>'<label class="check"><input type="checkbox" value="'+k+'" '+(selected[k]?'checked':'')+'> '+v+'</label>').join('')}
 async function loadRoles(){const {data,error}=await sb.from('admin_roles').select('*').order('name');if(error){show(error.message,'error');return}roles=data||[];$('rolesRows').innerHTML=roles.map(r=>'<tr><td><span class="badge" style="background:'+esc(r.color)+'">'+esc(r.name)+'</span></td><td>'+Object.keys(r.permissions||{}).filter(k=>r.permissions[k]).map(k=>esc(perms[k]||k)).join('، ')+'</td><td><button class="btn secondary" data-edit="'+r.id+'">تعديل</button> <button class="btn danger" data-delete="'+r.id+'">حذف</button></td></tr>').join('');$('rolesRows').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const r=roles.find(x=>x.id===b.dataset.edit);$('roleId').value=r.id;$('roleName').value=r.name;$('roleColor').value=r.color||'#c81d25';renderPermissionChecks(r.permissions||{})});$('rolesRows').querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>deleteRole(b.dataset.delete));renderPermissionChecks();if(!isOwner)$('roleForm').classList.add('hidden')}
 function resetRole(){$('roleForm').reset();$('roleId').value='';$('roleColor').value='#c81d25';renderPermissionChecks()}
 async function saveRole(e){e.preventDefault();if(!isOwner)return show('إنشاء الرتب وتعديلها متاح للأونر فقط.','error');const id=$('roleId').value,permissions={};$('permissionChecks').querySelectorAll('input:checked').forEach(x=>permissions[x.value]=true);const p={name:$('roleName').value.trim(),color:$('roleColor').value,permissions};const {error}=id?await sb.from('admin_roles').update(p).eq('id',id):await sb.from('admin_roles').insert(p);if(error)return show(error.message,'error');show('تم حفظ الرتبة.','success');resetRole();await loadRoles();await loadMembers()}
 async function deleteRole(id){if(!isOwner||!confirm('حذف الرتبة؟ سيتم تحويل أعضائها إلى أعضاء عاديين.'))return;const {error}=await sb.from('admin_roles').delete().eq('id',id);if(error)return show(error.message,'error');await loadRoles();await loadMembers()}
 init().catch(e=>{show(e.message||'حدث خطأ غير متوقع.','error')});
})();
