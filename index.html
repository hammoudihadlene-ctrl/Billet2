mon-site-maquillage/
├── package.json
├── .gitignore
├── server.js
├── seed.js
└── public/
    ├── index.html
    ├── live.html
    ├── boutique.html
    ├── admin.html
    ├── succes.html
    └── mentions-legales.html
{
  "name": "maquillage-live",
  "version": "1.0.0",
  "main": "server.js",
  "scripts": { "start": "node server.js" },
  "dependencies": {
    "express": "^4.19.2",
    "stripe": "^16.0.0",
    "dotenv": "^16.4.5",
    "mongoose": "^8.4.0",
    "express-rate-limit": "^7.2.0"
  }
}
node_modules/
.env
STRIPE_SECRET_KEY=sk_test_ta_cle
STRIPE_WEBHOOK_SECRET=whsec_ta_cle
BASE_URL=https://ton-site.onrender.com
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/maquillage
ADMIN_USER=admin
ADMIN_PASS=motdepasse_long_et_unique
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const rateLimit = require('express-rate-limit');

const app = express();

mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ MongoDB connecté'))
  .catch(err => console.error('❌ MongoDB:', err));

const Produit = mongoose.model('Produit', new mongoose.Schema({
  nom: { type: String, required: true },
  prixCentimes: { type: Number, required: true },
  stock: { type: Number, required: true, default: 0 },
  referenceCPNP: String,
  actif: { type: Boolean, default: true }
}));

const Commande = mongoose.model('Commande', new mongoose.Schema({
  numero: { type: String, required: true, unique: true, index: true },
  produitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Produit', required: true },
  quantite: { type: Number, required: true, default: 1 },
  montantCentimes: { type: Number, required: true },
  statut: { type: String, enum: ['en_attente', 'payee', 'annulee'], default: 'en_attente' },
  sessionStripeId: String,
  clientNom: String,
  creeLe: { type: Date, default: Date.now },
  payeLe: Date
}));

app.use((req, res, next) => {
  if (req.originalUrl === '/webhook') return next();
  express.json()(req, res, next);
});
app.use(express.static('public'));

function authAdmin(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Basic ')) {
    res.set('WWW-Authenticate', 'Basic realm="Admin"');
    return res.status(401).send('Authentification requise');
  }
  const [user, pass] = Buffer.from(auth.split(' ')[1], 'base64').toString().split(':');
  if (user === process.env.ADMIN_USER && pass === process.env.ADMIN_PASS) return next();
  return res.status(401).send('Identifiants invalides');
}

app.get('/admin', authAdmin, (req, res) => res.sendFile(__dirname + '/public/admin.html'));

app.get('/api/produits', authAdmin, async (req, res) => {
  try { res.json(await Produit.find({ actif: true })); }
  catch { res.status(500).json({ erreur: 'Erreur serveur' }); }
});

app.post('/api/produits', authAdmin, async (req, res) => {
  try {
    const { nom, prixCentimes, stock, referenceCPNP } = req.body;
    res.json(await Produit.create({ nom, prixCentimes, stock, referenceCPNP }));
  } catch { res.status(500).json({ erreur: 'Erreur serveur' }); }
});

app.get('/api/produits-publics', async (req, res) => {
  try {
    const produits = await Produit.find({ actif: true }).select('nom prixCentimes stock').limit(1000);
    res.json(produits);
  } catch { res.status(500).json({ erreur: 'Erreur serveur' }); }
});

app.post('/api/creer-commande', authAdmin, async (req, res) => {
  try {
    const { produitId, quantite = 1, clientNom } = req.body;
    const produit = await Produit.findById(produitId);
    if (!produit || !produit.actif) return res.status(404).json({ erreur: 'Produit introuvable' });
    if (produit.stock < quantite) return res.status(400).json({ erreur: 'Stock insuffisant' });

    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const random = Math.floor(1000 + Math.random() * 9000);
    const numero = 'CMD-' + date + '-' + random;

    const commande = await Commande.create({
      numero, produitId: produit._id, quantite,
      montantCentimes: produit.prixCentimes * quantite, clientNom
    });
    res.json({ numeroCommande: commande.numero, montant: commande.montantCentimes / 100 });
  } catch (err) { console.error(err); res.status(500).json({ erreur: 'Erreur serveur' }); }
});

