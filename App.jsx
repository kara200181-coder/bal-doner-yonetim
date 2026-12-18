import { useEffect, useMemo, useState } from 'react'
import './App.css'
import { supabase } from './supabase'

const emptyData = { sales: [], customers: [], expenses: [], inventory: [], employees: [], shifts: [], payments: [] }
const money = value => Number(value || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺'
const today = () => new Date().toISOString().slice(0, 10)
const dateText = value => value ? new Date(value + 'T12:00:00').toLocaleDateString('tr-TR') : '—'
const uid = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`

function App() {
  const [session, setSession] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [page, setPage] = useState('dashboard')
  const [data, setData] = useState(emptyData)
  const [dataLoading, setDataLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (session) loadAll()
    else setData(emptyData)
  }, [session])

  const tableMap = { customers:'bal_customers', sales:'bal_sales', expenses:'bal_expenses', inventory:'bal_inventory', employees:'bal_employees', shifts:'bal_shifts', payments:'bal_credit_payments' }
  const notify = text => setMessage(text)
  async function loadAll() {
    setDataLoading(true)
    const keys = Object.keys(tableMap)
    const results = await Promise.all(keys.map(key => supabase.from(tableMap[key]).select('*').order('created_at', { ascending: true })))
    const failed = results.find(result => result.error)
    if (failed) { setMessage('Supabase veri hatası: ' + failed.error.message); setDataLoading(false); return }
    const next = {}
    keys.forEach((key, i) => {
      next[key] = (results[i].data || []).map(row => ({
        ...row,
        name: row.full_name || row.name,
        payment: row.payment,
        customerId: row.customer_id || '',
        employeeId: row.employee_id || '',
        startDate: row.start_date || '',
        date: row.sale_date || row.expense_date || row.shift_date || row.payment_date || row.start_date || row.created_at?.slice(0,10) || today()
      }))
    })
    setData({ ...emptyData, ...next })
    setDataLoading(false)
  }
  async function add(key, item) {
    let row = {}
    if (key === 'customers') row = { name:item.name, phone:item.phone, note:item.note || null }
    if (key === 'sales') row = { sale_date:item.date || today(), amount:Number(item.amount), payment:item.payment, customer_id:item.customerId || null, description:item.description || null }
    if (key === 'expenses') row = { expense_date:item.date || today(), title:item.title, category:item.category || 'Genel', amount:Number(item.amount), method:item.method || 'Nakit' }
    if (key === 'inventory') row = { name:item.name, quantity:Number(item.quantity), unit:item.unit, minimum:Number(item.minimum || 0) }
    if (key === 'employees') row = { name:item.name, role:item.role || 'Çalışan', phone:item.phone || null, start_date:item.startDate || null }
    if (key === 'shifts') row = { employee_id:item.employeeId || null, shift_date:item.date || today(), shift:item.shift, note:item.note || null }
    if (key === 'payments') row = { customer_id:item.customerId, payment_date:item.date || today(), amount:Number(item.amount), method:item.method || 'cash', description:item.description || null }
    const { error } = await supabase.from(tableMap[key]).insert(row)
    if (error) { notify('Kayıt hatası: ' + error.message); return false }
    await loadAll()
    return true
  }
  async function remove(key, id) {
    const { error } = await supabase.from(tableMap[key]).delete().eq('id', id)
    if (error) { notify('Silme hatası: ' + error.message); return }
    await loadAll()
    notify('Kayıt silindi.')
  }

  async function login(e) {
    e.preventDefault(); setBusy(true); setMessage('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setMessage('Giriş başarısız: ' + error.message)
  }
  async function logout() { await supabase.auth.signOut() }

  const todaySales = data.sales.filter(x => x.date === today())
  const todayExpenses = data.expenses.filter(x => x.date === today())
  const sum = (items, key = 'amount') => items.reduce((n, x) => n + Number(x[key] || 0), 0)
  const revenue = sum(todaySales)
  const expenseTotal = sum(todayExpenses)
  const customerBalance = customerId => sum(data.sales.filter(x => x.payment === 'credit' && x.customerId === customerId)) - sum(data.payments.filter(x => x.customerId === customerId))
  const allDebt = data.customers.reduce((n, c) => n + Math.max(0, customerBalance(c.id)), 0)
  const nav = [
    ['dashboard', '◫', 'Genel Bakış'], ['cash', '₺', 'Kasa ve Ciro'], ['expenses', '↗', 'Giderler'],
    ['stock', '▤', 'Stok Yönetimi'], ['staff', '♙', 'Personel'], ['credit', '▣', 'Veresiye / Alacaklar'], ['reports', '▥', 'Raporlar']
  ]

  if (!session) return <div className="login-screen"><form className="login-box" onSubmit={login}>
    <div className="login-brand"><div className="doner-logo"><img src="/bal-doner-logo.png" alt="Bal Döner" /></div>
      <h1>BAL DÖNER</h1><div className="brand-since">2013’DEN BERİ</div><div className="login-subtitle">YÖNETİM PANELİ</div><p>İşletme yönetim sistemine giriş yap</p></div>
    <label>E-posta adresi</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="E-posta adresin" required />
    <label>Şifre</label><input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Şifren" required />
    <button disabled={busy}>{busy ? 'Giriş yapılıyor...' : 'Giriş yap'}</button>{message && <p className="form-message">{message}</p>}
  </form></div>

  return <div className="app">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">B</div><div><h2>BAL DÖNER</h2><small>İŞLETME YÖNETİMİ</small></div></div>
      <div className="nav-label">ÇALIŞMA ALANI</div>
      <nav>{nav.map(([id, icon, label]) => <a key={id} className={page === id ? 'active' : ''} onClick={() => { setPage(id); setMessage('') }}><span>{icon}</span>{label}</a>)}</nav>
      <div className="sidebar-bottom"><div><i className="online-dot" /> Sistem bağlantısı aktif</div><small>BAL DÖNER © 2026</small><button className="logout-button" onClick={logout}>Çıkış yap</button></div>
    </aside>

    <main className="main">
      <header className="topbar"><div><div className="eyebrow">İŞLETME KONTROL MERKEZİ</div><h1>{nav.find(x => x[0] === page)?.[2]} <span className="gold-dot">.</span></h1>
        <p>Bal Döner işletme performansı ve günlük operasyonlar.</p></div><div className="topbar-right"><div className="date-chip">◷　{new Date().toLocaleDateString('tr-TR')}</div><div className="profile"><div className="profile-avatar">B</div><div><strong>Yönetici</strong><small>İşletme hesabı</small></div></div></div></header>
      {dataLoading && <div className="notice">Supabase verileri yükleniyor...</div>}{message && <div className="notice">{message}</div>}

      {page === 'dashboard' && <><section className="hero"><div><div className="hero-tag">✦　GÜNLÜK PERFORMANS</div><h2>İşletmen kontrol altında.</h2><p>Bugünün satışlarını ve işletme durumunu tek ekrandan takip et.</p></div><div className="hero-emblem">B</div></section>
        <div className="section-heading"><div><span>01 / FİNANSAL DURUM</span><h2>Bugünün özeti</h2></div><div className="live-label"><i /> CANLI VERİ</div></div>
        <section className="cards">
          <Metric title="TOPLAM GÜNLÜK CİRO" value={money(revenue)} icon="₺" foot={`${todaySales.length} satış kaydı`} />
          <Metric title="GÜNLÜK GİDER" value={money(expenseTotal)} icon="↘" foot={`${todayExpenses.length} gider kaydı`} />
          <Metric title="TAHMİNİ NET" value={money(revenue - expenseTotal)} icon="◇" foot="Ciro − gider" />
          <Metric title="AÇIK VERESİYE" value={money(allDebt)} icon="▣" foot={`${data.customers.length} müşteri`} />
        </section>
        <div className="content-grid"><section className="panel"><PanelTitle eyebrow="02 / SON HAREKETLER" title="Son satışlar" count={`${data.sales.length} kayıt`} />
          <DataTable headers={['TARİH', 'AÇIKLAMA', 'ÖDEME', 'TUTAR']} rows={data.sales.slice().reverse().slice(0, 7).map(s => [dateText(s.date), s.description || 'Satış kaydı', paymentName(s.payment), money(s.amount)])} empty="Henüz satış kaydı yok." /></section>
          <section className="panel"><PanelTitle eyebrow="03 / HIZLI BAKIŞ" title="Ödeme dağılımı" />
            {['cash','card','external','credit'].map(k => <div className="summary-line" key={k}><span>{paymentName(k)}</span><strong>{money(sum(todaySales.filter(s => s.payment === k)))}</strong></div>)}
            <div className="summary-line"><span>Personel</span><strong>{data.employees.length} kişi</strong></div><div className="summary-line"><span>Stok kalemi</span><strong>{data.inventory.length} ürün</strong></div>
          </section></div></>}

      {page === 'cash' && <><SectionHead title="Kasa ve Ciro" desc="Günlük satış ve tahsilat kayıtlarını buradan gir." />
        <div className="content-grid"><section className="panel sale-panel"><PanelTitle eyebrow="01 / GÜNLÜK KAYIT" title="Yeni satış / tahsilat" />
          <SaleForm customers={data.customers} onSave={item => { add('sales', { ...item, date: today() }).then(ok => ok && notify('Satış kaydedildi.')) }} /></section>
          <section className="panel"><PanelTitle eyebrow="02 / BUGÜN" title="Kasa özeti" />
            {['cash','card','external','credit'].map(k => <div className="summary-line" key={k}><span>{paymentName(k)}</span><strong>{money(sum(todaySales.filter(s => s.payment === k)))}</strong></div>)}
            <div className="summary-line total-line"><span>Toplam ciro</span><strong>{money(revenue)}</strong></div></section></div>
        <section className="panel section-panel"><PanelTitle eyebrow="03 / İŞLEM GEÇMİŞİ" title="Satış kayıtları" /><DataTable headers={['TARİH','AÇIKLAMA','ÖDEME','TUTAR','İŞLEM']} rows={data.sales.slice().reverse().map(s => [dateText(s.date), s.description || 'Satış kaydı', paymentName(s.payment), money(s.amount), <button className="text-button" onClick={() => remove('sales', s.id)}>Sil</button>])} empty="Henüz satış kaydı yok." /></section></>}

      {page === 'expenses' && <><SectionHead title="Gider Yönetimi" desc="İşletmenin günlük giderlerini ve ödeme türlerini kaydet." />
        <div className="content-grid"><section className="panel sale-panel"><PanelTitle eyebrow="01 / GİDER GİRİŞİ" title="Yeni gider ekle" />
          <ExpenseForm onSave={item => { add('expenses', { ...item, date: today() }).then(ok => ok && notify('Gider kaydedildi.')) }} /></section>
          <section className="panel"><PanelTitle eyebrow="02 / TOPLAM" title="Gider özeti" /><div className="big-number red-text">{money(sum(data.expenses))}</div><p className="muted">Kayıtlı tüm giderler</p><div className="summary-line"><span>Bugünkü gider</span><strong>{money(expenseTotal)}</strong></div></section></div>
        <section className="panel section-panel"><PanelTitle eyebrow="03 / KAYITLAR" title="Gider geçmişi" /><DataTable headers={['TARİH','GİDER','KATEGORİ','ÖDEME','TUTAR','']} rows={data.expenses.slice().reverse().map(x => [dateText(x.date), x.title, x.category, x.method, money(x.amount), <button className="text-button" onClick={() => remove('expenses', x.id)}>Sil</button>])} empty="Henüz gider girilmedi." /></section></>}

      {page === 'stock' && <><SectionHead title="Stok Yönetimi" desc="Ürün miktarlarını ve kritik stok seviyelerini takip et." />
        <section className="panel"><PanelTitle eyebrow="01 / ÜRÜN KARTI" title="Stok ürünü ekle" /><StockForm onSave={item => { add('inventory', item).then(ok => ok && notify('Stok ürünü eklendi.')) }} /></section>
        <section className="panel section-panel"><PanelTitle eyebrow="02 / ENVANTER" title="Stok listesi" count={`${data.inventory.length} ürün`} /><DataTable headers={['ÜRÜN','MİKTAR','BİRİM','KRİTİK SEVİYE','DURUM','']} rows={data.inventory.map(x => [x.name, x.quantity, x.unit, x.minimum, Number(x.quantity) <= Number(x.minimum) ? <span className="status-low">Stok az</span> : <span className="status-ok">Normal</span>, <button className="text-button" onClick={() => remove('inventory', x.id)}>Sil</button>])} empty="Henüz stok ürünü eklenmedi." /></section></>}

      {page === 'staff' && <><SectionHead title="Personel Yönetimi" desc="Çalışan kartlarını ve vardiya planını takip et." />
        <section className="panel"><PanelTitle eyebrow="01 / PERSONEL KAYDI" title="Yeni personel ekle" /><StaffForm onSave={item => { add('employees', item).then(ok => ok && notify('Personel eklendi.')) }} /></section>
        <section className="panel section-panel"><PanelTitle eyebrow="02 / EKİP" title="Personel listesi" count={`${data.employees.length} kişi`} /><DataTable headers={['AD SOYAD','GÖREV','TELEFON','BAŞLANGIÇ','']} rows={data.employees.map(x => [x.name, x.role, x.phone || '—', dateText(x.startDate), <button className="text-button" onClick={() => remove('employees', x.id)}>Sil</button>])} empty="Henüz personel eklenmedi." /></section>
        <section className="panel section-panel"><PanelTitle eyebrow="03 / VARDİYA" title="Vardiya kaydı" /><ShiftForm employees={data.employees} onSave={item => { add('shifts', item).then(ok => ok && notify('Vardiya kaydedildi.')) }} />
          <DataTable headers={['TARİH','PERSONEL','VARDİYA','NOT','']} rows={data.shifts.slice().reverse().map(x => [dateText(x.date), data.employees.find(e => e.id === x.employeeId)?.name || 'Personel silinmiş', x.shift, x.note || '—', <button className="text-button" onClick={() => remove('shifts', x.id)}>Sil</button>])} empty="Henüz vardiya kaydı yok." /></section></>}

      {page === 'credit' && <><SectionHead title="Veresiye / Alacaklar" desc="Müşterileri, borçları ve tahsilatları takip et." />
        <div className="content-grid"><section className="panel sale-panel"><PanelTitle eyebrow="01 / MÜŞTERİ KAYDI" title="Yeni müşteri ekle" />
          <CustomerForm onSave={item => { add('customers', item).then(ok => ok && notify('Müşteri eklendi.')) }} /></section>
          <section className="panel"><PanelTitle eyebrow="02 / CARİ ÖZET" title="Açık alacaklar" /><div className="big-number">{money(allDebt)}</div><p className="muted">{data.customers.length} kayıtlı müşteri</p><div className="divider-line" /><DebtForm customers={data.customers} onSave={item => { add('sales', { ...item, payment: 'credit', date: today(), description: item.description || 'Veresiye borç kaydı' }).then(ok => ok && notify('Müşteri borcu kaydedildi.')) }} /></section></div>
        <section className="panel section-panel"><PanelTitle eyebrow="03 / CARİ LİSTE" title="Müşteriler ve bakiyeler" count={`${data.customers.length} müşteri`} />
          <DataTable headers={['MÜŞTERİ','TELEFON','TOPLAM BORÇ','TAHSİLAT','KALAN']} rows={data.customers.map(c => { const debt = sum(data.sales.filter(s => s.payment === 'credit' && s.customerId === c.id)); const paid = sum(data.payments.filter(p => p.customerId === c.id)); return [c.name, c.phone, money(debt), money(paid), <strong className={debt-paid > 0 ? 'red-text' : 'green-text'}>{money(debt-paid)}</strong>] })} empty="Henüz müşteri kaydı yok." /></section>
        <section className="panel section-panel"><PanelTitle eyebrow="04 / TAHSİLAT" title="Müşteriden ödeme al" /><PaymentForm customers={data.customers} onSave={item => { add('payments', { ...item, date: today() }).then(ok => ok && notify('Tahsilat kaydedildi.')) }} />
          <DataTable headers={['TARİH','MÜŞTERİ','YÖNTEM','AÇIKLAMA','TUTAR','']} rows={data.payments.slice().reverse().map(p => [dateText(p.date), data.customers.find(c => c.id === p.customerId)?.name || '—', paymentName(p.method), p.description || 'Tahsilat', money(p.amount), <button className="text-button" onClick={() => remove('payments', p.id)}>Sil</button>])} empty="Henüz tahsilat yok." /></section></>}

      {page === 'reports' && <><SectionHead title="Raporlar" desc="Kayıtlı satış ve giderlerin dönemsel özeti." />
        <section className="cards"><Metric title="TOPLAM SATIŞ" value={money(sum(data.sales))} icon="₺" foot={`${data.sales.length} kayıt`} /><Metric title="TOPLAM GİDER" value={money(sum(data.expenses))} icon="↘" foot={`${data.expenses.length} kayıt`} /><Metric title="SATIŞ − GİDER" value={money(sum(data.sales)-sum(data.expenses))} icon="◇" foot="Kayıtlı veriler üzerinden" /><Metric title="AÇIK ALACAK" value={money(allDebt)} icon="▣" foot="Tahsil edilmemiş veresiye" /></section>
        <section className="panel section-panel"><PanelTitle eyebrow="01 / ÖDEME DAĞILIMI" title="Satışların ödeme türüne göre dağılımı" />{['cash','card','external','credit'].map(k => <div className="summary-line" key={k}><span>{paymentName(k)}</span><strong>{money(sum(data.sales.filter(s => s.payment === k)))}</strong></div>)}</section>
        <section className="panel section-panel"><PanelTitle eyebrow="02 / SONUÇ" title="Veri notu" /><p className="muted">Bu rapor, bu tarayıcıda kaydedilen satış, gider ve tahsilat kayıtlarını kullanır. Veriler henüz Supabase'e aktarılmıyor.</p></section></>}
      <footer className="footer">BAL DÖNER <span>•</span> İŞLETME YÖNETİM SİSTEMİ <span>•</span> 2026</footer>
    </main>
  </div>
}

function paymentName(k) { return ({ cash: 'Nakit', card: 'Normal POS', external: 'Harici Gelir', credit: 'Veresiye' })[k] || k }
function SectionHead({ title, desc }) { return <div className="section-heading page-heading"><div><span>BAL DÖNER / YÖNETİM</span><h2>{title}</h2><p>{desc}</p></div></div> }
function PanelTitle({ eyebrow, title, count }) { return <div className="panel-heading"><div><span>{eyebrow}</span><h2>{title}</h2></div>{count && <span className="count-pill">{count}</span>}</div> }
function Metric({ title, value, icon, foot }) { return <div className="card"><div className="card-top"><span>{title}</span><span className="metric-icon">{icon}</span></div><h2>{value}</h2><div className="card-foot"><span>{foot}</span></div></div> }
function DataTable({ headers, rows, empty }) { return <div className="table-wrap"><table><thead><tr>{headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{rows.length ? rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>) : <tr><td className="empty" colSpan={headers.length}>{empty}</td></tr>}</tbody></table></div> }

function Fields({ children, onSubmit }) { return <form className="data-form" onSubmit={onSubmit}>{children}</form> }
function Field({ label, children }) { return <label className="field"><span>{label}</span>{children}</label> }
function SaveButton({ children = 'Kaydet' }) { return <button className="primary-button" type="submit">{children}</button> }

function SaleForm({ customers, onSave }) {
  const [amount,setAmount]=useState(''), [payment,setPayment]=useState('cash'), [customerId,setCustomerId]=useState(''), [description,setDescription]=useState('')
  return <Fields onSubmit={e=>{e.preventDefault();onSave({amount:Number(amount),payment,customerId:payment==='credit'?customerId:'',description});setAmount('');setDescription('');setCustomerId('')}}>
    <Field label="Tutar (TL)"><input type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required /></Field>
    <Field label="Ödeme yöntemi"><select value={payment} onChange={e=>setPayment(e.target.value)}><option value="cash">Nakit</option><option value="card">Normal POS</option><option value="external">Harici Gelir</option><option value="credit">Veresiye</option></select></Field>
    {payment==='credit' && <Field label="Müşteri"><select value={customerId} onChange={e=>setCustomerId(e.target.value)} required><option value="">Müşteri seç</option>{customers.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></Field>}
    <Field label="Açıklama"><input value={description} onChange={e=>setDescription(e.target.value)} placeholder="İsteğe bağlı" /></Field><SaveButton>Satışı kaydet</SaveButton>
  </Fields>
}
function CustomerForm({ onSave }) {
  const [name,setName]=useState(''),[phone,setPhone]=useState(''),[note,setNote]=useState('')
  return <Fields onSubmit={e=>{e.preventDefault();onSave({name:name.trim(),phone:phone.trim(),note});setName('');setPhone('');setNote('')}}>
    <Field label="Ad soyad"><input value={name} onChange={e=>setName(e.target.value)} required placeholder="Müşteri adı soyadı" /></Field><Field label="Telefon"><input type="tel" value={phone} onChange={e=>setPhone(e.target.value)} required placeholder="05xx xxx xx xx" /></Field><Field label="Not"><input value={note} onChange={e=>setNote(e.target.value)} placeholder="İsteğe bağlı" /></Field><SaveButton>Müşteriyi kaydet</SaveButton>
  </Fields>
}
function DebtForm({ customers, onSave }) {
  const [customerId,setCustomerId]=useState(''),[amount,setAmount]=useState(''),[description,setDescription]=useState('')
  return <Fields onSubmit={e=>{e.preventDefault();onSave({customerId,amount:Number(amount),description});setAmount('');setDescription('')}}>
    <Field label="Borç yazılacak müşteri"><select value={customerId} onChange={e=>setCustomerId(e.target.value)} required><option value="">Müşteri seç</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field><Field label="Borç tutarı (TL)"><input type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required /></Field><Field label="Açıklama"><input value={description} onChange={e=>setDescription(e.target.value)} /></Field><SaveButton>Borç kaydet</SaveButton>
  </Fields>
}
function PaymentForm({ customers, onSave }) {
  const [customerId,setCustomerId]=useState(''),[amount,setAmount]=useState(''),[method,setMethod]=useState('cash'),[description,setDescription]=useState('')
  return <Fields onSubmit={e=>{e.preventDefault();onSave({customerId,amount:Number(amount),method,description});setAmount('');setDescription('')}}>
    <Field label="Müşteri"><select value={customerId} onChange={e=>setCustomerId(e.target.value)} required><option value="">Müşteri seç</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field><Field label="Tahsilat tutarı (TL)"><input type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required /></Field><Field label="Tahsilat yöntemi"><select value={method} onChange={e=>setMethod(e.target.value)}><option value="cash">Nakit</option><option value="card">Normal POS</option></select></Field><Field label="Açıklama"><input value={description} onChange={e=>setDescription(e.target.value)} /></Field><SaveButton>Tahsilatı kaydet</SaveButton>
  </Fields>
}
function ExpenseForm({ onSave }) {
  const [title,setTitle]=useState(''),[category,setCategory]=useState('Genel'),[amount,setAmount]=useState(''),[method,setMethod]=useState('Nakit')
  return <Fields onSubmit={e=>{e.preventDefault();onSave({title,category,amount:Number(amount),method});setTitle('');setAmount('')}}>
    <Field label="Gider adı"><input value={title} onChange={e=>setTitle(e.target.value)} required placeholder="Örn. Tavuk alımı" /></Field><Field label="Kategori"><select value={category} onChange={e=>setCategory(e.target.value)}>{['Genel','Ürün / Hammadde','Personel','Kira','Elektrik / Su / Doğalgaz','Ulaşım','Bakım / Onarım','Diğer'].map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Tutar (TL)"><input type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required /></Field><Field label="Ödeme yöntemi"><select value={method} onChange={e=>setMethod(e.target.value)}><option>Nakit</option><option>POS</option><option>Havale</option><option>Diğer</option></select></Field><SaveButton>Gideri kaydet</SaveButton>
  </Fields>
}
function StockForm({ onSave }) {
  const [name,setName]=useState(''),[quantity,setQuantity]=useState(''),[unit,setUnit]=useState('kg'),[minimum,setMinimum]=useState('0')
  return <Fields onSubmit={e=>{e.preventDefault();onSave({name,quantity:Number(quantity),unit,minimum:Number(minimum)});setName('');setQuantity('')}}>
    <Field label="Ürün adı"><input value={name} onChange={e=>setName(e.target.value)} required placeholder="Örn. Tavuk" /></Field><Field label="Miktar"><input type="number" min="0" step="0.01" value={quantity} onChange={e=>setQuantity(e.target.value)} required /></Field><Field label="Birim"><select value={unit} onChange={e=>setUnit(e.target.value)}>{['kg','adet','litre','paket','koli'].map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Kritik stok seviyesi"><input type="number" min="0" step="0.01" value={minimum} onChange={e=>setMinimum(e.target.value)} /></Field><SaveButton>Ürünü ekle</SaveButton>
  </Fields>
}
function StaffForm({ onSave }) {
  const [name,setName]=useState(''),[role,setRole]=useState('Çalışan'),[phone,setPhone]=useState(''),[startDate,setStartDate]=useState(today())
  return <Fields onSubmit={e=>{e.preventDefault();onSave({name,role,phone,startDate});setName('');setPhone('')}}>
    <Field label="Ad soyad"><input value={name} onChange={e=>setName(e.target.value)} required /></Field><Field label="Görev"><select value={role} onChange={e=>setRole(e.target.value)}><option>Çalışan</option><option>Paketçi</option><option>Tezgâhçı</option><option>Stajyer</option><option>Yönetici</option></select></Field><Field label="Telefon"><input value={phone} onChange={e=>setPhone(e.target.value)} /></Field><Field label="İşe başlangıç"><input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} /></Field><SaveButton>Personeli ekle</SaveButton>
  </Fields>
}
function ShiftForm({ employees, onSave }) {
  const [employeeId,setEmployeeId]=useState(''),[date,setDate]=useState(today()),[shift,setShift]=useState('08:00–16:00'),[note,setNote]=useState('')
  return <Fields onSubmit={e=>{e.preventDefault();onSave({employeeId,date,shift,note});setNote('')}}>
    <Field label="Personel"><select value={employeeId} onChange={e=>setEmployeeId(e.target.value)} required><option value="">Personel seç</option>{employees.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select></Field><Field label="Tarih"><input type="date" value={date} onChange={e=>setDate(e.target.value)} /></Field><Field label="Vardiya"><select value={shift} onChange={e=>setShift(e.target.value)}><option>08:00–16:00</option><option>16:00–00:00</option><option>İzinli</option></select></Field><Field label="Not"><input value={note} onChange={e=>setNote(e.target.value)} /></Field><SaveButton>Vardiyayı kaydet</SaveButton>
  </Fields>
}

export default App
