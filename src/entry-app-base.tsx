import BarcodeScanner from './BarcodeScanner';
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

import {
    ChefHat,
    Box,
    Camera,
    Heart,
    UserRound,
    Settings,
    Trash2,
    X,
    Plus,
    Search,
    LogOut,
    House,
    Eye,
    EyeOff
} from 'lucide-react';

import {
    InventoryItem,
    Recipe,
    HouseholdSettings,
    Filters,
    recommend,
    statusFor,
    validEmail,
    validPassword,
    daysUntil,
    activeInventory,
    buildRecipeGenerationPayload,
    validateGeneratedRecipes,
    expirationStatus,
    estimateExpirationDate,
    isValidExpirationDate
} from './completeLogic';

import './complete-app.css';
import './layout-fixes.css';
import { safeFetch } from './api-client';

// Keep every API call on the same safe response path.
const fetch = safeFetch;

const H = 'spartan-shared-kitchen';
const QUANTITY_UNITS = ['items', 'pieces', 'cans', 'bottles', 'jars', 'bags', 'boxes', 'packs', 'bunches', 'cloves', 'slices', 'cups', 'tbsp', 'tsp', 'fl oz', 'oz', 'lb', 'g', 'kg', 'ml', 'L'];
const load = <T,>(k: string, v: T): T => { try { return JSON.parse(localStorage.getItem(k) || 'null') || v } catch { return v } };
const itemsSeed: InventoryItem[] = [
    { id: 'spinach', name: 'Spinach', category: 'Produce', quantity: 1, location: 'Refrigerator', expiration: '2026-11-20', estimated: false, status: 'active', householdId: H, updatedAt: '' },
    { id: 'pasta', name: 'Pasta', category: 'Grains', quantity: 2, location: 'Pantry', expiration: '2026-12-20', estimated: false, status: 'active', householdId: H, updatedAt: '' },
    { id: 'sauce', name: 'Tomato Sauce', category: 'Sauce', quantity: 1, location: 'Pantry', expiration: '2026-11-25', estimated: false, status: 'active', householdId: H, updatedAt: '' }
];
const R = (id: string, name: string, c: string, t: number, img: string, ing: [string, string][], eq: string[], diet: string[], all: string[], steps: string[], notes: string, opt: [string, string][] = []): Recipe => ({ id, name, cuisine: c, time: t, image: img, servings: 2, difficulty: t <= 20 ? 'Easy' : 'Medium', ingredients: ing.map(([name, amount]) => ({ name, amount })), optionalIngredients: opt.map(([name, amount]) => ({ name, amount })), equipment: eq, dietary: diet, allergies: all, instructions: steps, notes });
const seeds: Recipe[] = [
    R('pasta', 'Spinach Tomato Pasta', 'Italian', 25, 'https://images.unsplash.com/photo-1473093295043-cdd812d0e601', [['pasta', '200 g'], ['tomato sauce', '1 cup'], ['spinach', '2 cups'], ['garlic', '2 cloves']], ['Stovetop', 'Pot', 'Pan'], ['vegetarian'], ['gluten', 'dairy'], ['Boil salted water.', 'Cook pasta until al dente and reserve 1 cup water.', 'Sauté garlic for 30 seconds.', 'Add sauce and spinach; simmer until wilted.', 'Toss pasta with sauce and serve.'], 'Reserve pasta water for a silky sauce.', [['parmesan', '2 tbsp']]),
    R('bowl', 'Mediterranean Spinach Bowl', 'Mediterranean', 20, 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd', [['spinach', '3 cups'], ['rice', '1 cup'], ['tomato', '1'], ['chickpeas', '1 cup']], ['Stovetop', 'Pot'], ['vegan', 'vegetarian', 'gluten-free'], [], ['Cook rice according to package directions.', 'Wash spinach and chop tomato.', 'Warm chickpeas with salt.', 'Divide rice and spinach between bowls.', 'Top with tomato and chickpeas; finish with lemon.'], 'Serve warm or chilled.', [['feta', '¼ cup']]),
    R('curry', 'Indian Spinach Curry', 'Indian', 35, 'https://images.unsplash.com/photo-1601050690597-df0568f70950', [['spinach', '5 cups'], ['coconut milk', '1 cup'], ['onion', '1'], ['garlic', '3 cloves'], ['curry powder', '2 tsp']], ['Stovetop', 'Pan'], ['vegan', 'vegetarian', 'gluten-free'], ['coconut'], ['Chop onion and garlic.', 'Sauté onion until golden.', 'Add garlic and curry powder for 30 seconds.', 'Add coconut milk and spinach; simmer 12 minutes.', 'Season and serve alone or with rice.'], 'A squeeze of lemon balances richness.', [['basmati rice', '2 cups']]),
    R('tacos', 'Mexican Spinach Tacos', 'Mexican', 25, 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47', [['spinach', '2 cups'], ['corn tortillas', '6'], ['black beans', '1 cup'], ['tomato sauce', '½ cup']], ['Stovetop', 'Pan'], ['vegan', 'vegetarian', 'gluten-free'], ['corn'], ['Warm sauce and beans.', 'Wilt spinach in the pan.', 'Warm tortillas in a dry pan.', 'Fill tortillas with the mixture.', 'Finish with lime and cilantro.'], 'Serve immediately.', [['lime', '1']]),
    R('miso', 'Japanese Miso Spinach Noodles', 'Japanese', 18, 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624', [['noodles', '180 g'], ['spinach', '2 cups'], ['miso', '2 tbsp'], ['garlic', '1 clove']], ['Stovetop', 'Pot', 'Pan'], ['vegetarian'], ['soy', 'gluten'], ['Cook noodles.', 'Whisk miso with warm water.', 'Sauté garlic and wilt spinach.', 'Toss noodles with sauce and serve.'], 'Do not boil miso.', [['sesame seeds', '1 tbsp']]),
    R('frittata', 'American Spinach Frittata', 'American', 30, 'https://images.unsplash.com/photo-1525351484163-7529414344d8', [['egg', '6'], ['spinach', '2 cups'], ['milk', '¼ cup'], ['cheddar', '½ cup']], ['Oven', 'Oven-safe pan'], ['vegetarian', 'gluten-free'], ['egg', 'dairy'], ['Heat oven to 375°F.', 'Whisk eggs and milk.', 'Wilt spinach in a pan.', 'Add egg mixture and cheddar.', 'Bake until set.'], 'Rest briefly before slicing.', [['hot sauce', 'to taste']]),
    R('classic', 'Classic Tomato Pasta', 'Italian', 22, 'https://images.unsplash.com/photo-1551183053-bf91a1d81141', [['pasta', '200 g'], ['tomato sauce', '1½ cups'], ['garlic', '2 cloves'], ['basil', '10 leaves']], ['Stovetop', 'Pot', 'Pan'], ['vegetarian'], ['gluten', 'dairy'], ['Cook pasta.', 'Warm garlic in oil.', 'Add tomato sauce and simmer.', 'Toss pasta with sauce.', 'Finish with basil.'], 'Add pasta water if needed.', [['parmesan', '2 tbsp']]),
    R('rice', 'Mediterranean Tomato Rice', 'Mediterranean', 28, 'https://images.unsplash.com/photo-1596797038530-2c107229654b', [['rice', '1½ cups'], ['tomato sauce', '1 cup'], ['tomato', '1'], ['garlic', '2 cloves']], ['Stovetop', 'Pot'], ['vegan', 'vegetarian', 'gluten-free'], [], ['Rinse rice.', 'Sauté tomato and garlic.', 'Add rice and tomato sauce.', 'Cover and simmer.', 'Rest, fluff, and serve.'], 'Keep covered while cooking.', [['parsley', '¼ cup']]),
    R('skillet', 'Mexican Tomato Bean Skillet', 'Mexican', 20, 'https://images.unsplash.com/photo-1543352634-a1c51d9f1fa7', [['tomato sauce', '1 cup'], ['black beans', '2 cups'], ['onion', '1'], ['cumin', '1 tsp']], ['Stovetop', 'Pan'], ['vegan', 'vegetarian', 'gluten-free'], [], ['Dice onion.', 'Sauté onion.', 'Add beans, sauce, and cumin.', 'Simmer eight minutes.', 'Mash some beans.'], 'Adjust with water.', [['tortillas', '6']]),
    R('pantry', 'American Pantry Pasta', 'American', 20, 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9', [['pasta', '225 g'], ['tomato sauce', '1 cup'], ['garlic powder', '1 tsp'], ['olive oil', '1 tbsp']], ['Stovetop', 'Pot', 'Pan'], ['vegan', 'vegetarian'], ['gluten'], ['Boil pasta.', 'Warm tomato sauce with garlic powder.', 'Drain pasta.', 'Combine sauce and pasta.', 'Serve hot.'], 'Any short pasta works.', [['red pepper flakes', '½ tsp']])
];
const settingsSeed: HouseholdSettings = {
    name: 'Spartan Shared Kitchen',
    members: [
        'Alex Rivera · Owner',
        'Jordan Lee · Member',
        'Taylor Chen · Member'
    ],
    dietary: ['vegetarian'],
    allergies: [],
    cuisines: [
        'Italian',
        'Indian',
        'Mexican',
        'Japanese',
        'Mediterranean',
        'American'
    ],
    maxTime: 60,
    equipment: [
        'Stovetop',
        'Oven',
        'Toaster',
        'Pot',
        'Pan',
        'Knife',
        'Cutting board'
    ]
};

const today = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
};

const expirationLabel = (date?: string) => {
    if (!date || !isValidExpirationDate(date)) {
        return 'No valid expiration date';
    }

    const remaining = daysUntil(date, today());

    if (remaining < 0) {
        const overdue = Math.abs(remaining);
        return `${overdue} ${overdue === 1 ? 'day' : 'days'} overdue`;
    }

    if (remaining === 0) {
        return 'Expires today';
    }

    return `${remaining} ${remaining === 1 ? 'day' : 'days'} left`;
};

const readRecipePhoto = (file: File) =>
    new Promise<string>((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
            const image = new Image();

            image.onload = () => {
                const max = 1200;
                const scale = Math.min(
                    1,
                    max / Math.max(image.width, image.height)
                );

                const canvas = document.createElement('canvas');

                canvas.width = Math.max(
                    1,
                    Math.round(image.width * scale)
                );

                canvas.height = Math.max(
                    1,
                    Math.round(image.height * scale)
                );

                canvas.getContext('2d')?.drawImage(
                    image,
                    0,
                    0,
                    canvas.width,
                    canvas.height
                );

                resolve(canvas.toDataURL('image/jpeg', 0.8));
            };

            image.onerror = () =>
                reject(new Error('Unable to read that image.'));

            image.src = String(reader.result);
        };

        reader.onerror = () =>
            reject(new Error('Unable to read that image.'));

        reader.readAsDataURL(file);
    });

const migrate = () =>
    load<Recipe[]>('kt-recipes', []).filter(
        r => Boolean(r.source?.id || r.source?.provider)
    );


function InvitationAcceptance({ token, user, onLogin }: { token: string; user: any; onLogin: (u: any) => void }) {
    const [invitation, setInvitation] = useState<any | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    useEffect(() => {
        let active = true;
        fetch('/api/invitations/' + encodeURIComponent(token)).then(async response => { const data = await response.json(); if (!response.ok || !data.success) throw new Error(data.error || 'Unable to load invitation.'); if (active) setInvitation(data.invitation); })
            .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to load invitation.'); })
            .finally(() => { if (active) setLoading(false) });
        return () => { active = false };
    }, [token]);
    const accept = async () => {
        if (!user?.email) return setError('Log in or create an account before accepting this invitation.');
        setBusy(true); setError(''); setSuccess('');
        try {
            const response = await fetch('/api/invitations/' + encodeURIComponent(token) + '/accept', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email, name: user.name }) });
            const data = await response.json(); if (!response.ok || !data.success) throw new Error(data.error || 'Unable to accept invitation.');
            setSuccess(data.message + ' Household: ' + data.household.name + '.');
            setInvitation((current: any) => ({ ...current, status: 'accepted' }));
        } catch (err) { setError(err instanceof Error ? err.message : 'Unable to accept invitation.'); }
        finally { setBusy(false) }
    };
    if (!user) return <Login onLogin={onLogin} />;
    return <div className="login"><div className="login-card invite-accept-card"><div className="logo-mark"><House size={28} /></div><p className="eyebrow">HOUSEHOLD INVITATION</p><h1>Join a shared kitchen</h1>
        {loading ? <p className="muted">Loading invitation...</p> : invitation && <><h2>{invitation.householdName}</h2><p className="muted">You have been invited to join this household.</p><p className="muted">Invitation method: {invitation.method} · Expires {new Date(invitation.expiresAt).toLocaleString()}</p><p className="muted">Signed in as {user.email}</p>{invitation.status === 'pending' ? <button className="primary wide" disabled={busy} onClick={accept}>{busy ? 'Accepting...' : 'Accept invitation'}</button> : <div className={invitation.status === 'accepted' ? 'success' : 'error'}>{invitation.status === 'accepted' ? 'This invitation has already been accepted.' : 'This invitation is ' + invitation.status + '.'}</div>}</>}
        {error && <div className="error" role="alert">{error}</div>}{success && <div className="success" role="status">{success}</div>}
        <button className="ghost wide" type="button" onClick={() => { window.history.replaceState({}, '', '/'); window.location.reload() }}>Back to Kitchentory</button>
    </div></div>;
}