const limitePaiement = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });

app.post('/api/creer-paiement', limitePaiement, async (req, res) => {
  try {
    const { numeroCommande } = req.body;
    const commande = await Commande.findOne({ numero: numeroCommande }).populate('produitId');
    if (!commande) return res.status(404).json({ erreur: 'Numéro inconnu' });
    if (commande.statut === 'payee') return res.status(400).json({ erreur: 'Déjà payée' });
    if (commande.produitId.stock < commande.quantite) return res.status(400).json({ erreur: 'Stock épuisé' });

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'eur',
          product_data: { name: commande.produitId.nom },
          unit_amount: commande.produitId.prixCentimes,
        },
        quantity: commande.quantite,
      }],
      mode: 'payment',
      metadata: { numero_commande: commande.numero },
      success_url: process.env.BASE_URL + '/succes.html?numero=' + commande.numero,
      cancel_url: process.env.BASE_URL + '/live.html',
    });

    commande.sessionStripeId = session.id;
    await commande.save();
    res.json({ url: session.url });
  } catch (err) { console.error(err); res.status(500).json({ erreur: 'Erreur paiement' }); }
});

app.post('/api/acheter-produit', limitePaiement, async (req, res) => {
  try {
    const { produitId, quantite = 1 } = req.body;
    const produit = await Produit.findById(produitId);
    if (!produit || !produit.actif) return res.status(404).json({ erreur: 'Produit introuvable' });
    if (produit.stock < quantite) return res.status(400).json({ erreur: 'Stock épuisé' });

    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const random = Math.floor(1000 + Math.random() * 9000);
    const numero = 'CMD-' + date + '-' + random;

    const commande = await Commande.create({
      numero, produitId: produit._id, quantite,
      montantCentimes: produit.prixCentimes * quantite
    });

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'eur',
          product_data: { name: produit.nom },
          unit_amount: produit.prixCentimes,
        },
        quantity: quantite,
      }],
      mode: 'payment',
      metadata: { numero_commande: commande.numero },
      success_url: process.env.BASE_URL + '/succes.html?numero=' + commande.numero,
      cancel_url: process.env.BASE_URL + '/boutique.html',
    });

    commande.sessionStripeId = session.id;
    await commande.save();
    res.json({ url: session.url });
  } catch (err) { console.error(err); res.status(500).json({ erreur: 'Erreur paiement' }); }
});

