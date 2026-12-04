"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Product = {id:string;name:string;category:string;price:number;barcode:string|null;active:boolean};
type CartLine = {product:Product;qty:number};
type Profile = {role:"admin"|"cashier";full_name:string|null};
const rupiah = (n:number) => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n||0);

export default function Home() {
  const [session,setSession] = useState<any>(null);
  const [profile,setProfile] = useState<Profile|null>(null);
  const [products,setProducts] = useState<Product[]>([]);
  const [cart,setCart] = useState<CartLine[]>([]);
  const [tab,setTab] = useState("Kasir");
  const [query,setQuery] = useState("");
  const [barcode,setBarcode] = useState("");
  const [payment,setPayment] = useState("cash");
  const [paid,setPaid] = useState("");
  const [discount,setDiscount] = useState("0");
  const [message,setMessage] = useState("");
  const [orders,setOrders] = useState<any[]>([]);
  const [expenses,setExpenses] = useState<any[]>([]);
  const [menuName,setMenuName] = useState("");
  const [menuPrice,setMenuPrice] = useState("");
  const [menuBarcode,setMenuBarcode] = useState("");
  const [menuCategory,setMenuCategory] = useState("Makanan");
  const [expenseName,setExpenseName] = useState("");
  const [expenseAmount,setExpenseAmount] = useState("");

  const subtotal = cart.reduce((s,x)=>s+x.product.price*x.qty,0);
  const total = Math.max(0,subtotal-Math.max(0,Number(discount)||0));
  const filtered = products.filter(p=>p.active && (p.name.toLowerCase().includes(query.toLowerCase()) || (p.barcode||"").includes(query)));

  async function loadAll() {
    const {data:{session:s}} = await supabase.auth.getSession();
    setSession(s);
    if (!s) return;
    const [{data:prof},{data:prod},{data:ord},{data:exp}] = await Promise.all([
      supabase.from("profiles").select("role,full_name").eq("id",s.user.id).single(),
      supabase.from("products").select("id,name,category,price,barcode,active").eq("active",true).order("name"),
      supabase.from("orders").select("id,order_no,total,status,created_at").order("created_at",{ascending:false}).limit(50),
      supabase.from("expenses").select("id,description,amount,created_at").order("created_at",{ascending:false}).limit(50)
    ]);
    setProfile(prof as Profile|null); setProducts((prod||[]) as Product[]);
    setOrders(ord||[]); setExpenses(exp||[]);
  }
  useEffect(()=>{loadAll(); const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>loadAll()); return ()=>subscription.unsubscribe();},[]);

  async function signIn(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setMessage("");
    const f=new FormData(e.currentTarget);
    const {error}=await supabase.auth.signInWithPassword({email:String(f.get("email")),password:String(f.get("password"))});
    if(error) setMessage(error.message); else await loadAll();
  }
  async function addByBarcode() {
    const p=products.find(x=>x.barcode===barcode);
    if(!p){setMessage("Barcode tidak ditemukan.");return;}
    addProduct(p); setBarcode("");
  }
  function addProduct(p:Product) {
    setCart(old=>{const found=old.find(x=>x.product.id===p.id);return found?old.map(x=>x.product.id===p.id?{...x,qty:x.qty+1}:x):[...old,{product:p,qty:1}];});
  }
  async function checkout() {
    setMessage("");
    if(!cart.length){setMessage("Keranjang masih kosong.");return;}
    if(payment==="cash" && Number(paid)<total){setMessage("Uang diterima kurang.");return;}
    const items=cart.map(x=>({product_id:x.product.id,quantity:x.qty,unit_price:x.product.price}));
    const {data,error}=await supabase.rpc("create_order",{p_items:items,p_discount:Number(discount)||0,p_payment_method:payment,p_amount_paid:payment==="cash"?Number(paid):total});
    if(error){setMessage(error.message);return;}
    setMessage(`Transaksi berhasil. Nomor pesanan: ${data}`);
    setCart([]);setPaid("");setDiscount("0");await loadAll();
  }
  async function addMenu(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const {error}=await supabase.from("products").insert({name:menuName,category:menuCategory,price:Number(menuPrice),barcode:menuBarcode||null});
    setMessage(error?error.message:"Menu berhasil ditambahkan.");
    if(!error){setMenuName("");setMenuPrice("");setMenuBarcode("");await loadAll();}
  }
  async function addExpense(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const {error}=await supabase.from("expenses").insert({description:expenseName,amount:Number(expenseAmount)});
    setMessage(error?error.message:"Biaya tersimpan.");
    if(!error){setExpenseName("");setExpenseAmount("");await loadAll();}
  }
  const isAdmin=profile?.role==="admin";
  const report=useMemo(()=>orders.reduce((a,o)=>a+Number(o.total),0),[orders]);

  if(!session) return <main className="login"><section className="panel"><div className="brand">🍽️ RESTO POS</div><p>Masuk untuk mengelola restoran</p><form onSubmit={signIn}><label>Email<input name="email" type="email" required placeholder="admin@resto.id"/></label><label>Password<input name="password" type="password" required/></label><button>Masuk</button></form>{message&&<p className="notice">{message}</p>}<small>Akun dibuat melalui Supabase Auth. Admin harus diberi role admin pada tabel profiles.</small></section></main>;

  return <main className="shell">
    <header><div><div className="brand">🍽️ RESTO POS</div><small>{profile?.full_name||session.user.email} · {profile?.role||"user"}</small></div><button className="secondary" onClick={()=>supabase.auth.signOut()}>Keluar</button></header>
    <nav>{["Kasir","Pesanan","Menu","Laporan",...(isAdmin?["Biaya","Pengaturan"]:[])].map(x=><button className={tab===x?"selected":"secondary"} key={x} onClick={()=>setTab(x)}>{x}</button>)}</nav>
    {message&&<div className="notice">{message}<button className="link" onClick={()=>setMessage("")}>Tutup</button></div>}
    {tab==="Kasir"&&<div className="columns">
      <section className="panel"><h2>Menu</h2><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nama menu..."/><div className="barcode"><input value={barcode} onChange={e=>setBarcode(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addByBarcode()} placeholder="Scan / ketik barcode"/><button onClick={addByBarcode}>Tambah</button></div><div className="products">{filtered.map(p=><button className="product" key={p.id} onClick={()=>addProduct(p)}><b>{p.name}</b><span>{p.category}</span><strong>{rupiah(p.price)}</strong></button>)}</div></section>
      <section className="panel"><h2>Keranjang</h2>{cart.length===0?<p className="muted">Belum ada item.</p>:cart.map(x=><div className="cartline" key={x.product.id}><div><b>{x.product.name}</b><small>{rupiah(x.product.price)} × {x.qty}</small></div><div className="stepper"><button onClick={()=>setCart(old=>old.flatMap(y=>y.product.id===x.product.id?(y.qty===1?[]:[{...y,qty:y.qty-1}]):[y]))}>−</button>{x.qty}<button onClick={()=>setCart(old=>old.map(y=>y.product.id===x.product.id?{...y,qty:y.qty+1}:y))}>+</button></div></div>)}<label>Diskon (Rp)<input type="number" min="0" value={discount} onChange={e=>setDiscount(e.target.value)}/></label><div className="total"><span>Total</span><b>{rupiah(total)}</b></div><label>Metode pembayaran<select value={payment} onChange={e=>setPayment(e.target.value)}><option value="cash">Tunai</option><option value="qris">QRIS</option><option value="debit">Kartu debit</option><option value="transfer">Transfer</option></select></label>{payment==="cash"&&<label>Uang diterima<input type="number" value={paid} onChange={e=>setPaid(e.target.value)} placeholder="Jumlah uang"/></label>}<button className="checkout" disabled={!cart.length} onClick={checkout}>Selesaikan pembayaran</button><button className="secondary full" onClick={()=>window.print()}>Cetak tampilan / struk</button></section>
    </div>}
    {tab==="Pesanan"&&<section className="panel"><h2>Riwayat Pesanan</h2>{orders.map(o=><div className="record" key={o.id}><div><b>{o.order_no}</b><small>{new Date(o.created_at).toLocaleString("id-ID")}</small></div><strong>{rupiah(Number(o.total))}</strong><span>{o.status}</span></div>)}</section>}
    {tab==="Menu"&&<section className="panel"><h2>Daftar Menu</h2>{isAdmin&&<form className="inlineform" onSubmit={addMenu}><input required value={menuName} onChange={e=>setMenuName(e.target.value)} placeholder="Nama menu"/><select value={menuCategory} onChange={e=>setMenuCategory(e.target.value)}><option>Makanan</option><option>Minuman</option><option>Lainnya</option></select><input required type="number" min="1" value={menuPrice} onChange={e=>setMenuPrice(e.target.value)} placeholder="Harga jual"/><input value={menuBarcode} onChange={e=>setMenuBarcode(e.target.value)} placeholder="Barcode (opsional)"/><button>Tambah menu</button></form>}{products.map(p=><div className="record" key={p.id}><div><b>{p.name}</b><small>{p.category} · {p.barcode||"Tanpa barcode"}</small></div><strong>{rupiah(p.price)}</strong></div>)}</section>}
    {tab==="Laporan"&&<section className="panel"><h2>Ringkasan Penjualan</h2><div className="metric"><small>Omzet 50 transaksi terakhir</small><b>{rupiah(report)}</b></div><p className="muted">Laporan laba rugi lengkap memakai HPP bahan baku dan biaya operasional yang dicatat pada modul Biaya. Untuk laporan periode akuntansi, tambahkan filter tanggal sesuai kebutuhan.</p></section>}
    {tab==="Biaya"&&isAdmin&&<section className="panel"><h2>Biaya Operasional</h2><form className="inlineform" onSubmit={addExpense}><input required value={expenseName} onChange={e=>setExpenseName(e.target.value)} placeholder="Contoh: gas, listrik, sewa"/><input required type="number" min="1" value={expenseAmount} onChange={e=>setExpenseAmount(e.target.value)} placeholder="Nominal Rp"/><button>Simpan biaya</button></form>{expenses.map(e=><div className="record" key={e.id}><span>{e.description}</span><b>{rupiah(Number(e.amount))}</b></div>)}</section>}
    {tab==="Pengaturan"&&isAdmin&&<section className="panel"><h2>Pengaturan & keamanan</h2><p>Pengguna dan hak akses dikelola melalui Supabase Auth serta tabel profiles. Jangan pernah menaruh service-role key di browser.</p><p>Aktifkan RLS dan gunakan kebijakan SQL yang disertakan sebelum aplikasi dipakai untuk transaksi nyata.</p></section>}
    <footer>RESTO POS · Web app · Data disimpan di Supabase setelah konfigurasi</footer>
  </main>;
}