function App(){
 const[user,setUser]=useState<any>(() => {
    const savedUser = load<any>('kt-user', null);

    if (!savedUser || !Number.isInteger(savedUser.id) || savedUser.id <= 0) {
        localStorage.removeItem('kt-user');
        return null;
    }

    return savedUser;
});
 const[items,setItems]=useState<InventoryItem[]>(load('kt-items',itemsSeed));
 const[recipes,setRecipes]=useState<Recipe[]>(migrate());
 const[settings,setSettings]=useState<HouseholdSettings>(load('kt-settings',settingsSeed));
 const[households,setHouseholds]=useState<any[]>([]);
 const[activeHouseholdId,setActiveHouseholdId]=useState<string>(load('kt-active-household-id',''));
 const[householdPreferences,setHouseholdPreferences]=useState<Record<string,HouseholdSettings>>(load('kt-household-preferences',{}));
 const[page,setPage]=useState<'recipe'|'manual'|'inventory'|'scanner'|'saved'|'account'>('recipe');
 const[selected,setSelected]=useState<Recipe|null>(null); const[settingsOpen,setSettingsOpen]=useState(false); const[toast,setToast]=useState('');
 useEffect(()=>localStorage.setItem('kt-items',JSON.stringify(items)),[items]);useEffect(()=>localStorage.setItem('kt-recipes',JSON.stringify(recipes)),[recipes]);useEffect(()=>{if(activeHouseholdId)localStorage.setItem('kt-settings',JSON.stringify(settings))},[settings,activeHouseholdId]);useEffect(()=>localStorage.setItem('kt-household-preferences',JSON.stringify(householdPreferences)),[householdPreferences]);useEffect(()=>{if(activeHouseholdId)localStorage.setItem('kt-active-household-id',activeHouseholdId)},[activeHouseholdId]);
 useEffect(()=>{if(!user?.id)return;let active=true;fetch('/api/households?ownerUserId='+encodeURIComponent(String(user.id))).then(r=>r.json()).then(data=>{if(!active||!data.success)return;const list=data.households||[];setHouseholds(list);setActiveHouseholdId(current=>{const next=list.some((h:any)=>String(h.id)===current)?current:(list[0]?String(list[0].id):'');return next;});}).catch(()=>{});return()=>{active=false}},[user?.id]);
 useEffect(()=>{const expired=items.filter(item=>item.status==='active'&&item.expiration&&daysUntil(item.expiration,today())<0);if(!expired.length)return;setItems(current=>current.map(item=>expired.some(expiredItem=>expiredItem.id===item.id)?{...item,status:'discarded' as const}:item));const notificationKey='kt-expiration-discard-notified';const notified=load<Record<string,boolean>>(notificationKey,{});const fresh=activeHouseholdId?expired.filter(item=>!notified[`${item.id}:${item.expiration}`]):[];if(!fresh.length)return;const next={...notified};fresh.forEach(item=>{next[`${item.id}:${item.expiration}`]=true});localStorage.setItem(notificationKey,JSON.stringify(next));if(activeHouseholdId)void fetch('/api/push/notify-discarded',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({householdId:Number(activeHouseholdId),products:fresh.map(item=>({name:item.name,expirationDate:item.expiration}))})}).catch(()=>{});},[items,activeHouseholdId]);
 useEffect(()=>{if(!activeHouseholdId)return;const household=households.find(h=>String(h.id)===activeHouseholdId);const stored=householdPreferences[activeHouseholdId];setSettings({...settingsSeed,...(stored||{}),name:household?.name||stored?.name||settingsSeed.name,members:household?.members?.map((m:any)=>m.name+' · '+(m.role==='owner'?'Owner':'Member'))||stored?.members||settingsSeed.members,dietary:household?.dietary??stored?.dietary??[],allergies:household?.allergies??stored?.allergies??[]});},[activeHouseholdId,households,householdPreferences]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),2800);return()=>clearTimeout(t)},[toast]);
 useEffect(()=>{const openManualPage=(event:Event)=>{const target=event.target as HTMLElement|null;const button=target?.closest('button');if(button?.textContent?.trim().startsWith('Manual recipes')){setPage('manual');setSelected(null)}};document.addEventListener('click',openManualPage);return()=>document.removeEventListener('click',openManualPage)},[]);
 const loginUser=(u:any)=>{setUser(u);localStorage.setItem('kt-user',JSON.stringify(u))};
 const invitePath=window.location.pathname.split('/').filter(Boolean);
 const inviteToken=invitePath.length===2&&invitePath[0]==='invite'&&/^[a-f0-9]{64}$/.test(invitePath[1])?invitePath[1]:null;
 if(inviteToken)return <InvitationAcceptance token={inviteToken} user={user} onLogin={loginUser}/>;
 if(!user)return <Login onLogin={loginUser}/>;
 const toggle=(r:Recipe)=>{setRecipes(p=>p.some(x=>x.id===r.id)?p.map(x=>x.id===r.id?{...x,saved:!x.saved}:x):[...p,{...r,saved:true}]);setToast(r.saved?'Recipe unsaved':'Recipe saved')};
 const nav=[['recipe','Recipes',ChefHat],['inventory','Inventory',Box],['scanner','Scanner',Camera],['saved','Saved',Heart],['account','Account',UserRound]] as const;