app.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('❌ Webhook signature:', err.message);
    return res.status(400).send('Webhook Error: ' + err.message);
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const numero = session.metadata.numero_commande;
    try {
      const commande = await Commande.findOne({ numero }).populate('produitId');
      if (!commande || commande.statut === 'payee') return res.json({ received: true });

      const majStock = await Produit.findOneAndUpdate(
        { _id: commande.produitId._id, stock: { $gte: commande.quantite } },
        { $inc: { stock: -commande.quantite } },
        { new: true }
      );
      if (!majStock) {
        commande.statut = 'annulee';
        await commande.save();
        return res.json({ received: true });
      }
      commande.statut = 'payee';
      commande.payeLe = new Date();
      await commande.save();
      console.log('✅ Commande ' + numero + ' payée. Stock restant: ' + majStock.stock);
    } catch (err) { console.error('❌ Webhook:', err); }
  }
  res.json({ received: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('🚀 Serveur sur le port ' + PORT));
require('dotenv').config();
const mongoose = require('mongoose');

const Produit = mongoose.model('Produit', new mongoose.Schema({
  nom: String, prixCentimes: Number, stock: Number, actif: Boolean
}));

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  await Produit.deleteMany({});
  const noms = ['Palette', 'Rouge à lèvres', 'Fond de teint', 'Mascara', 'Blush', 'Highlighter', 'Eyeliner', 'Gloss'];
  const docs = [];
  for (let i = 1; i <= 1000; i++) {
    docs.push({
      nom: noms[i % noms.length] + ' #' + i,
      prixCentimes: 500 + (i % 50) * 100,
      stock: 10 + (i % 20),
      actif: true
    });
  }
  await Produit.insertMany(docs);
  console.log('✅ 1000 produits insérés');
  process.exit(0);
});
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Live Makeup</title>
  <style>
    :root { --bleu:#0055A4; --blanc:#FFFFFF; --rouge:#EF4135; --gris:#F4F6F8; --texte:#1a1a1a; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; background:var(--gris); color:var(--texte); min-height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:20px; }
    .bandeau { display:flex; height:6px; width:100%; max-width:420px; border-radius:6px 6px 0 0; overflow:hidden; }
    .bandeau span { flex:1; }
    .bandeau .b { background:var(--bleu); }
    .bandeau .w { background:var(--blanc); border-top:1px solid #e0e0e0; border-bottom:1px solid #e0e0e0; }
    .bandeau .r { background:var(--rouge); }
    .carte { background:var(--blanc); width:100%; max-width:420px; border-radius:0 0 16px 16px; box-shadow:0 10px 30px rgba(0,0,0,0.08); padding:40px 30px; text-align:center; }
    .logo { font-size:26px; font-weight:700; letter-spacing:1px; margin-bottom:8px; }
    .logo .bleu { color:var(--bleu); }
    .logo .rouge { color:var(--rouge); }
    .sous-titre { color:#666; font-size:14px; margin-bottom:30px; }
    .btn { display:block; width:100%; padding:18px; font-size:16px; font-weight:600; border:none; border-radius:10px; cursor:pointer; margin-top:14px; text-decoration:none; color:var(--blanc); transition:transform 0.1s; }
    .btn-live { background:var(--rouge); }
    .btn-live:active { transform:scale(0.98); }
    .btn-boutique { background:var(--bleu); }
    .btn-boutique:active { transform:scale(0.98); }
    .btn small { display:block; font-size:12px; font-weight:400; opacity:0.85; margin-top:4px; }
    .footer { margin-top:24px; font-size:12px; color:#999; text-align:center; }
    .footer a { color:var(--bleu); text-decoration:none; }
    .mentions { margin-top:16px; padding-top:16px; border-top:1px solid #eee; font-size:11px; color:#aaa; line-height:1.5; }
  </style>
</head>
<body>
  <div class="bandeau"><span class="b"></span><span class="w"></span><span class="r"></span></div>
  <div class="carte">
    <div class="logo"><span class="bleu">LIVE</span> <span class="rouge">MAKEUP</span></div>
    <div class="sous-titre">Choisis ton mode d'achat</div>

    <a href="/live.html" class="btn btn-live">
      🎥 Commande LIVE
      <small>J'ai reçu un numéro pendant le live</small>
    </a>

    <a href="/boutique.html" class="btn btn-boutique">
      🛍️ Boutique
      <small>Parcourir tous les produits</small>
    </a>

    <div class="footer">
      Paiement sécurisé via Stripe
      <div class="mentions">
        <a href="/mentions-legales.html">Mentions légales</a> ·
        <a href="/mentions-legales.html#cgv">CGV</a> ·
        <a href="/mentions-legales.html#rgpd">Données personnelles</a>
        <br>
        © 2026 Live Makeup — Tous droits réservés
      </div>
    </div>
  </div>
</body>
</html>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Commande LIVE — Live Makeup</title>
  <style>
    :root { --bleu:#0055A4; --blanc:#FFFFFF; --rouge:#EF4135; --gris:#F4F6F8; --texte:#1a1a1a; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; background:var(--gris); min-height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:20px; color:var(--texte); }
    .bandeau { display:flex; height:6px; width:100%; max-width:420px; border-radius:6px 6px 0 0; overflow:hidden; }
    .bandeau span { flex:1; }
    .bandeau .b { background:var(--bleu); }
    .bandeau .w { background:var(--blanc); border-top:1px solid #e0e0e0; border-bottom:1px solid #e0e0e0; }
    .bandeau .r { background:var(--rouge); }
    .carte { background:var(--blanc); width:100%; max-width:420px; border-radius:0 0 16px 16px; box-shadow:0 10px 30px rgba(0,0,0,0.08); padding:40px 30px; text-align:center; }
    .logo { font-size:22px; font-weight:700; letter-spacing:1px; margin-bottom:8px; }
    .logo .bleu { color:var(--bleu); }
    .logo .rouge { color:var(--rouge); }
    .sous-titre { color:#666; font-size:14px; margin-bottom:30px; }
    label { display:block; text-align:left; font-size:13px; font-weight:600; color:#444; margin-bottom:8px; text-transform:uppercase; letter-spacing:0.5px; }
    input[type="text"] { width:100%; padding:14px 16px; font-size:16px; border:2px solid #e0e0e0; border-radius:10px; outline:none; text-align:center; letter-spacing:1px; font-family:monospace; }
    input[type="text"]:focus { border-color:var(--bleu); }
    button { width:100%; margin-top:20px; padding:16px; font-size:16px; font-weight:600; color:var(--blanc); background:var(--rouge); border:none; border-radius:10px; cursor:pointer; }
    button:active { transform:scale(0.98); }
    button:disabled { background:#aaa; cursor:not-allowed; }
    #message { margin-top:18px; font-size:14px; font-weight:600; color:var(--rouge); min-height:20px; }
    .retour { display:inline-block; margin-top:24px; font-size:13px; color:var(--bleu); text-decoration:none; }
    .mentions { margin-top:16px; padding-top:16px; border-top:1px solid #eee; font-size:11px; color:#aaa; line-height:1.5; }
    .mentions a { color:var(--bleu); text-decoration:none; }
  </style>
</head>
<body>
  <div class="bandeau"><span class="b"></span><span class="w"></span><span class="r"></span></div>
  <div class="carte">
    <div class="logo"><span class="bleu">LIVE</span> <span class="rouge">MAKEUP</span></div>
    <div class="sous-titre">Paiement de ta commande LIVE</div>
    <label for="numero">Numéro de commande</label>
    <input type="text" id="numero" placeholder="CMD-20261127-001" autocomplete="off">
    <button id="btn" onclick="payer()">Régler ma commande</button>
    <div id="message"></div>
    <a href="/" class="retour">← Retour à l'accueil</a>
    <div class="mentions">
      Paiement sécurisé via Stripe · <a href="/mentions-legales.html">Mentions légales</a>
      <br>© 2026 Live Makeup
    </div>
  </div>
  <script>
    async function payer() {
      const numero = document.getElementById('numero').value.trim();
      const msg = document.getElementById('message');
      const btn = document.getElementById('btn');
      msg.textContent = '';
      if (!numero) { msg.textContent = 'Entre ton numéro de commande.'; return; }
      btn.disabled = true; btn.textContent = 'Vérification…';
      try {
        const r = await fetch('/api/creer-paiement', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ numeroCommande: numero })
        });
        const d = await r.json();
        if (!r.ok) { msg.textContent = d.erreur || 'Numéro introuvable.'; btn.disabled=false; btn.textContent='Régler ma commande'; return; }
        window.location.href = d.url;
      } catch (e) {
        msg.textContent = 'Erreur de connexion. Réessaie.';
        btn.disabled=false; btn.textContent='Régler ma commande';
      }
    }
  </script>
</body>
</html>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Boutique — Live Makeup</title>
  <style>
    :root { --bleu:#0055A4; --blanc:#FFFFFF; --rouge:#EF4135; --gris:#F4F6F8; --texte:#1a1a1a; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; background:var(--gris); color:var(--texte); padding:20px; }
    .bandeau { display:flex; height:6px; border-radius:6px; overflow:hidden; margin-bottom:20px; }
    .bandeau span { flex:1; }
    .bandeau .b { background:var(--bleu); }
    .bandeau .w { background:var(--blanc); border-top:1px solid #e0e0e0; border-bottom:1px solid #e0e0e0; }
    .bandeau .r { background:var(--rouge); }
    .entete { display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; flex-wrap:wrap; gap:10px; }
    h1 { font-size:22px; }
    h1 .bleu { color:var(--bleu); }
    h1 .rouge { color:var(--rouge); }
    .retour { font-size:13px; color:var(--bleu); text-decoration:none; }
    .barre { margin-bottom:20px; }
    .barre input { width:100%; padding:12px 14px; font-size:16px; border:2px solid #e0e0e0; border-radius:10px; outline:none; }
    .barre input:focus { border-color:var(--bleu); }
    .grille { display:grid; grid-template-columns:repeat(auto-fill,minmax(160px,1fr)); gap:14px; }
    .produit { background:var(--blanc); border-radius:12px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.05); display:flex; flex-direction:column; }
    .produit img { width:100%; aspect-ratio:1/1; object-fit:cover; background:#eee; }
    .produit .infos { padding:12px; display:flex; flex-direction:column; gap:6px; flex:1; }
    .produit .nom { font-size:14px; font-weight:600; line-height:1.2; }
    .produit .prix { font-size:15px; font-weight:700; color:var(--bleu); }
    .produit .stock { font-size:11px; color:#888; }
    .produit button { margin-top:auto; padding:10px; background:var(--bleu); color:var(--blanc); border:none; border-radius:8px; font-size:14px; font-weight:600; cursor:pointer; }
    .produit button:active { transform:scale(0.98); }
    .produit button:disabled { background:#ccc; cursor:not-allowed; }
    .vide { text-align:center; color:#888; padding:40px; grid-column:1/-1; }
    .mentions { margin-top:30px; padding-top:20px; border-top:1px solid #e0e0e0; font-size:11px; color:#aaa; text-align:center; line-height:1.5; }
    .mentions a { color:var(--bleu); text-decoration:none; }
  </style>
</head>
<body>
  <div class="bandeau"><span class="b"></span><span class="w"></span><span class="r"></span></div>
  <div class="entete">
    <h1><span class="bleu">BOUTIQUE</span> <span class="rouge">MAKEUP</span></h1>
    <a href="/" class="retour">← Accueil</a>
  </div>

  <div class="barre">
    <input type="text" id="recherche" placeholder="Rechercher un produit…" oninput="filtrer()">
  </div>

  <div class="grille" id="grille">
    <div class="vide">Chargement des produits…</div>
  </div>

  <div class="mentions">
    Paiement sécurisé via Stripe · <a href="/mentions-legales.html">Mentions légales</a> ·
    <a href="/mentions-legales.html#cgv">CGV</a>
    <br>© 2026 Live Makeup
  </div>

  <script>
    let produits = [];

    function imagePlaceholder(nom) {
      const couleurs = ['#0055A4','#EF4135','#2e7d32','#c2185b','#6a1b9a','#ff8f00'];
      const couleur = couleurs[nom.length % couleurs.length];
      const initiale = nom.charAt(0).toUpperCase();
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'>
        <rect width='200' height='200' fill='${couleur}'/>
        <text x='50%' y='50%' font-size='90' fill='white' text-anchor='middle' dominant-baseline='central' font-family='Arial'>${initiale}</text>
      </svg>`;
      return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
    }

    async function charger() {
      const grille = document.getElementById('grille');
      try {
        const r = await fetch('/api/produits-publics');
        if (!r.ok) throw new Error();
        produits = await r.json();
        afficher(produits);
      } catch (e) {
        grille.innerHTML = '<div class="vide">Impossible de charger les produits.</div>';
      }
    }

    function afficher(liste) {
      const grille = document.getElementById('grille');
      if (!liste.length) { grille.innerHTML = '<div class="vide">Aucun produit trouvé.</div>'; return; }
      grille.innerHTML = liste.map(p => {
        const prix = (p.prixCentimes / 100).toFixed(2).replace('.', ',');
        const rupture = p.stock <= 0;
        return `<div class="produit">
          <img src="${imagePlaceholder(p.nom)}" alt="${p.nom}">
          <div class="infos">
            <div class="nom">${p.nom}</div>
            <div class="prix">${prix} €</div>
            <div class="stock">${rupture ? 'Rupture' : 'Stock : ' + p.stock}</div>
            <button ${rupture ? 'disabled' : ''} onclick="acheter('${p._id}')">${rupture ? 'Épuisé' : 'Acheter'}</button>
          </div>
        </div>`;
      }).join('');
    }

    function filtrer() {
      const q = document.getElementById('recherche').value.toLowerCase();
      afficher(produits.filter(p => p.nom.toLowerCase().includes(q)));
    }

    async function acheter(produitId) {
      try {
        const r = await fetch('/api/acheter-produit', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ produitId, quantite: 1 })
        });
        const d = await r.json();
        if (!r.ok) { alert(d.erreur || 'Erreur'); return; }
        window.location.href = d.url;
      } catch (e) { alert('Erreur de connexion.'); }
    }

    charger();
  </script>
</body>
</html>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Admin LIVE — Live Makeup</title>
  <style>
    :root { --bleu:#0055A4; --blanc:#FFFFFF; --rouge:#EF4135; --gris:#F4F6F8; --texte:#1a1a1a; --vert:#2e7d32; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; background:var(--gris); color:var(--texte); padding:20px; max-width:480px; margin:0 auto; }
    .bandeau { display:flex; height:6px; border-radius:6px; overflow:hidden; margin-bottom:20px; }
    .bandeau span { flex:1; }
    .bandeau .b { background:var(--bleu); }
    .bandeau .w { background:var(--blanc); border-top:1px solid #e0e0e0; border-bottom:1px solid #e0e0e0; }
    .bandeau .r { background:var(--rouge); }
    h1 { font-size:22px; margin-bottom:6px; }
    h1 .bleu { color:var(--bleu); }
    h1 .rouge { color:var(--rouge); }
    .sous-titre { color:#666; font-size:14px; margin-bottom:24px; }
    .carte { background:var(--blanc); border-radius:14px; padding:24px; box-shadow:0 6px 20px rgba(0,0,0,0.06); margin-bottom:20px; }
    label { display:block; font-size:12px; font-weight:700; color:#555; margin-top:14px; margin-bottom:6px; text-transform:uppercase; letter-spacing:0.5px; }
    label:first-child { margin-top:0; }
    input, select { width:100%; padding:12px 14px; font-size:16px; border:2px solid #e0e0e0; border-radius:10px; outline:none; background:var(--blanc); }
    input:focus, select:focus { border-color:var(--bleu); }
    button { width:100%; margin-top:20px; padding:14px; font-size:16px; font-weight:600; color:var(--blanc); background:var(--bleu); border:none; border-radius:10px; cursor:pointer; }
    button:active { transform:scale(0.98); }
    .resultat { display:none; margin-top:20px; padding:20px; background:#e8f5e9; border-radius:10px; text-align:center; }
    .resultat.erreur { background:#ffebee; color:#c62828; }
    .resultat .num { font-family:monospace; font-size:20px; font-weight:700; color:var(--vert); letter-spacing:1px; margin:8px 0; user-select:all; }
    .resultat .prix { font-size:15px; color:#444; }
    .resultat.erreur .num { color:#c62828; }
    .aide { font-size:12px; color:#888; margin-top:8px; }
    .mentions { margin-top:20px; padding-top:16px; border-top:1px solid #eee; font-size:11px; color:#aaa; text-align:center; }
    .mentions a { color:var(--bleu); text-decoration