const title=selected?.name||(page==='recipe'?'Recipes':page==='manual'?'Manual recipes':page==='inventory'?'Inventory':page==='scanner'?'Scan a product':page==='saved'?'Saved recipes':'Your account');
 return <div className="app"><main><header><div><p className="eyebrow">KITCHENTORY</p><h1>{title}</h1></div><button className="settings-button" aria-label="Account settings" onClick={()=>setSettingsOpen(true)}><Settings size={19}/></button></header>{toast&&<div className="toast">{toast}</div>}<ExpirationNotifications items={items}/><PushNotificationButton items={items} householdId={activeHouseholdId} userId={user?.id}/><div className="specific-body">{selected?<Detail r={selected} back={()=>setSelected(null)} toggle={()=>toggle(selected)}/>:page==='recipe'?<RecipeHome items={items} recipes={recipes} settings={settings} open={setSelected} toggle={toggle}/>:page==='manual'?<ManualShelf recipes={recipes.filter(r=>r.source?.provider==='Kitchentory manual recipe')} open={setSelected} toggle={toggle}/>:page==='inventory'?<InventoryPage items={items} setItems={setItems} recipes={recipes} settings={settings} open={setSelected} toggle={toggle}/>:page==='scanner'?<BarcodeScanner add={i=>{setItems(p=>[i,...p]);setToast(`${i.name} added to inventory`)}}/>:page==='saved'?<Saved recipes={recipes.filter(r=>r.saved)} open={setSelected} toggle={toggle}/>:<Account user={user} settings={settings} logout={()=>{setUser(null);localStorage.removeItem('kt-user')}} open={()=>setSettingsOpen(true)} onHouseholdCreated={household=>{const deleting=!household.id;const updated={...user,role:deleting?'member':'owner',householdId:deleting?undefined:String(household.id)};setUser(updated);localStorage.setItem('kt-user',JSON.stringify(updated));fetch('/api/households?ownerUserId='+encodeURIComponent(String(user.id))).then(r=>r.json()).then(data=>{if(data.success){setHouseholds(data.households||[]);if(deleting&&String(activeHouseholdId)===String(household.deletedId))setActiveHouseholdId(data.households?.[0]?String(data.households[0].id):'')}}).catch(()=>{});if(!deleting){setHouseholds(current=>current.some(h=>String(h.id)===String(household.id))?current.map(h=>String(h.id)===String(household.id)?household:h):[...current,household]);setActiveHouseholdId(String(household.id));setSettings(current=>({...current,name:household.name||'',members:(household.members||[]).map((member:any)=>member.name+' · '+(member.role==='owner'?'Owner':'Member'))}))}setToast(deleting?'Household deleted successfully':'Household saved successfully')}}/>}</div></main><nav className="bottom-tabs" aria-label="Primary navigation">{nav.map(([id,label,Icon])=>{const active=page===id;return <button key={id} type="button" className={active?'active':''} aria-current={active?'page':undefined} onClick={()=>{setPage(id);setSelected(null)}}><Icon size={20}/><span>{label}</span></button>})}</nav><SettingsModal open={settingsOpen} settings={settings} households={households} selectedHouseholdId={activeHouseholdId} selectHousehold={id=>setActiveHouseholdId(id)} close={()=>setSettingsOpen(false)} save={async s=>{if(!activeHouseholdId)return;const household=households.find(h=>String(h.id)===activeHouseholdId);try{const response=await fetch('/api/households/'+activeHouseholdId+'/preferences',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({ownerUserId:user.id,dietary:s.dietary,allergies:s.allergies})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to save preferences');const next={...s,name:household?.name||s.name,dietary:data.dietary,allergies:data.allergies};setHouseholdPreferences(current=>({...current,[activeHouseholdId]:next}));setHouseholds(current=>current.map(h=>String(h.id)===activeHouseholdId?{...h,dietary:data.dietary,allergies:data.allergies}:h));setSettings(next);setSettingsOpen(false);setToast('Household preferences saved')}catch(error){setToast(error instanceof Error?error.message:'Unable to save household preferences')}}}/></div>
}

function Login({onLogin}:{onLogin:(u:any)=>void}){
 const initialToken=new URLSearchParams(window.location.search).get('resetToken')||'';
 const[mode,setMode]=useState<'login'|'register'|'recovery'|'reset'>(initialToken?'reset':'login');
 const[resetToken,setResetToken]=useState(initialToken);
 const[confirmPassword,setConfirmPassword]=useState('');
 const[resetUrl,setResetUrl]=useState('');
 const[name,setName]=useState('');
const[email,setEmail]=useState('');
const[password,setPassword]=useState('');
 const[error,setError]=useState('');
 const[success,setSuccess]=useState('');
 const[busy,setBusy]=useState(false);
 const submit=async(e:React.FormEvent<HTMLFormElement>)=>{
  e.preventDefault();
  setError('');
  setSuccess('');
  if(mode==='reset'){
   if(!validPassword(password))return setError('Password must be at least 8 characters and include an uppercase letter and a number.');
   if(password!==confirmPassword)return setError('The passwords do not match.');
   setBusy(true);
   try{
    const response=await fetch('/api/auth/reset-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:resetToken,password})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Unable to reset your password.');
    setSuccess(data.message||'Your password has been reset.');
    setMode('login');setPassword('');setConfirmPassword('');setResetToken('');
    window.history.replaceState({},'',window.location.pathname);
   }catch(err){setError(err instanceof Error?err.message:'Unable to reset your password right now.');}
   finally{setBusy(false);}
   return;
  }
  if(mode==='recovery'){
   if(!validEmail(email))return setError('Enter a valid email address.');
   setBusy(true);
   try{
    const response=await fetch('/api/auth/recovery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Unable to submit your recovery request.');
    setSuccess(data.message||'Your recovery request was received.');
    setResetUrl(data.resetUrl||'');
   }catch(err){
    setError(err instanceof Error?err.message:'Unable to submit your recovery request right now.');
   }finally{
    setBusy(false);
   }
   return;
  }
  if(mode==='register'){
   if(!name.trim())return setError('Please enter your name.');
   if(!validEmail(email))return setError('Enter a valid email address.');
   if(!validPassword(password))return setError('Password must be at least 8 characters and include an uppercase letter and a number.');
   setBusy(true);
   try{
    const response=await fetch('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,email,password})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Unable to create your account.');
    setSuccess(data.message||'Your account was created successfully.');
    setMode('login');
    setPassword('');
   }catch(err){
    setError(err instanceof Error?err.message:'Unable to create your account right now.');
   }finally{
    setBusy(false);
   }
   return;
  }
  if(!validEmail(email)||!password)return setError('Enter a valid email and password.');
  setBusy(true);
  try{
   const response=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});
   const data=await response.json();
   if(response.ok){onLogin(data.user);return;}
   throw new Error(data.error||'Email or password is incorrect.');
  }catch(err){setError(err instanceof Error?err.message:'Unable to log in right now.');}
  finally{setBusy(false);}
 };
 const switchMode=(next:'login'|'register'|'recovery'|'reset')=>{setMode(next);setError('');setSuccess('');setResetUrl('');setPassword('');setConfirmPassword('')};
 return <div className="login"><div className="login-card"><div className="logo-mark"><ChefHat size={30}/></div><h1>{mode==='register'?'Create your account':mode==='recovery'?'Account recovery':mode==='reset'?'Reset your password':'Welcome to Kitchentory'}</h1><p className="muted">{mode==='register'?'Start organizing your shared kitchen.':mode==='recovery'?'Enter the email address associated with your account.':mode==='reset'?'Choose a new password for your account.':'Your shared kitchen, made smarter.'}</p><form onSubmit={submit}>{mode==='register'&&<label>Full name<input value={name} onChange={e=>setName(e.target.value)} type="text" autoComplete="name" required/></label>}<label>Email<input value={email} onChange={e=>setEmail(e.target.value)} type="email" autoComplete="email" required/></label>{mode!=='recovery'&&<label>{mode==='reset'?'New password':'Password'}<PasswordField value={password} onChange={setPassword} label="password" autoComplete={mode==='register'||mode==='reset'?'new-password':'current-password'}/></label>}{mode==='reset'&&<label>Confirm new password<PasswordField value={confirmPassword} onChange={setConfirmPassword} label="password confirmation" autoComplete="new-password"/></label>}{error&&<div className="error" role="alert">{error}</div>}{success&&<div className="success" role="status">{success}{resetUrl&&<><br/><a href={resetUrl}>Open password reset link</a><p>Local development link for testing. Email delivery is not configured.</p></>}</div>}<button className="primary wide" disabled={busy}>{busy?(mode==='recovery'?'Submitting...':mode==='reset'?'Resetting password...':mode==='login'?'Logging in...':'Creating account...'):mode==='register'?'Create account':mode==='recovery'?'Submit recovery request':mode==='reset'?'Reset password':'Log in'}</button></form>{mode==='login'&&<p className="muted auth-switch"><button type="button" className="text-button" onClick={()=>switchMode('recovery')}>Forgot password?</button></p>}<p className="muted auth-switch">{mode==='register'?'Already have an account?':mode==='recovery'||mode==='reset'?'Remember your password?':'New to Kitchentory?'} <button type="button" className="text-button" onClick={()=>switchMode(mode==='register'||mode==='recovery'||mode==='reset'?'login':'register')}>{mode==='register'||mode==='recovery'||mode==='reset'?'Log in':'Create an account'}</button></p></div></div>
}
function RecipeHome({items,recipes,settings,open,toggle}:{items:InventoryItem[];recipes:Recipe[];settings:HouseholdSettings;open:(r:Recipe)=>void;toggle:(r:Recipe)=>void}){const[cuisine,setCuisine]=useState('');const[generated,setGenerated]=useState<Recipe[]|null>(null);const[loading,setLoading]=useState(false);const[error,setError]=useState('');const[fallback,setFallback]=useState(false);const[showManual,setShowManual]=useState(false);const active=activeInventory(items,today());const manualRecipes=recipes.filter(r=>r.source?.provider==='Kitchentory manual recipe');const soon=active.filter(i=>i.expiration&&daysUntil(i.expiration,today())<=2).sort((a,b)=>daysUntil(a.expiration!,today())-daysUntil(b.expiration!,today()));const generate=async()=>{if(!active.length){setGenerated([]);return}setLoading(true);setError('');setFallback(false);setGenerated(null);const payload=buildRecipeGenerationPayload(items,settings,[],cuisine,today());try{const response=await fetch('/api/generate-recipes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await response.json();const validated=validateGeneratedRecipes(data.recipes);if(!validated)throw new Error(data.notice||'The catalog did not return complete recipes.');setGenerated(validated);setFallback(false);}catch(e){const local=recommend(recipes,active,{cuisine,maxTime:settings.maxTime,diet:'',allergy:'',equipment:'',prioritize:true,selected:active.map(i=>i.name)},settings,today()).slice(0,8);setGenerated(local);setFallback(true);setError(e instanceof Error?e.message:'Catalog generation failed.');}finally{setLoading(false)}};useEffect(()=>{const timer=setTimeout(()=>void generate(),150);return()=>clearTimeout(timer)},[items,settings,cuisine]);const cuisines=['Italian','Indian','Mexican','Japanese','Mediterranean','American'];return <div className="content recipe-home"><section className="panel wheel-panel"><div className="section-heading"><div><p className="eyebrow">EXPLORE CUISINES</p><h2>What are you in the mood for?</h2><p className="muted">Choose a cuisine to refresh catalog recommendations from ingredients that need using soon.</p></div><div className="recipe-actions"><button className="primary" onClick={()=>void generate()} disabled={loading}>{loading?'Generating…':'Generate New Suggestions'}</button><button className="ghost" type="button" onClick={()=>setShowManual(value=>!value)}>Manual recipes ({manualRecipes.length})</button></div></div><div className="cuisine-wheel">{cuisines.map(name=><button key={name} className={`cuisine ${cuisine===name?'selected':''}`} onClick={()=>setCuisine(cuisine===name?'':name)}><House size={18}/><span>{name}</span></button>)}</div><div className="cuisine-caption">{cuisine?`${cuisine} recipes selected`:'All cuisines'} · {soon.length?`Use soon: ${soon.map(i=>i.name).join(', ')}`:'No ingredients expire within two days'}</div>{loading&&<div className="loading">Checking the Kitchentory recipe catalog…</div>}{error&&<div className="error">Catalog generation failed. {error}</div>}</section>{!active.length&&!loading?<div className="empty panel"><ChefHat size={38}/><h3>No active inventory</h3><p>Add non-expired ingredients to generate recipes.</p></div>:generated&&<section><div className="section-heading"><div><p className="eyebrow">KITCHENTORY RECIPE CATALOG</p><h2>Recipes to use soon</h2></div></div>{generated.length?<div className="recipe-grid">{generated.map(r=><Card key={r.id} r={r} open={open} toggle={()=>toggle(r)}/>)}</div>:<div className="empty panel"><h3>No recipes returned</h3><p>Try adding more active ingredients or changing your preferences.</p></div>}</section>}{showManual&&<section className="manual-recipe-shelf"><div className="section-heading"><div><p className="eyebrow">YOUR RECIPES</p><h2>Manually created recipes</h2></div></div>{manualRecipes.length?<div className="recipe-grid">{manualRecipes.map(r=><Card key={r.id} r={r} open={open} toggle={()=>toggle(r)}/>)}</div>:<div className="empty panel"><h3>No manual recipes yet</h3><p>Create one from the Inventory page.</p></div>}</section>}</div>}

function InventoryPage({ items, setItems, recipes, settings, open, toggle }: { items: InventoryItem[]; setItems: React.Dispatch<React.SetStateAction<InventoryItem[]>>; recipes: Recipe[]; settings: HouseholdSettings; open: (r: Recipe) => void; toggle: (r: Recipe) => void }) {
    const [query, setQuery] = useState(''), [sortBy, setSortBy] = useState<'default' | 'expiration'>('expiration'), [locationFilter, setLocationFilter] = useState<'All' | InventoryItem['location']>('All'), [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'discarded'>('all'), [selected, setSelected] = useState<string[]>([]), [generated, setGenerated] = useState<Recipe[] | null>(null), [message, setMessage] = useState(''), [loading, setLoading] = useState(false), [addOpen, setAddOpen] = useState(false), [editing, setEditing] = useState<InventoryItem | null>(null), [deleting, setDeleting] = useState<InventoryItem | null>(null), [clearDiscardedOpen, setClearDiscardedOpen] = useState(false);

    const [manualOpen, setManualOpen] = useState(false);
    const [categoryFilter, setCategoryFilter] = useState('All');

    const [expirationFilter, setExpirationFilter] = useState<
        'all' | 'fresh' | 'soon' | 'expired' | 'unknown'
    >('all');

    const categories = [...new Set(
        items.map(i => i.category)
    )].sort();

    const currentDate = today();

    const expiringSoonItems = items.filter(i =>
        i.status === 'active' &&
        i.quantity > 0 &&
        expirationStatus(i, currentDate) === 'soon'
    );

    const expiredItems = items.filter(i =>
        i.quantity > 0 &&
        expirationStatus(i, currentDate) === 'expired'
    );

    const freshItems = items.filter(i =>
        i.status === 'active' &&
        i.quantity > 0 &&
        expirationStatus(i, currentDate) === 'fresh'
    );

    const discardedCount = items.filter(i => i.status === 'discarded').length;
    const active = activeInventory(items, currentDate);

    const visible = items.filter(i => {
        const matchesSearch = i.name.toLowerCase()
            .includes(query.trim().toLowerCase());

        const matchesCategory =
            categoryFilter === 'All' ||
            i.category === categoryFilter;

        const matchesLocation =
            locationFilter === 'All' ||
            i.location === locationFilter;

        const matchesStatus =
            statusFilter === 'all' ||
            i.status === statusFilter;

        const matchesExpiration =
            expirationFilter === 'all' ||
            expirationStatus(i, currentDate) === expirationFilter;

        return matchesSearch &&
            matchesCategory &&
            matchesLocation &&
            matchesStatus &&
            matchesExpiration;

    }).sort((a, b) => {
        if (sortBy !== 'expiration') return 0;

        const aValid = a.expiration &&
            isValidExpirationDate(a.expiration);

        const bValid = b.expiration &&
            isValidExpirationDate(b.expiration);

        if (!aValid && !bValid) return 0;
        if (!aValid) return 1;
        if (!bValid) return -1;

        return a.expiration!.localeCompare(b.expiration!);
    });
    const toggleSelection = (name: string) => setSelected(p => p.includes(name) ? p.filter(x => x !== name) : [...p, name]);
    const generate = async () => {
        if (!selected.length) { setMessage('Select at least one ingredient.'); setGenerated(null); return }
        setLoading(true); setMessage('Generating personalized recipes…');
        const chosen = active.filter(i => selected.includes(i.name));
        const filters: Filters = { cuisine: '', maxTime: settings.maxTime, diet: '', allergy: '', equipment: '', prioritize: true, selected };
        try {
            const payload = buildRecipeGenerationPayload(items, settings, selected, '', today());
            const response = await fetch('/api/generate-recipes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            if (response.ok) {
                const data = await response.json();
                if (Array.isArray(data.recipes) && data.recipes.length) {
                    const ai = data.recipes.map((r: any, i: number): Recipe => ({
                        id: r.id || `ai-${i}-${Date.now()}`, name: r.title || r.name || 'Generated recipe', image: r.image || '', cuisine: r.cuisine || 'Household', time: Number(r.time) || 30, servings: Number(r.servings) || 2, difficulty: r.difficulty || 'Medium',
                        ingredients: Array.isArray(r.ingredients) ? r.ingredients.map((x: any) => typeof x === 'string' ? { name: x, amount: 'As needed' } : { name: x.name || String(x), amount: x.amount || 'As needed' }) : [], optionalIngredients: Array.isArray(r.optionalIngredients) ? r.optionalIngredients : [], equipment: Array.isArray(r.equipment) ? r.equipment : [], dietary: Array.isArray(r.dietary) ? r.dietary : [], allergies: Array.isArray(r.allergies) ? r.allergies : [], instructions: Array.isArray(r.instructions) && r.instructions.length >= 4 ? r.instructions : ['Prepare all ingredients.', 'Cook the main ingredients until tender.', 'Combine and season to taste.', 'Plate and serve warm.'], notes: r.preparationNotes || r.notes || 'Adjust seasoning to taste.', missing: Array.isArray(r.missingIngredients) ? r.missingIngredients : Array.isArray(r.missing) ? r.missing : [], availableIngredients: Array.isArray(r.availableIngredients) ? r.availableIngredients : chosen.filter(item => r.ingredients?.some((ingredient: any) => ingredient.name?.toLowerCase().includes(item.name.toLowerCase()) || item.name.toLowerCase().includes(ingredient.name?.toLowerCase()))).map(item => item.name), expiringUsed: Array.isArray(r.expiringIngredients) ? r.expiringIngredients : Array.isArray(r.expiringUsed) ? r.expiringUsed : [], saved: false
                    }));
                    setGenerated(ai);
                    setMessage(data.notice || ((data.source || '').startsWith('ai-') ? 'AI recipes generated for your selected ingredients.' : 'Personalized recipes generated for your selected ingredients.'));
                    return;
                }
            }
            throw new Error('AI unavailable');
        } catch {
            const local = recommend(recipes, chosen, filters, settings, today()).filter(r => (r.matched || 0) > 0).slice(0, 8);
            setGenerated(local);
            setMessage(local.length ? 'AI unavailable — local recipes generated from your selection.' : 'No suitable local recipes matched these ingredients.');
        } finally { setLoading(false) }
    };
    return <div className="content inventory-layout">
        <button className="primary manual-recipe-button" type="button" onClick={() => setManualOpen(true)}>Create recipe manually</button>
        <aside className="ingredient-panel panel">
            <div className="section-heading"><h2>Ingredients</h2><button className="ghost add-member" onClick={() => setAddOpen(true)}><Plus size={16} /> Add</button></div>
            <div className="selection-actions"><button onClick={() => setSelected(active.map(i => i.name))}>Select all</button><button onClick={() => { setSelected([]); setGenerated(null); setMessage('') }}>Clear</button></div>
            <div className="ingredient-list">{active.map(i => <label className="ingredient-row" key={i.id}><input type="checkbox" checked={selected.includes(i.name)} onChange={() => toggleSelection(i.name)} /><span><b>{i.name}</b><small>{i.quantity} {i.quantityUnit || 'items'} · {i.location} · {expirationLabel(i.expiration)}</small></span></label>)}</div>
            <button className="primary wide" onClick={generate}>Generate recipes</button>
        </aside>
        <section className="inventory-main">

            <div className="expiration-summary">

                <div className="expiration-stat fresh-stat">
                    <strong>{freshItems.length}</strong>
                    <span>Fresh items</span>
                </div>

                <div className="expiration-stat soon-stat">
                    <strong>{expiringSoonItems.length}</strong>
                    <span>Expiring soon</span>
                </div>

                <div className="expiration-stat expired-stat">
                    <strong>{expiredItems.length}</strong>
                    <span>Expired items</span>
                </div>

            </div>

            {expiringSoonItems.length > 0 && (
                <div className="expiration-alert soon-alert" role="status">
                    <h3>Expiration reminder</h3>
                    <p>The following items expire within 2 days:</p>

                    <ul>
                        {expiringSoonItems.map(i => (
                            <li key={i.id}>
                                <strong>{i.name}</strong>
                                {' — Expires on '}{i.expiration}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {expiredItems.length > 0 && (
                <div className="expiration-alert expired-alert" role="status">
                    <h3>Expired inventory items</h3>
                    <p>Expired items are excluded from recipe suggestions and automatically marked discarded.</p>

                    <ul>
                        {expiredItems.map(i => (
                            <li key={i.id}>
                                <strong>{i.name}</strong>
                                {' — Expired on '}{i.expiration}
                            </li>
                        ))}
                    </ul>
                </div>
            )}


            <div className="toolbar inventory-toolbar">

                <div className="search">
                    <Search size={18} />
                    <input
                        placeholder="Search inventory"
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                    />
                </div>

                <label className="inventory-sort-control">
                    Category
                    <select
                        aria-label="Filter inventory by category"
                        value={categoryFilter}
                        onChange={e => setCategoryFilter(e.target.value)}
                    >
                        <option value="All">All categories</option>
                        {categories.map(category => (
                            <option key={category} value={category}>
                                {category}
                            </option>
                        ))}
                    </select>
                </label>

                <label className="inventory-sort-control">
                    Location
                    <select
                        aria-label="Filter inventory by location"
                        value={locationFilter}
                        onChange={e => setLocationFilter(
                            e.target.value as 'All' | InventoryItem['location']
                        )}
                    >
                        <option value="All">All locations</option>
                        <option value="Refrigerator">Refrigerator</option>
                        <option value="Freezer">Freezer</option>
                        <option value="Pantry">Pantry</option>
                        <option value="Other">Other</option>
                    </select>
                </label>

                <label className="inventory-sort-control">
                    Status
                    <select
                        aria-label="Filter inventory by status"
                        value={statusFilter}
                        onChange={e => setStatusFilter(
                            e.target.value as 'all' | 'active' | 'discarded'
                        )}
                    >
                        <option value="all">All statuses</option>
                        <option value="active">Active</option>
                        <option value="discarded">Discarded</option>
                    </select>
                </label>

                <label className="inventory-sort-control">
                    Expiration status
                    <select
                        aria-label="Filter inventory by expiration"
                        value={expirationFilter}
                        onChange={e => setExpirationFilter(
                            e.target.value as
                            'all' | 'fresh' | 'soon' | 'expired' | 'unknown'
                        )}
                    >
                        <option value="all">All expiration dates</option>
                        <option value="fresh">Fresh</option>
                        <option value="soon">Expiring within 2 days</option>
                        <option value="expired">Expired</option>
                        <option value="unknown">No valid expiration date</option>
                    </select>
                </label>

                <label className="inventory-sort-control">
                    Sort by
                    <select
                        aria-label="Sort inventory"
                        value={sortBy}
                        onChange={e => setSortBy(
                            e.target.value as 'default' | 'expiration'
                        )}
                    >
                        <option value="default">Default order</option>
                        <option value="expiration">Expiration date</option>
                    </select>
                </label>

                <button
                    type="button"
                    className="ghost"
                    onClick={() => {
                        setQuery('');
                        setCategoryFilter('All');
                        setLocationFilter('All');
                        setStatusFilter('all');
                        setExpirationFilter('all');
                        setSortBy('expiration');
                    }}
                >
                    Reset filters
                </button>

                {discardedCount > 0 && (
                    <button
                        className="danger"
                        onClick={() => setClearDiscardedOpen(true)}
                    >
                        Clear discarded ({discardedCount})
                    </button>
                )}

            </div>
            {loading && <div className="loading">Generating personalized recipes…</div>}{message && <div className="message-panel">{message}</div>}

            <div className="inventory-grid">

                {visible.length === 0 && (
                    <div className="empty panel">
                        <Search size={32} />
                        <h3>No matching inventory items</h3>
                        <p>Try changing your search or filters.</p>
                    </div>
                )}

                {visible.map(i => {
                    const expiryStatus = expirationStatus(i, currentDate);

                    const days = i.expiration
                        ? daysUntil(i.expiration, currentDate)
                        : NaN;

                    const expiryLabel =
                        expiryStatus === 'expired' ? 'Expired' :
                            expiryStatus === 'soon'
                                ? (days === 0 ? 'Expires today' : 'Expiring soon') :
                                expiryStatus === 'unknown' ? 'No valid expiration date' :
                                    'Fresh';

                    return (
                        <article className="inventory-card" key={i.id}>

                            <div>
                                <b>{i.name}</b>
                                <small>{i.category} · {i.status}</small>
                            </div>

                            <div className={`expiration-badge expiration-${i.status === 'discarded' ? 'discarded' : expiryStatus
                                }`}>
                                {i.status === 'discarded'
                                    ? (expiryStatus === 'expired' ? 'Expired · Discarded' : 'Discarded')
                                    : expiryLabel}
                            </div>

                            <dl>
                                <div>
                                    <dt>Quantity</dt>
                                    <dd>{i.quantity} {i.quantityUnit || 'items'}</dd>
                                </div>

                                <div>
                                    <dt>Location</dt>
                                    <dd>{i.location}</dd>
                                </div>

                                <div>
                                    <dt>Expiration</dt>
                                    <dd>
                                        {i.expiration || 'Not set'}
                                        {i.estimated && i.expiration && (
                                            <small className="estimated-date-label">
                                                Estimated date
                                            </small>
                                        )}
                                    </dd>
                                </div>
                            </dl>

                            {i.status === 'active' && Number.isFinite(days) && (
                                <p className="expiration-description">
                                    {days < 0
                                        ? `Expired ${Math.abs(days)} day(s) ago`
                                        : days === 0
                                            ? 'Expires today'
                                            : `${days} day(s) until expiration`}
                                </p>
                            )}

                            {i.status === 'active' && (
                                <div
                                    className="inventory-card-actions"
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        width: '100%'
                                    }}
                                >
                                    <button
                                        className="text-button"
                                        onClick={() => setEditing(i)}
                                    >
                                        Edit
                                    </button>

                                    <button
                                        className="text-button danger"
                                        onClick={() => setDeleting(i)}
                                    >
                                        <Trash2 size={15} /> Discard
                                    </button>
                                </div>
                            )}

                        </article>
                    );
                })}

            </div>

            {generated && <section className="generated-results"><div className="section-heading"><h2>Recipe results</h2></div>{generated.length ? <div className="recipe-grid">{generated.map(r => <Card key={r.id} r={r} open={open} toggle={() => toggle(r)} />)}</div> : null}</section>}
        </section>
        {editing && <EditInventory item={editing} close={() => setEditing(null)} save={updated => { setItems(p => p.map(i => i.id === updated.id ? updated : i)); setEditing(null) }} />}

        {deleting && <div className="modal-backdrop"><div className="modal"><div className="modal-head"><h2>Discard {deleting.name}?</h2><button className="close" onClick={() => setDeleting(null)}><X /></button></div><p>This item will be removed from your active inventory and recipe recommendations. Its record will be kept with status Discarded.</p><div className="modal-actions"><button className="ghost" onClick={() => setDeleting(null)}>Cancel</button><button className="danger" onClick={() => { setItems(p => p.map(i => i.id === deleting.id ? { ...i, status: "discarded" as const, updatedAt: new Date().toISOString() } : i)); setSelected(p => p.filter(n => n !== deleting.name)); setDeleting(null) }}>Confirm discard</button></div></div></div>}{clearDiscardedOpen && <div className="modal-backdrop"><div className="modal"><div className="modal-head"><h2>Clear discarded items?</h2><button className="close" onClick={() => setClearDiscardedOpen(false)}><X /></button></div><p>This will permanently delete all {discardedCount} discarded item(s) from your inventory. This action cannot be undone.</p><div className="modal-actions"><button className="ghost" onClick={() => setClearDiscardedOpen(false)}>Cancel</button><button className="danger" onClick={() => { setItems(p => p.filter(i => i.status !== 'discarded')); setClearDiscardedOpen(false); setMessage('Discarded items permanently cleared.') }}>Clear discarded</button></div></div></div>}
        {manualOpen && <ManualRecipeV2 activeIngredients={active} close={() => setManualOpen(false)} />}
        <AddInventory open={addOpen} close={() => setAddOpen(false)} add={i => setItems(p => [i, ...p])} />
    </div>
}

function EditInventory({ item, close, save }: { item: InventoryItem; close(): void; save: (item: InventoryItem) => void }) {
    const [category, setCategory] = useState(item.category);const [name, setName] = useState(item.name), [quantity, setQuantity] = useState(String(item.quantity)), [used, setUsed] = useState('0'), [quantityUnit, setQuantityUnit] = useState(item.quantityUnit || 'items'), [location, setLocation] = useState<InventoryItem['location']>(item.location), [expiration, setExpiration] = useState(item.expiration || ''), [estimated, setEstimated] = useState(item.estimated), [error, setError] = useState(''); const submit = () => { const amount = Number(quantity), usedAmount = Number(used); if (!name.trim()) { setError('Product name is required. Please enter an item name.'); return; } if (!quantity.trim() || !Number.isFinite(amount) || amount < 0) { setError('Quantity must be zero or greater. Please enter a valid quantity.'); return; } if (!used.trim() || !Number.isFinite(usedAmount) || usedAmount < 0) { setError('Enter a valid amount used.'); return; } if (usedAmount > item.quantity) { setError('You cannot use more than the current inventory quantity.'); return; } if (expiration && !isValidExpirationDate(expiration)) { setError('Enter a valid expiration date.'); return; } const remaining = amount - usedAmount; if (remaining < 0) { setError('The amount used cannot exceed the updated quantity.'); return; } save({ ...item, name: name.trim(),category: category, quantity: remaining, quantityUnit, location, expiration: expiration || undefined, estimated: Boolean(expiration) && estimated, updatedAt: new Date().toISOString() }) }; return <div className="modal-backdrop"><div className="modal"><div className="modal-head"><h2>Edit inventory item</h2><button className="close" onClick={close}><X /></button></div><div className="form-grid"><label>Name<input value={name} onChange={e => setName(e.target.value)} /></label>
<label>
    Category
    <select
        value={category}
        onChange={e => setCategory(e.target.value)}
    >
        {[...new Set([
            item.category,
            'Ingredient',
            'Produce',
            'Dairy',
            'Meat',
            'Seafood',
            'Bakery',
            'Grains',
            'Sauce',
            'Beverages',
            'Snacks',
            'Frozen',
            'Scanned item',
            'Other'
        ])].map(c => (
            <option key={c} value={c}>
                {c}
            </option>
        ))}
    </select>
</label>
<label>Current quantity<input type="number" min="0" step="any" value={quantity} onChange={e => setQuantity(e.target.value)} /></label><label>Quantity used<input type="number" min="0" step="any" value={used} onChange={e => setUsed(e.target.value)} /></label><label>Unit<select value={quantityUnit} onChange={e => setQuantityUnit(e.target.value)}>{QUANTITY_UNITS.map(unit => <option key={unit} value={unit}>{unit}</option>)}</select></label><label>Location<select value={location} onChange={e => setLocation(e.target.value as InventoryItem['location'])}><option>Refrigerator</option><option>Freezer</option><option>Pantry</option><option>Other</option></select></label><label>Expiration<input type="date" value={expiration} onChange={e => { setExpiration(e.target.value); if (e.target.value) setEstimated(false) }} /></label></div>
        {estimated && expiration && (
            <button
                type="button"
                className="ghost"
                onClick={() => setEstimated(false)}
            >
                Confirm as exact expiration date
            </button>
        )}
        <p className="muted">The amount used will be subtracted from your current inventory when you save.</p>{estimated && expiration && <div className="success" role="status">This expiration date is currently an estimate. Enter an exact date to replace it.</div>}{error && <div className="error add-inventory-error" role="alert">{error}</div>}<div className="modal-actions"><button className="ghost" onClick={close}>Cancel</button><button className="primary" onClick={submit}>Save changes</button></div></div></div>
}


function AddInventory({
    open,
    close,
    add
}: {
    open: boolean;
    close(): void;
    add: (i: InventoryItem) => void;
}) {
    const [name, setName] = useState('');
    const [category, setCategory] = useState('Ingredient');
    const [quantity, setQuantity] = useState('1');
    const [quantityUnit, setQuantityUnit] = useState('items');
    const [location, setLocation] =
        useState<InventoryItem['location']>('Pantry');

    const [expiration, setExpiration] = useState('');
    const [estimateDays, setEstimateDays] = useState('7');
    const [estimatePrompt, setEstimatePrompt] = useState(false);
    const [error, setError] = useState('');

    if (!open) return null;

    const save = (date?: string, estimated = false) => {
        const amount = Number(quantity);
        if (!name.trim()) { setError('Product name is required.'); return; }
        if (!quantity.trim() || !Number.isFinite(amount) || amount <= 0) { setError('Quantity must be greater than zero.'); return; }
        if (date && !isValidExpirationDate(date)) { setError('Enter a valid expiration date.'); return; }
        add({
            id: crypto.randomUUID(),
            name: name.trim(),
            category,
            quantity: Number(quantity),
            quantityUnit,
            location,
            expiration: date,
            estimated,
            status: 'active',
            householdId: H,
            updatedAt: new Date().toISOString()
        });

        close();
        setName('');
        setCategory('Ingredient');
        setQuantity('1');
        setQuantityUnit('items');
        setLocation('Pantry');
        setExpiration('');
        setEstimateDays('7');
        setEstimatePrompt(false);
        setError('');
    };

    const submit = () => {
        const amount = Number(quantity);

        if (!name.trim()) {
            setError('Product name is required.');
            return;
        }

        if (
            !quantity.trim() ||
            !Number.isFinite(amount) ||
            amount <= 0
        ) {
            setError('Quantity must be greater than zero.');
            return;
        }

        if (
            expiration &&
            !isValidExpirationDate(expiration)
        ) {
            setError('Enter a valid expiration date.');
            return;
        }

        setError('');

        if (!expiration) {
            setEstimatePrompt(true);
            return;
        }

        save(expiration, false);
    };

    const saveEstimate = () => {
        const days = Number(estimateDays);

        if (
            !Number.isInteger(days) ||
            days < 1 ||
            days > 365
        ) {
            setError('Choose an estimate between 1 and 365 days.');
            return;
        }

        const estimatedDate =
            estimateExpirationDate(today(), days);

        save(estimatedDate, true);
    };

    return (
        <div className="modal-backdrop">
            <div className="modal">

                <div className="modal-head">
                    <h2>Add ingredient</h2>
                    <button className="close" onClick={close}>
                        <X/>
                    </button>
                </div>

                <div className="form-grid">

                    <label>
                        Name
                        <input
                            value={name}
                            onChange={e => {
                                setName(e.target.value);
                                setError('');
                            }}
                            autoFocus
                        />
                    </label>

                    <label>
                        Category
                        <select
                            value={category}
                            onChange={e => setCategory(e.target.value)}
                        >
                            {[
                                'Ingredient',
                                'Produce',
                                'Dairy',
                                'Meat',
                                'Seafood',
                                'Bakery',
                                'Grains',
                                'Sauce',
                                'Beverages',
                                'Snacks',
                                'Frozen',
                                'Other'
                            ].map(c => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label>
                        Quantity
                        <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={quantity}
                            onChange={e => setQuantity(e.target.value)}
                        />
                    </label>

                    <label>
                        Unit
                        <select
                            value={quantityUnit}
                            onChange={e => setQuantityUnit(e.target.value)}
                        >
                            {QUANTITY_UNITS.map(unit => (
                                <option key={unit} value={unit}>
                                    {unit}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label>
                        Location
                        <select
                            value={location}
                            onChange={e => setLocation(
                                e.target.value as InventoryItem['location']
                            )}
                        >
                            <option>Refrigerator</option>
                            <option>Freezer</option>
                            <option>Pantry</option>
                            <option>Other</option>
                        </select>
                    </label>

                    <label>
                        Exact expiration date
                        <input
                            type="date"
                            value={expiration}
                            onChange={e => {
                                setExpiration(e.target.value);
                                setEstimatePrompt(false);
                            }}
                        />
                    </label>

                </div>

                {estimatePrompt && (
                    <div className="estimate-prompt">
                        <h3>No expiration date entered</h3>

                        <p>
                            Would you like to estimate how many
                            days this item will last?
                        </p>

                        <label>
                            Estimated days until expiration
                            <select
                                value={estimateDays}
                                onChange={e =>
                                    setEstimateDays(e.target.value)
                                }
                            >
                                {[1, 2, 3, 7, 14, 30, 60, 90].map(days => (
                                    <option key={days} value={days}>
                                        {days} day(s)
                                    </option>
                                ))}
                            </select>
                        </label>

                        <div className="modal-actions">

                            <button
                                className="ghost"
                                onClick={() => setEstimatePrompt(false)}
                            >
                                Go back
                            </button>

                            <button
                                className="ghost"
                                onClick={() => save(undefined, false)}
                            >
                                Save without date
                            </button>

                            <button
                                className="primary"
                                onClick={saveEstimate}
                            >
                                Save estimated date
                            </button>

                        </div>
                    </div>
                )}

                {error && (
                    <div
                        className="error add-inventory-error"
                        role="alert"
                    >
                        {error}
                    </div>
                )}

                {!estimatePrompt && (
                    <button
                        className="primary wide"
                        onClick={submit}
                    >
                        Add to inventory
                    </button>
                )}

            </div>
        </div>
    );
}

declare global{interface Window{BarcodeDetector?:new(o:{formats:string[]})=>{detect:(s:CanvasImageSource)=>Promise<Array<{rawValue:string}>>}}}
function Scanner({add}:{add:(i:InventoryItem)=>void}){const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),timer=useRef<number|null>(null);const[code,setCode]=useState('012345678905'),[name,setName]=useState(''),[message,setMessage]=useState(''),[camera,setCamera]=useState(false),[error,setError]=useState('');useEffect(()=>()=>{if(timer.current)cancelAnimationFrame(timer.current);stream.current?.getTracks().forEach(t=>t.stop())},[]);const stop=()=>{if(timer.current)cancelAnimationFrame(timer.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;setCamera(false)};const start=async()=>{setError('');if(!navigator.mediaDevices?.getUserMedia){setError('Live camera unavailable. Use manual lookup below.');return}try{stream.current=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(video.current){video.current.srcObject=stream.current;await video.current.play()}setCamera(true);if(window.BarcodeDetector){const d=new window.BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e','code_128']});const scan=async()=>{if(video.current&&video.current.readyState>=2){try{const x=await d.detect(video.current);if(x[0]?.rawValue){setCode(x[0].rawValue);setName(x[0].rawValue==='012345678905'?'Campus Tomato Sauce':'');setMessage(`Barcode detected: ${x[0].rawValue}`);return}}catch{}}timer.current=requestAnimationFrame(scan)};timer.current=requestAnimationFrame(scan)}else setMessage('Camera live. BarcodeDetector unavailable; verify manually.')}catch{setError('Camera permission denied or unavailable. Use manual lookup below.')}};const lookup=()=>{if(!/^\d{6,13}$/.test(code)){setMessage('');setError('Enter a 6â€“13 digit barcode.');return;}if(code==='012345678905'){setError('');setName('Campus Tomato Sauce');setMessage('Barcode recognized: Campus Tomato Sauce');return;}setMessage('');setError('No product was found for this barcode. Enter the product name below to add it manually.');setName('')};const submit=()=>{if(!name.trim()){setMessage('');setError('Enter a product name to complete manual entry.');return}add({id:crypto.randomUUID(),name:name.trim(),category:'Scanned item',quantity:1,quantityUnit:'items',location:'Pantry',barcode:code,expiration:undefined,estimated:true,status:'active',householdId:H,updatedAt:new Date().toISOString()});setMessage(`${name.trim()} added to inventory.`);setName('')};return <div className="content scanner-page"><section className="panel"><h2>Live barcode scanner</h2><div className="camera-shell">{camera?<video ref={video} muted playsInline/>:<Camera size={42}/>}</div><div className="scanner-form">{camera?<button className="danger" onClick={stop}>Stop camera</button>:<button className="primary" onClick={start}>Start camera</button>}<label>Barcode<input value={code} onChange={e=>{setCode(e.target.value);setError('')}}/></label><button className="ghost" onClick={lookup}>Look up</button><label>Product name<input value={name} onChange={e=>{setName(e.target.value);if(e.target.value.trim())setError('')}} placeholder="Enter product name for manual entry"/></label><button className="primary" onClick={submit}>Add to inventory</button></div>{error&&<div className="error">{error}</div>}{message&&<div className="success">{message}</div>}</section></div>}

function Card({r,open,toggle}:{r:Recipe;open:(r:Recipe)=>void;toggle:()=>void}){return <article className="recipe-card"><div className="food-image" style={{backgroundImage:r.image?`url(${r.image})`:undefined}}>{r.image&&<img className="food-image-element" src={r.image} alt={r.name}/>}<button className="heart" aria-label={r.saved?'Unsave recipe':'Save recipe'} onClick={toggle}><Heart fill={r.saved?'#e06c75':'none'} color={r.saved?'#e06c75':'white'}/></button></div><div className="card-body"><div className="meta">{r.cuisine} · {r.time} min · {r.difficulty}</div><h3>{r.name}</h3><p className="recipe-description">{r.description&&r.description!=='0'&&r.description!=='0.0'?r.description:'A practical, flavorful recipe designed around your household ingredients.'}</p>{(r.availableIngredients??[]).length>0&&<p className="available-ingredients">Available: {(r.availableIngredients??[]).join(', ')}</p>}{(r.expiringUsed??[]).length>0&&<p className="soon-tag">Use soon: {(r.expiringUsed??[]).join(', ')}</p>}<p className="ingredients">{r.missing?.length?`Missing: ${r.missing.join(', ')}`:'No missing ingredients.'}</p><button className="text-button" onClick={()=>open(r)}>View recipe <span>→</span></button></div></article>}
function ManualShelf({recipes,open,toggle}:{recipes:Recipe[];open:(r:Recipe)=>void;toggle:(r:Recipe)=>void}){return <div className="content"><button className="ghost" onClick={()=>window.location.reload()}>← Back to recipes</button><div className="section-heading"><div><p className="eyebrow">YOUR RECIPES</p><h2>Manually created recipes</h2><p className="muted">Only recipes you created manually are shown here.</p></div></div>{recipes.length?<div className="recipe-grid">{recipes.map(r=><Card key={r.id} r={r} open={open} toggle={()=>toggle(r)}/>)}</div>:<div className="empty panel"><h3>No manual recipes yet</h3><p>Create one from the Inventory page.</p></div>}</div>}
function Saved({recipes,open,toggle}:{recipes:Recipe[];open:(r:Recipe)=>void;toggle:(r:Recipe)=>void}){return <div className="content">{recipes.length?<div className="recipe-grid">{recipes.map(r=><Card key={r.id} r={r} open={open} toggle={()=>toggle(r)}/>)}</div>:<div className="empty"><Heart size={35}/><h3>No saved recipes yet</h3><p>Save a recipe from the recipe details.</p></div>}</div>}
function Detail({r,back,toggle}:{r:Recipe;back:()=>void;toggle:()=>void}){const[cooking,setCooking]=useState(false);const[editing,setEditing]=useState(false);const deleteManual=async()=>{if(!r.source?.id||!window.confirm('Delete this manually created recipe?'))return;const response=await fetch('/api/recipes/manual/'+encodeURIComponent(r.source.id),{method:'DELETE'});if(!response.ok)return;const current=load<Recipe[]>('kt-recipes',[]).filter(item=>item.id!==r.id);localStorage.setItem('kt-recipes',JSON.stringify(current));window.location.reload();};if(editing&&r.source?.provider==='Kitchentory manual recipe')return <EditManualRecipe recipe={r} close={()=>setEditing(false)}/>;return <div className="content detail"><button className="primary" disabled={!r.instructions.length} onClick={()=>setCooking(true)}>Start Cooking</button>{cooking&&<CookingModal recipe={r} onClose={()=>setCooking(false)}/>}<button className="ghost" onClick={back}>← Back</button><div className="detail-grid"><div className="detail-image" style={{backgroundImage:r.image?`url(${r.image})`:undefined}}>{r.image&&<img className="detail-image-element" src={r.image} alt={r.name}/>}</div><div className="detail-info"><div className="meta">{r.cuisine} · {r.time} minutes · {r.servings} servings · {r.difficulty}</div><h2>{r.name}</h2><h3>Ingredients</h3><ul className="detail-list">{r.ingredients.map(i=><li key={i.name}><b>{i.amount}</b> {i.name}</li>)}</ul>{r.optionalIngredients.length>0&&<><h3>Optional ingredients</h3><ul className="detail-list">{r.optionalIngredients.map(i=><li key={i.name}><b>{i.amount}</b> {i.name}</li>)}</ul></>}<h3>Equipment</h3><p>{r.equipment.join(', ')||'No special equipment'}</p><h3>Dietary & allergy information</h3><p><b>Dietary:</b> {r.dietary.join(', ')||'None specified'}<br/><b>Allergens:</b> {r.allergies.join(', ')||'None specified'}</p><h3>Preparation notes</h3><p>{r.notes}</p><h3>Instructions</h3><ol className="instructions">{r.instructions.map((s,i)=><li key={i}><b>Step {i+1}</b><span>{s}</span></li>)}</ol><div className="detail-actions"><button className="ghost" onClick={toggle}><Heart size={17} fill={r.saved?'#e06c75':'none'}/> {r.saved?'Unsave':'Save recipe'}</button>{r.source?.provider==='Kitchentory manual recipe'&&<><button className="ghost" onClick={()=>setEditing(true)}>Edit recipe</button><button className="danger" onClick={deleteManual}>Delete recipe</button></>}</div></div></div></div>}

function SettingsModal({open,settings,close,save,households,selectedHouseholdId,selectHousehold}:{open:boolean;settings:HouseholdSettings;close:()=>void;save:(s:HouseholdSettings)=>void;households:any[];selectedHouseholdId:string;selectHousehold:(id:string)=>void}){
 const[draft,setDraft]=useState(settings);
 useEffect(()=>{if(open)setDraft(settings)},[open,settings,selectedHouseholdId]);
 if(!open)return null;
 const toggle=(field:'dietary'|'allergies'|'cuisines'|'equipment',v:string)=>setDraft({...draft,[field]:draft[field].includes(v)?draft[field].filter(x=>x!==v):[...draft[field],v]});
 const selectedHousehold=households.find(h=>String(h.id)===selectedHouseholdId);
 return <div className="modal-backdrop" role="dialog" aria-modal="true"><div className="modal"><div className="modal-head"><div><p className="eyebrow">ACCOUNT SETTINGS</p><h2>Household preferences</h2><p className="muted">Dietary restrictions and allergies apply only to the selected household.</p></div><button className="close" onClick={close}><X/></button></div>
  {households.length===0?<div className="account-no-household"><div><h3>No household available</h3><p className="muted">Create a household before setting its dietary restrictions and allergies.</p></div></div>:<>
   <label>Apply preferences to<select value={selectedHouseholdId} onChange={e=>selectHousehold(e.target.value)}>{households.map(h=><option key={h.id} value={String(h.id)}>{h.name}</option>)}</select></label>
   {selectedHousehold&&<p className="muted settings-household-context">Editing preferences for <b>{selectedHousehold.name}</b>. Other households keep their own settings.</p>}
   <h3>Dietary restrictions</h3><div className="chips">{['vegan','vegetarian','gluten-free'].map(v=><label className="chip-control" key={v}><input type="checkbox" checked={draft.dietary.includes(v)} onChange={()=>toggle('dietary',v)}/>{v}</label>)}</div>
   <h3>Allergies</h3><div className="chips">{['gluten','dairy','egg','soy','coconut','corn','peanuts','shellfish'].map(v=><label className="chip-control" key={v}><input type="checkbox" checked={draft.allergies.includes(v)} onChange={()=>toggle('allergies',v)}/>{v}</label>)}</div>
   <button className="primary wide" onClick={()=>save({...draft,name:selectedHousehold?.name||draft.name})}>Save settings</button>
  </>}
 </div></div>
}
function Account({user,settings,logout,open,onHouseholdCreated}:{user:any;settings:HouseholdSettings;logout:()=>void;open:()=>void;onHouseholdCreated:(household:any)=>void}){
 const[households,setHouseholds]=useState<any[]>([]);
 const[showCreate,setShowCreate]=useState(false);
 const[editing,setEditing]=useState<any|null>(null);
 const[name,setName]=useState('');
 const[count,setCount]=useState('3');
 const[names,setNames]=useState<string[]>([user.name||'', 'Jordan Lee', 'Taylor Chen']);
 const[memberEmails,setMemberEmails]=useState<string[]>([String(user.email||''), '', '']);
 const[ownerEmail,setOwnerEmail]=useState(String(user.email||''));
 const[editNames,setEditNames]=useState<string[]>([]);
 const[pendingMemberRemoval,setPendingMemberRemoval]=useState<string|null>(null);
 const[inviteEmail,setInviteEmail]=useState('');
 const[invitePhone,setInvitePhone]=useState('');
 const[generatedInvitation,setGeneratedInvitation]=useState<any|null>(null);
 const[invitationMessage,setInvitationMessage]=useState('');
 const[inviteMethod,setInviteMethod]=useState<'email'|'phone'|'link'|'code'|''>('');
 const[inviteModalOpen,setInviteModalOpen]=useState(false);
 const[invitations,setInvitations]=useState<any[]>([]);
 const[error,setError]=useState('');
 const[listError,setListError]=useState('');
 const[busy,setBusy]=useState(false);
 const loadHouseholds=async()=>{
  try{
   const response=await fetch('/api/households?ownerUserId='+encodeURIComponent(String(user.id)));
   const data=await response.json();
   if(!response.ok||!data.success)throw new Error(data.error||'Unable to load your households.');
   setHouseholds(data.households||[]);setListError('');
  }catch(err){setListError(err instanceof Error?err.message:'Unable to load your households.');}
 };
 useEffect(()=>{loadHouseholds()},[user.id]);
 const submit=async(e:React.FormEvent<HTMLFormElement>)=>{
  e.preventDefault();setError('');
  const memberCount=Number(count);
  if(!name.trim())return setError('Enter a household name.');
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim()))return setError('Enter a valid owner email address.');
  if(!Number.isInteger(memberCount)||memberCount<1||memberCount>20)return setError('Enter a whole number between 1 and 20.');
  if(names.length!==memberCount||names.some(member=>!member.trim()))return setError('Enter a name for every household member.');
  if(memberEmails.length!==memberCount||memberEmails.some(email=>! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())))return setError('Enter a valid email address for every household member.');
  if(new Set(memberEmails.map(email=>email.trim().toLowerCase())).size!==memberCount)return setError('Each household member must have a different email address.');
  if(names[0].trim().toLowerCase()!==String(user.name||'').trim().toLowerCase())return setError('The first member must be the account owner.');
  setBusy(true);
  try{
   const response=await fetch('/api/households',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,memberCount,memberNames:names,memberEmails,ownerUserId:user.id,ownerName:user.name,ownerEmail:memberEmails[0].trim()})});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error||'Unable to create household.');
   await loadHouseholds();onHouseholdCreated(data.household);setShowCreate(false);setName('');setCount('3');setNames([user.name||'','Jordan Lee','Taylor Chen']);setMemberEmails([String(user.email||''),'','']);setOwnerEmail(String(user.email||''));
  }catch(err){setError(err instanceof Error?err.message:'Unable to create household right now.');}
  finally{setBusy(false);}
 };
 const changeCount=(value:string)=>{setCount(value);const n=Number(value);if(Number.isInteger(n)&&n>0&&n<=20){setNames(current=>Array.from({length:n},(_,i)=>current[i]||''));setMemberEmails(current=>Array.from({length:n},(_,i)=>current[i]||(i===0?String(user.email||''):'')));}};
 const removeHousehold=async(household:any)=>{
  const confirmed=window.confirm('Delete "'+household.name+'"? This will permanently delete this household and its member list. This cannot be undone.');
  if(!confirmed)return;
  setError('');setBusy(true);
  try{
   const response=await fetch('/api/households/'+household.id,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({ownerUserId:user.id})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to delete household.');
   await loadHouseholds();
   if(String(user.householdId)===String(household.id)){
    const updated={...user,householdId:undefined,role:'member'};
    localStorage.setItem('kt-user',JSON.stringify(updated));
    onHouseholdCreated({id:null,deletedId:household.id,name:'',members:[]});
   }
  }catch(err){setError(err instanceof Error?err.message:'Unable to delete household.')}
  finally{setBusy(false)}
 };
 const beginEdit=async(household:any)=>{
  setEditing(household);setEditNames(household.members.map((member:any)=>member.name));setError('');
  setInviteEmail('');setInvitePhone('');setGeneratedInvitation(null);setInvitationMessage('');setInvitations([]);setInviteMethod('');setInviteModalOpen(false);
  try{const response=await fetch('/api/households/'+household.id+'/invitations?ownerUserId='+encodeURIComponent(String(user.id)));const data=await response.json();if(response.ok&&data.success)setInvitations(data.invitations||[])}catch{}
 };
 const sendInvitation=async()=>{
  setError('');setInvitationMessage('');setGeneratedInvitation(null);
  const payload:any={ownerUserId:user.id,method:inviteMethod};
  if(inviteMethod==='email'){
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim()))return setError('Enter a valid email address.');
   payload.email=inviteEmail.trim();
  }else if(inviteMethod==='phone'){
   if(!/^\+?[1-9][\d\s()-]{6,19}$/.test(invitePhone.trim()))return setError('Enter a valid phone number.');
   payload.phone=invitePhone.trim();
  }else if(!['link','code'].includes(inviteMethod))return setError('Choose an invitation method.');
  setBusy(true);
  try{
   const response=await fetch('/api/households/'+editing.id+'/invitations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to create invitation.');
   const invitation=data.invitation;
   setInvitations(current=>[invitation,...current]);setGeneratedInvitation(invitation);
   const who=invitation.email||invitation.phone||'a shareable invitation';
   setInvitationMessage(data.message+' Expires in 7 days.');
   setInviteEmail('');setInvitePhone('');
  }catch(err){setError(err instanceof Error?err.message:'Unable to create invitation.')}
  finally{setBusy(false)}
 };
 const saveMembers=async(e:React.FormEvent<HTMLFormElement>)=>{
  e.preventDefault();setError('');
  if(editNames.length<1||editNames.length>20||editNames.some(member=>!member.trim()))return setError('Enter between 1 and 20 member names.');
  if(editNames[0].trim().toLowerCase()!==String(user.name||'').trim().toLowerCase())return setError('The first member must remain the household owner.');
  setBusy(true);
  try{
   const response=await fetch('/api/households/'+editing.id+'/members',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({ownerUserId:user.id,memberNames:editNames})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to update members.');
   await loadHouseholds();setEditing(null);
   if(String(user.householdId)===String(data.household.id))onHouseholdCreated(data.household);
  }catch(err){setError(err instanceof Error?err.message:'Unable to update household members.')}
  finally{setBusy(false)}
 };
 return <div className="content account-page">
  <section className="panel account-card">
   <div className="account-profile"><div className="big-avatar">{user.name?.[0]||'?'}</div><div><h2>{user.name}</h2><p className="muted">{user.email}</p><span className="pill">{user.role||'member'} Â· {households.length} household{households.length===1?'':'s'}</span></div></div>
   <section className="account-household">
    <div className="account-section-heading"><div><p className="eyebrow">YOUR SPACES</p><h3>Your households</h3></div><button className="primary" type="button" onClick={()=>{setError('');setOwnerEmail(String(user.email||''));setShowCreate(true)}}>ï¼‹ Create household</button></div>
    {listError&&<div className="error" role="alert">{listError} <button type="button" className="text-button" onClick={loadHouseholds}>Retry</button></div>}{households.length===0?<div className="account-no-household"><div className="household-icon"><House size={23}/></div><div><h3>No households yet</h3><p className="muted">Create a household to organize your kitchen and share it with other members.</p></div></div>:<div className="household-list">{households.map(household=>{const isOwner=Number(household.ownerUserId)===Number(user.id);return <article className="household-list-card" key={household.id}><div className="household-list-heading"><div><h3>{household.name}</h3><p className="muted">{household.members.length} member{household.members.length===1?'':'s'} Â· {isOwner?'Owned by you':'Joined household'}</p></div>{isOwner&&<div className="household-card-actions"><button className="ghost household-edit-button" type="button" disabled={busy} onClick={()=>beginEdit(household)}>Edit members</button><button className="danger household-delete-button" type="button" disabled={busy} onClick={()=>removeHousehold(household)}>Delete household</button></div>}</div><div className="account-members">{household.members.map((member:any)=><div className="account-member" key={member.id}><span className="avatar">{member.name[0]}</span><span>{member.name}</span>{member.role==='owner'&&<span className="member-role">Owner</span>}</div>)}</div></article>})}</div>}
   </section>
   <div className="account-actions"><button className="ghost wide" onClick={open}>Account settings</button><button className="danger wide" onClick={logout}>Log out</button></div>
  </section>
  {showCreate&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setShowCreate(false)}}><section className="modal household-modal" role="dialog" aria-modal="true" aria-labelledby="create-household-title">
   <div className="modal-head"><div><p className="eyebrow">GET STARTED</p><h2 id="create-household-title">Create a household</h2><p className="muted">Give your shared kitchen a name and add its members.</p></div><button className="close" type="button" aria-label="Close" onClick={()=>setShowCreate(false)}>Ã—</button></div>
   <form className="household-form" onSubmit={submit}>
    <label>Household name<input value={name} onChange={e=>setName(e.target.value)} required maxLength={100} placeholder="e.g. Spartan Shared Kitchen"/></label>
    <label>Number of members<input type="number" min="1" max="20" step="1" value={count} onChange={e=>changeCount(e.target.value)} required/></label>
    <div className="household-form-section"><div><h3>Household members</h3><p className="muted">The account owner is listed first.</p></div><span className="household-count">{names.length} people</span></div>
    <div className="household-member-fields">{names.map((member,index)=><div className="household-member-entry" key={index}><label><span>{index===0?'Owner name':`Member ${index+1} name`}</span><input value={member} onChange={e=>setNames(current=>current.map((value,i)=>i===index?e.target.value:value))} required placeholder={index===0?'Your full name':'Member full name'}/></label><label><span>{index===0?'Owner email':`Member ${index+1} email`}</span><input type="email" value={memberEmails[index]||''} onChange={e=>setMemberEmails(current=>current.map((value,i)=>i===index?e.target.value:value))} required placeholder="name@example.com" autoComplete="email"/></label></div>)}</div>
    {error&&<div className="error" role="alert">{error}</div>}
    <div className="household-form-actions"><button className="ghost" type="button" disabled={busy} onClick={()=>setShowCreate(false)}>Cancel</button><button className="primary" type="submit" disabled={busy}>{busy?'Creating...':'Create household'}</button></div>
   </form>
  </section></div>}
  {editing&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setEditing(null)}}><section className="modal household-modal" role="dialog" aria-modal="true" aria-labelledby="edit-household-title">
   <div className="modal-head"><div><p className="eyebrow">HOUSEHOLD SETTINGS</p><h2 id="edit-household-title">Edit members</h2><p className="muted">Update who belongs to {editing.name}.</p></div><button className="close" type="button" aria-label="Close" onClick={()=>setEditing(null)}>Ã—</button></div>
   <form className="household-form" onSubmit={saveMembers}>
    <section className="household-invitation-panel">
     <div className="invite-method-heading">
      <div><h3>Invite a member</h3><p className="muted">Send an invitation to join {editing.name}.</p></div>
      <button className="primary" type="button" onClick={()=>{setInviteMethod('');setInviteModalOpen(true)}}>Send invite</button>
     </div>
     {invitationMessage&&<div className="success" role="status">{invitationMessage}</div>}
     {invitations.length>0&&<div className="household-invitation-list"><h4>Invitations</h4>{invitations.map(invitation=><div className="account-member" key={invitation.id}><span>{invitation.email||invitation.phone||'Shareable invitation'}</span><span className="member-role">{invitation.status}</span><small>Expires {new Date(invitation.expiresAt).toLocaleString()}</small></div>)}</div>}
     {inviteModalOpen&&!['link','code'].includes(inviteMethod)&&<div className="modal-backdrop invite-modal-backdrop" role="presentation" onClick={e=>{if(e.target===e.currentTarget){setInviteModalOpen(false);setInviteMethod('')}}}>
      <div className="modal invite-method-modal" role="dialog" aria-modal="true" aria-labelledby="invite-modal-title">
       <div className="modal-head"><div><p className="eyebrow">HOUSEHOLD INVITATION</p><h2 id="invite-modal-title">{inviteMethod==='email'?'Invite by email':inviteMethod==='phone'?'Invite by phone':inviteMethod==='link'?'Invitation link':inviteMethod==='code'?'Invitation code':'Send an invitation'}</h2><p className="muted">{inviteMethod?'Choose how to continue your invitation.':'Choose how you would like to invite someone to '+editing.name+'.'}</p></div><button className="close" type="button" aria-label="Close invitation options" onClick={()=>{setInviteModalOpen(false);setInviteMethod('')}}>Ã—</button></div>
       {!inviteMethod?<div className="invite-modal-options">
        <button className="invite-option" type="button" onClick={()=>setInviteMethod('email')}><span><b>Email</b><small>Invite using an email address</small></span><span aria-hidden="true">â†’</span></button>
        <button className="invite-option" type="button" onClick={()=>setInviteMethod('phone')}><span><b>Phone</b><small>Invite using a phone number</small></span><span aria-hidden="true">â†’</span></button>
        <button className="invite-option" type="button" onClick={()=>setInviteMethod('link')}><span><b>Invitation link</b><small>Generate a unique shareable link</small></span><span aria-hidden="true">â†’</span></button>
        <button className="invite-option" type="button" onClick={()=>setInviteMethod('code')}><span><b>Invitation code</b><small>Generate a unique code</small></span><span aria-hidden="true">â†’</span></button>
       </div>:inviteMethod==='email'?<div className="invite-modal-content">
        <label>Email address<input type="email" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} placeholder="jordan.lee@kitchentory.test" required/></label>
        <p className="muted">The invitation will remain valid for seven days.</p>
        <div className="household-form-actions"><button className="ghost" type="button" onClick={()=>setInviteMethod('')}>Back</button><button className="primary" type="button" disabled={busy} onClick={sendInvitation}>{busy?'Creating...':'Create email invitation'}</button></div>
       </div>:inviteMethod==='phone'?<div className="invite-modal-content">
        <label>Phone number<input type="tel" value={invitePhone} onChange={e=>setInvitePhone(e.target.value)} placeholder="4085550131" required/></label>
        <p className="muted">A phone invitation will be associated with this household. SMS delivery is not configured locally.</p>
        <div className="household-form-actions"><button className="ghost" type="button" onClick={()=>setInviteMethod('')}>Back</button><button className="primary" type="button" disabled={busy} onClick={sendInvitation}>{busy?'Creating...':'Create phone invitation'}</button></div>
       </div>:<div className="invite-modal-content">
        <p className="muted">Generate a unique {inviteMethod==='link'?'invitation link':'invitation code'} for {editing.name}. It remains valid for seven days.</p>
        <div className="household-form-actions"><button className="ghost" type="button" onClick={()=>setInviteMethod('')}>Back</button><button className="primary" type="button" disabled={busy} onClick={sendInvitation}>{busy?'Generating...':'Generate '+(inviteMethod==='link'?'link':'code')}</button></div>
        {generatedInvitation&&<div className="generated-invitation-result">
         {generatedInvitation.url&&<label>Invitation link<div className="generated-value"><input readOnly value={generatedInvitation.url}/><button className="ghost" type="button" onClick={()=>navigator.clipboard?.writeText(generatedInvitation.url)}>Copy</button></div></label>}
         {generatedInvitation.code&&<label>Invitation code<div className="generated-value"><input readOnly value={generatedInvitation.code}/><button className="ghost" type="button" onClick={()=>navigator.clipboard?.writeText(generatedInvitation.code)}>Copy</button></div></label>}
         <p className="success">Created and associated with {generatedInvitation.householdName}. Expires {new Date(generatedInvitation.expiresAt).toLocaleString()}.</p>
        </div>}
       </div>}

      </div>
     </div>}
    {inviteModalOpen&&inviteMethod==='link'&&<div className="modal-backdrop invite-modal-backdrop" role="presentation" onClick={e=>{if(e.target===e.currentTarget){setInviteModalOpen(false);setInviteMethod('')}}}>
     <div className="modal invite-method-modal" role="dialog" aria-modal="true" aria-labelledby="invite-link-title">
      <div className="modal-head"><div><p className="eyebrow">HOUSEHOLD INVITATION</p><h2 id="invite-link-title">Create invitation link</h2><p className="muted">Generate a unique link for {editing.name}.</p></div><button className="close" type="button" aria-label="Close link invitation" onClick={()=>{setInviteModalOpen(false);setInviteMethod('')}}>Ã—</button></div>
      <p className="muted">This link will be valid for seven days.</p>
      {!generatedInvitation?.url?<div className="household-form-actions"><button className="ghost" type="button" onClick={()=>setInviteMethod('')}>Back to options</button><button className="primary" type="button" disabled={busy} onClick={sendInvitation}>{busy?'Generating...':'Generate link'}</button></div>:<div className="generated-invitation-result"><label>Invitation link<div className="generated-value"><input readOnly value={generatedInvitation.url}/><button className="ghost" type="button" onClick={()=>navigator.clipboard?.writeText(generatedInvitation.url)}>Copy link</button></div></label><p className="success">Link created. Expires {new Date(generatedInvitation.expiresAt).toLocaleString()}.</p><div className="household-form-actions"><button className="primary" type="button" onClick={()=>{setInviteModalOpen(false);setInviteMethod('')}}>Done</button></div></div>}
     </div>
    </div>}
    {inviteModalOpen&&inviteMethod==='code'&&<div className="modal-backdrop invite-modal-backdrop" role="presentation" onClick={e=>{if(e.target===e.currentTarget){setInviteModalOpen(false);setInviteMethod('')}}}>
     <div className="modal invite-method-modal" role="dialog" aria-modal="true" aria-labelledby="invite-code-title">
      <div className="modal-head"><div><p className="eyebrow">HOUSEHOLD INVITATION</p><h2 id="invite-code-title">Create invitation code</h2><p className="muted">Generate a unique code for {editing.name}.</p></div><button className="close" type="button" aria-label="Close code invitation" onClick={()=>{setInviteModalOpen(false);setInviteMethod('')}}>Ã—</button></div>
      <p className="muted">This code will be valid for seven days.</p>
      {!generatedInvitation?.code?<div className="household-form-actions"><button className="ghost" type="button" onClick={()=>setInviteMethod('')}>Back to options</button><button className="primary" type="button" disabled={busy} onClick={sendInvitation}>{busy?'Generating...':'Generate code'}</button></div>:<div className="generated-invitation-result"><label>Invitation code<div className="generated-value"><input readOnly value={generatedInvitation.code}/><button className="ghost" type="button" onClick={()=>navigator.clipboard?.writeText(generatedInvitation.code)}>Copy code</button></div></label><p className="success">Code created. Expires {new Date(generatedInvitation.expiresAt).toLocaleString()}.</p><div className="household-form-actions"><button className="primary" type="button" onClick={()=>{setInviteModalOpen(false);setInviteMethod('')}}>Done</button></div></div>}
     </div>
    </div>}
    </section>
    <div className="household-member-fields edit-member-fields">{editNames.map((member,index)=><div className="editable-member-row" key={index}><label><span>Member {index+1}{index===0?' Â· Owner':''}</span><input value={member} onChange={e=>setEditNames(current=>current.map((value,i)=>i===index?e.target.value:value))} required readOnly={index===0}/></label>{index>0&&<button className="remove-member" type="button" aria-label={'Remove '+member} onClick={()=>setPendingMemberRemoval(member)}>Ã—</button>}</div>)}</div>

    {error&&<div className="error" role="alert">{error}</div>}
    <div className="household-form-actions"><button className="ghost" type="button" disabled={busy} onClick={()=>setEditing(null)}>Cancel</button><button className="primary" type="submit" disabled={busy}>{busy?'Saving...':'Save changes'}</button></div>
   </form>
   {pendingMemberRemoval&&<div className="modal-backdrop invite-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setPendingMemberRemoval(null)}}><section className="modal member-removal-confirm" role="alertdialog" aria-modal="true" aria-labelledby="remove-member-title" aria-describedby="remove-member-description"><div className="modal-head"><div><p className="eyebrow">CONFIRM MEMBER REMOVAL</p><h2 id="remove-member-title">Remove this member?</h2></div><button className="close" type="button" aria-label="Close confirmation" onClick={()=>setPendingMemberRemoval(null)}>Ã—</button></div><p id="remove-member-description">Are you sure you want to remove <strong>{pendingMemberRemoval}</strong> from {editing.name}? They will no longer be listed as a member of this household.</p><div className="household-form-actions"><button className="ghost" type="button" onClick={()=>setPendingMemberRemoval(null)}>Cancel</button><button className="danger" type="button" onClick={()=>{setEditNames(current=>current.filter(member=>member!==pendingMemberRemoval));setPendingMemberRemoval(null)}}>Yes, remove member</button></div></section></div>}
  </section></div>}
 </div>;
}



function CookingModal({recipe,onClose}:{recipe:Recipe;onClose:()=>void}) {
  const [step,setStep] = useState(0);
  const [finished,setFinished] = useState(false);
  const total = recipe.instructions.length;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal cooking-modal">
        <div className="modal-head">
          <div>
            <p className="eyebrow">COOKING MODE</p>
            <h2>{recipe.name}</h2>
          </div>
          <button className="ghost" onClick={onClose}>Close</button>
        </div>

        {finished ? (
          <div>
            <h2>Cooking complete!</h2>
            <p>Enjoy your {recipe.name}.</p>
            <button className="primary" onClick={onClose}>Done</button>
          </div>
        ) : (
          <div>
            <p>Step {step + 1} of {total}</p>
            <progress value={step + 1} max={total} style={{width:'100%'}} />
            <div className="step-card">
              <h3>{recipe.instructions[step]}</h3>
            </div>
            <div className="modal-actions">
              <button className="ghost" disabled={step === 0}
                onClick={()=>setStep(s=>s-1)}>
                Previous
              </button>
              <button className="primary"
                onClick={()=>step === total-1 ? setFinished(true) : setStep(s=>s+1)}>
                {step === total-1 ? 'Finish Cooking' : 'Next Step'}
              </button>
            </div>
            <button className="ghost" onClick={onClose}>
              Exit Cooking Mode
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ExpirationNotifications({items}:{items:InventoryItem[]}){const soon=items.filter(item=>item.status==='active'&&item.quantity>0&&item.expiration).map(item=>({...item,remaining:daysUntil(item.expiration!,today())})).filter(item=>item.remaining>=0&&item.remaining<=2).sort((a,b)=>a.remaining-b.remaining);if(!soon.length)return null;return <aside className="expiration-notifications" role="status" aria-label="Expiration notifications"><div><b>Household expiration alerts</b><span>Shared with household members</span></div><ul>{soon.map(item=><li key={item.id}><strong>{item.name}</strong><span>Expires {new Date(item.expiration!+'T00:00:00').toLocaleDateString()} · {item.remaining===0?'today':`${item.remaining} ${item.remaining===1?'day':'days'} left`}</span></li>)}</ul></aside>}
const decodePushKey=(value:string)=>{const padding='='.repeat((4-value.length%4)%4);const raw=atob((value+padding).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from([...raw].map(char=>char.charCodeAt(0)))};
function PushNotificationButton({items,householdId,userId}:{items:InventoryItem[];householdId:string;userId?:number}){const[busy,setBusy]=useState(false);const[message,setMessage]=useState('');const enable=async()=>{setBusy(true);setMessage('');try{if(!('Notification'in window)||!('serviceWorker'in navigator))throw new Error('Push notifications are not supported by this browser.');if(!householdId)throw new Error('Join a household before enabling push notifications.');const permission=await Notification.requestPermission();if(permission!=='granted')throw new Error('Notification permission was not granted.');const keyResponse=await fetch('/api/push/vapid-public-key');const keyData=await keyResponse.json();if(!keyResponse.ok)throw new Error(keyData.error||'Push notifications are not configured.');const registration=await navigator.serviceWorker.register('/service-worker.js');await registration.update();const activeRegistration=await navigator.serviceWorker.ready;const subscription=await activeRegistration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodePushKey(keyData.publicKey)});const saveResponse=await fetch('/api/push/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({householdId:Number(householdId),userId,subscription})});const saveData=await saveResponse.json();if(!saveResponse.ok)throw new Error(saveData.error||'Unable to enable push notifications.');const products=items.filter(item=>item.status==='active'&&item.quantity>0&&item.expiration).map(item=>({...item,daysUntilExpiration:daysUntil(item.expiration!,today()),expirationDate:item.expiration}));await fetch('/api/push/notify-expiring',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({householdId:Number(householdId),products})});setMessage('Push notifications enabled for this household.');}catch(error){setMessage(error instanceof Error?error.message:'Unable to enable push notifications.');}finally{setBusy(false)}};return <div className="push-notification-control"><button className="ghost" type="button" onClick={enable} disabled={busy}>{busy?'Enabling…':'Enable push notifications'}</button>{message&&<small>{message}</small>}</div>}
function PasswordField({value,onChange,autoComplete,label}:{value:string;onChange:(value:string)=>void;autoComplete:string;label:string}){const[visible,setVisible]=useState(false);return <span className="password-field"><input value={value} onChange={e=>onChange(e.target.value)} type={visible?'text':'password'} autoComplete={autoComplete} required/><button type="button" className="password-toggle" aria-label={visible?`Hide ${label}`:`Show ${label}`} onClick={()=>setVisible(current=>!current)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></span>}
function PhotoCapture({onPhoto}:{onPhoto:(photo:string)=>void}){const video=useRef<HTMLVideoElement|null>(null);const stream=useRef<MediaStream|null>(null);const[open,setOpen]=useState(false);const[error,setError]=useState('');const stop=()=>{stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;setOpen(false)};const start=async()=>{setError('');if(!navigator.mediaDevices?.getUserMedia){setError('Camera access is not available in this browser.');return;}try{stream.current=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});setOpen(true);}catch(err){setError(err instanceof Error?err.message:'Camera permission was denied.');}};useEffect(()=>{if(open&&video.current&&stream.current)video.current.srcObject=stream.current;return()=>stream.current?.getTracks().forEach(track=>track.stop())},[open]);const capture=()=>{if(!video.current)return;const canvas=document.createElement('canvas');canvas.width=video.current.videoWidth||1200;canvas.height=video.current.videoHeight||900;canvas.getContext('2d')?.drawImage(video.current,0,0,canvas.width,canvas.height);onPhoto(canvas.toDataURL('image/jpeg',0.8));stop()};return <><button className="primary photo-picker" type="button" onClick={start}>Take photo</button>{error&&<small className="error">{error}</small>}{open&&<div className="camera-capture-backdrop"><div className="camera-capture"><video ref={video} autoPlay playsInline muted/><div className="modal-actions"><button className="ghost" type="button" onClick={stop}>Cancel</button><button className="primary" type="button" onClick={capture}>Use this photo</button></div></div></div>}</>}
function EditManualRecipe({recipe,close}:{recipe:Recipe;close():void}){const[title,setTitle]=useState(recipe.name),[ingredients,setIngredients]=useState(recipe.ingredients.map(item=>item.name).join(', ')),[dietary,setDietary]=useState(recipe.dietary),[allergens,setAllergens]=useState(recipe.allergies),[equipment,setEquipment]=useState(recipe.equipment),[instructions,setInstructions]=useState(recipe.instructions.join('\n')),[image,setImage]=useState(recipe.image||''),[error,setError]=useState(''),[saving,setSaving]=useState(false);const flip=(value:string,setter:React.Dispatch<React.SetStateAction<string[]>>)=>setter(current=>current.includes(value)?current.filter(item=>item!==value):[...current,value]);const save=async()=>{const steps=instructions.split(/\r?\n/).map(step=>step.trim()).filter(Boolean);const names=ingredients.split(',').map(value=>value.trim()).filter(Boolean);if(!title.trim()){setError('Recipe title is missing. Please enter a title before saving.');return;}if(!steps.length){setError('Add at least one instruction before saving.');return;}setSaving(true);setError('');try{const response=await fetch('/api/recipes/manual/'+encodeURIComponent(recipe.source?.id||''),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:title.trim(),ingredients:names,instructions:steps,dietary,allergens,equipment,image})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to update recipe.');const updated={...data.recipe,saved:recipe.saved};const current=load<Recipe[]>('kt-recipes',[]).map(item=>item.id===recipe.id?updated:item);localStorage.setItem('kt-recipes',JSON.stringify(current));window.location.reload();}catch(err){setError(err instanceof Error?err.message:'Unable to update recipe.');}finally{setSaving(false);}};return <div className="modal-backdrop"><div className="modal manual-recipe-modal"><div className="modal-head"><h2>Edit recipe</h2><button className="close" type="button" onClick={close}><X/></button></div><label>Recipe title<input autoFocus value={title} onChange={e=>setTitle(e.target.value)}/></label><div className="manual-photo-field"><span>Recipe photo</span><div className="manual-photo-actions"><label className="ghost photo-picker">Choose photo<input type="file" accept="image/*" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{setImage(await readRecipePhoto(file))}catch(err){setError(err instanceof Error?err.message:'Unable to add photo.')}}}/></label><PhotoCapture onPhoto={setImage}/></div>{image&&<img className="manual-photo-preview" src={image} alt="Manual recipe preview"/>}</div><label>Ingredients<input value={ingredients} onChange={e=>setIngredients(e.target.value)} placeholder="Separate ingredients with commas"/><small className="muted">Use the current inventory names where possible.</small></label><fieldset><legend>Dietary restrictions</legend><div className="manual-options">{['vegetarian','vegan'].map(option=><label key={option}><input type="checkbox" checked={dietary.includes(option)} onChange={()=>flip(option,setDietary)}/><span>{option}</span></label>)}</div></fieldset><fieldset><legend>Allergens to avoid</legend><div className="manual-options">{['peanuts','tree nuts','dairy','eggs','gluten','soy','fish','shellfish'].map(option=><label key={option}><input type="checkbox" checked={allergens.includes(option)} onChange={()=>flip(option,setAllergens)}/><span>{option}</span></label>)}</div></fieldset><fieldset><legend>Equipment required</legend><div className="manual-options">{['Stovetop','Oven','Pan','Pot','Blender','Grill','Baking sheet'].map(option=><label key={option}><input type="checkbox" checked={equipment.includes(option)} onChange={()=>flip(option,setEquipment)}/><span>{option}</span></label>)}</div></fieldset><label>Instructions<textarea rows={8} value={instructions} onChange={e=>setInstructions(e.target.value)}/></label>{error&&<div className="error" role="alert">{error}</div>}<div className="modal-actions"><button className="ghost" type="button" onClick={close}>Cancel</button><button className="primary" type="button" onClick={save} disabled={saving}>{saving?'Saving…':'Save changes'}</button></div></div></div>}
function ManualRecipeV2({activeIngredients,close}:{activeIngredients:InventoryItem[];close():void}){const[title,setTitle]=useState(''),[selected,setSelected]=useState<string[]>([]),[dietary,setDietary]=useState<string[]>([]),[allergens,setAllergens]=useState<string[]>([]),[equipment,setEquipment]=useState<string[]>([]),[instructions,setInstructions]=useState(''),[image,setImage]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false);const diets=['Vegetarian','Vegan'];const allergyOptions=['Peanuts','Tree nuts','Dairy','Eggs','Gluten','Soy','Fish','Shellfish'];const equipmentOptions=['Stovetop','Oven','Pan','Pot','Blender','Grill','Baking sheet'];const flip=(value:string,setter:React.Dispatch<React.SetStateAction<string[]>>)=>setter(current=>current.includes(value)?current.filter(item=>item!==value):[...current,value]);const save=async()=>{if(!title.trim()){setError('Recipe title is missing. Please enter a title before saving.');return;}const steps=instructions.split(/\r?\n/).map(step=>step.trim()).filter(Boolean);if(!steps.length){setError('Add at least one instruction before saving.');return;}setSaving(true);setError('');try{const response=await fetch('/api/recipes/manual',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:title.trim(),ingredients:selected,instructions:steps,dietary:dietary.map(value=>value.toLowerCase()),allergens:allergens.map(value=>value.toLowerCase()),equipment,image})});const data=await response.json();if(!response.ok)throw new Error(data.message||'Unable to save recipe.');const recipe={...data.recipe,saved:true};const current=load<Recipe[]>('kt-recipes',[]).filter(item=>item.source?.id||item.source?.provider);localStorage.setItem('kt-recipes',JSON.stringify([...current,recipe]));window.location.reload();}catch(err){setError(err instanceof Error?err.message:'Unable to save recipe.');}finally{setSaving(false);}};return <div className="modal-backdrop"><div className="modal manual-recipe-modal"><div className="modal-head"><h2>Create recipe manually</h2><button className="close" type="button" onClick={close}><X/></button></div><label>Recipe title<input autoFocus value={title} onChange={e=>{setTitle(e.target.value);if(e.target.value.trim())setError('')}} placeholder="e.g. Spinach pasta"/></label><div className="manual-photo-field"><span>Recipe photo</span><div className="manual-photo-actions"><label className="ghost photo-picker">Choose photo<input type="file" accept="image/*" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{setImage(await readRecipePhoto(file))}catch(err){setError(err instanceof Error?err.message:'Unable to add photo.')}}}/></label><PhotoCapture onPhoto={setImage}/></div>{image&&<img className="manual-photo-preview" src={image} alt="Manual recipe preview"/>}</div><fieldset><legend>Ingredients from current inventory</legend>{activeIngredients.length?activeIngredients.map(item=><label className="ingredient-row" key={item.id}><input type="checkbox" checked={selected.includes(item.name)} onChange={()=>flip(item.name,setSelected)}/><span><b>{item.name}</b><small>{item.quantity} {item.quantityUnit||'items'}</small></span></label>):<p className="muted">No active inventory ingredients available.</p>}</fieldset><fieldset><legend>Dietary restrictions</legend><div className="manual-options">{diets.map(option=><label key={option}><input type="checkbox" checked={dietary.includes(option)} onChange={()=>flip(option,setDietary)}/><span>{option}</span></label>)}</div></fieldset><fieldset><legend>Allergens to avoid</legend><div className="manual-options">{allergyOptions.map(option=><label key={option}><input type="checkbox" checked={allergens.includes(option)} onChange={()=>flip(option,setAllergens)}/><span>{option}</span></label>)}</div></fieldset><fieldset><legend>Equipment required</legend><div className="manual-options">{equipmentOptions.map(option=><label key={option}><input type="checkbox" checked={equipment.includes(option)} onChange={()=>flip(option,setEquipment)}/><span>{option}</span></label>)}</div></fieldset><label>Instructions<textarea rows={7} value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="Enter one step per line"/></label>{error&&<div className="error" role="alert">{error}</div>}<div className="modal-actions"><button className="ghost" type="button" onClick={close}>Cancel</button><button className="primary" type="button" onClick={save} disabled={saving}>{saving?'Saving…':'Save recipe'}</button></div></div></div>}
function ManualRecipe({activeIngredients,close}:{activeIngredients:InventoryItem[];close():void}){const[title,setTitle]=useState(''),[selected,setSelected]=useState<string[]>([]),[instructions,setInstructions]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false);const save=async()=>{if(!title.trim()){setError('Recipe title is missing. Please enter a title before saving.');return;}const steps=instructions.split(/\r?\n/).map(step=>step.trim()).filter(Boolean);if(!steps.length){setError('Add at least one instruction before saving.');return;}setSaving(true);setError('');try{const response=await fetch('/api/recipes/manual',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:title.trim(),ingredients:selected,instructions:steps})});const data=await response.json();if(!response.ok)throw new Error(data.message||'Unable to save recipe.');const recipe={...data.recipe,saved:true};const current=load<Recipe[]>('kt-recipes',[]).filter(item=>item.source?.id||item.source?.provider);localStorage.setItem('kt-recipes',JSON.stringify([...current,recipe]));window.location.reload();}catch(err){setError(err instanceof Error?err.message:'Unable to save recipe.');}finally{setSaving(false);}};return <div className="modal-backdrop"><div className="modal manual-recipe-modal"><div className="modal-head"><h2>Create recipe</h2><button className="close" type="button" onClick={close}><X/></button></div><label>Recipe title<input autoFocus value={title} onChange={e=>{setTitle(e.target.value);if(e.target.value.trim())setError('')}} placeholder="e.g. Spinach pasta"/></label><fieldset><legend>Ingredients from current inventory</legend>{activeIngredients.length?activeIngredients.map(item=><label className="ingredient-row" key={item.id}><input type="checkbox" checked={selected.includes(item.name)} onChange={()=>setSelected(current=>current.includes(item.name)?current.filter(name=>name!==item.name):[...current,item.name])}/><span><b>{item.name}</b><small>{item.quantity} {item.quantityUnit||'items'}</small></span></label>):<p className="muted">No active inventory ingredients available.</p>}</fieldset><label>Instructions<textarea rows={7} value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="Enter one step per line"/></label>{error&&<div className="error" role="alert">{error}</div>}<div className="modal-actions"><button className="ghost" type="button" onClick={close}>Cancel</button><button className="primary" type="button" onClick={save} disabled={saving}>{saving?'Saving…':'Save recipe'}</button></div></div></div>}


createRoot(document.getElementById('root')!).render(<App />);
