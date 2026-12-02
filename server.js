require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const stripe = process.env.STRIPE_SECRET_KEY ? require('stripe')(process.env.STRIPE_SECRET_KEY) : null;

const app = express();
const PORT = process.env.PORT || 10000;
app.listen(PORT, '0.0.0.0', () => console.log('🚀 Serveur sur le port ' + PORT));

if (process.env.MONGODB_URI) {
  mongoose.connect(process.env.MONGODB_URI).then(() => console.log('✅ MongoDB connecté')).catch(err => console.error('❌ MongoDB:', err));
}

function hashPassword(p) { return crypto.createHash('sha256').update(String(p)).digest('hex'); }
function verifierAdmin(req, res, next) {
  const adminPass = process.env.ADMIN_PASSWORD;
  if (!adminPass) return next();
  if (req.headers['x-admin-password'] !== adminPass) return res.status(401).json({ erreur: 'Mot de passe incorrect.' });
  next();
}

const Produit = mongoose.model('Produit', new mongoose.Schema({
  nom: { type: String, required: true }, prixCentimes: { type: Number, required: true },
  stock: { type: Number, required: true, default: 0 }, description: String,
  imageUrl: String, mode: String, actif: { type: Boolean, default: true }
}));

const Commande = mongoose.model('Commande', new mongoose.Schema({
  numero: { type: String, required: true, unique: true, index: true },
  produitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Produit' },
  resumeArticles: String, quantite: { type: Number, default: 1 },
  montantCentimes: { type: Number, required: true },
  statut: { type: String, enum: ['en_attente', 'payee', 'expediee', 'annulee'], default: 'en_attente' },
  clientNom: String, clientEmail: String, adresseLivraison: String,
  creeLe: { type: Date, default: Date.now }, payeLe: Date
}));

const Client = mongoose.model('Client', new mongoose.Schema({
  nom: { type: String, required: true }, email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  motDePasse: { type: String, required: true }, dateInscription: { type: Date, default: Date.now }
}));

const Avis = mongoose.model('Avis', new mongoose.Schema({
  auteur: { type: String, required: true }, note: { type: Number, min: 1, max: 5, default: 5 },
  commentaire: { type: String, required: true }, produitNom: String, creeLe: { type: Date, default: Date.now }
}));

const limitePaiement = rateLimit({ windowMs: 15 * 60 * 1000, max: 25 });

app.use((req, res, next) => { if (req.originalUrl === '/webhook') return next(); express.json()(req, res, next); });
app.use(express.static('public'));
app.get('/admin', (req, res) => res.sendFile(__dirname + '/public/admin.html'));

app.get('/api/avis', async (req, res) => {
  try {
    let liste = await Avis.find().sort({ creeLe: -1 }).limit(12);
    if (!liste.length) {
      liste = [
        { _id: '1', auteur: 'Camille D.', note: 5, commentaire: 'Commande LIVE reçue en 48h ! La palette nude est ultra pigmentée.', produitNom: 'Palette Nude' },
        { _id: '2', auteur: 'Sarah M.', note: 5, commentaire: 'Super pratique le code LIVE pendant le direct TikTok, colis très bien emballé.', produitNom: 'Rouge à Lèvres Mat' },
        { _id: '3', auteur: 'Inès L.', note: 5, commentaire: 'Les conseils pendant le live m’ont aidée à choisir ma teinte exacte !', produitNom: 'Fond de Teint' }
      ];
    }
    res.json(liste);
  } catch { res.status(500).json({ erreur: 'Erreur avis' }); }
});

app.post('/api/avis', async (req, res) => {
  try {
    const { auteur, note, commentaire, produitNom } = req.body;
    if (!auteur || !commentaire) return res.status(400).json({ erreur: 'Prénom et message requis.' });
    res.json(await Avis.create({ auteur: String(auteur).trim().slice(0, 40), note: Math.min(5, Math.max(1, parseInt(note, 10) || 5)), commentaire: String(commentaire).trim().slice(0, 350), produitNom: String(produitNom || '').trim().slice(0, 60) }));
  } catch { res.status(500).json({ erreur: 'Erreur avis' }); }
});

app.delete('/api/admin/supprimer-avis/:id', verifierAdmin, async (req, res) => {
  try { await Avis.findByIdAndDelete(req.params.id); res.json({ success: true }); } catch { res.status(500).json({ erreur: 'Erreur' }); }
});

app.post('/api/client/inscription', async (req, res) => {
  try {
    const { nom, email, motDePasse } = req.body;
    if (!nom || !email || !motDePasse || motDePasse.length < 6) return res.status(400).json({ erreur: 'Champs requis (6 car. min).' });
    if (await Client.findOne({ email: email.toLowerCase().trim() })) return res.status(400).json({ erreur: 'Email déjà utilisé.' });
    const client = await Client.create({ nom: nom.trim(), email: email.toLowerCase().trim(), motDePasse: hashPassword(motDePasse) });
    res.json({ success: true, nom: client.nom });
  } catch { res.status(500).json({ erreur: 'Erreur inscription' }); }
});

app.post('/api/client/connexion', async (req, res) => {
  try {
    const { email, motDePasse } = req.body;
    const client = await Client.findOne({ email: String(email || '').toLowerCase().trim(), motDePasse: hashPassword(motDePasse) });
    if (!client) return res.status(401).json({ erreur: 'Identifiants incorrects.' });
    res.json({ success: true, nom: client.nom });
  } catch { res.status(500).json({ erreur: 'Erreur connexion' }); }
});

app.get('/api/produits', async (req, res) => { try { res.json(await Produit.find({ actif: true })); } catch { res.status(500).json({ erreur: 'Erreur' }); } });
app.get('/api/produits-publics', async (req, res) => { try { res.json(await Produit.find({ actif: true })); } catch { res.status(500).json({ erreur: 'Erreur' }); } });
app.get('/api/produit/:id', async (req, res) => {
  try { const p = await Produit.findById(req.params.id); if (!p) return res.status(404).json({ erreur: 'Introuvable' }); res.json(p); } catch { res.status(400).json({ erreur: 'ID invalide' }); }
});

app.get('/api/produit-code/:code', limitePaiement, async (req, res) => {
  try {
    const commande = await Commande.findOne({ numero: req.params.code.toUpperCase() }).populate('produitId');
    if (!commande || !commande.produitId) return res.status(404).json({ erreur: 'Code commande introuvable.' });
    if (commande.statut === 'payee' || commande.statut === 'expediee') return res.status(400).json({ erreur: 'Cette commande a déjà été payée.' });

    const expireLe = new Date(commande.creeLe).getTime() + 2 * 60 * 60 * 1000;
    if (Date.now() > expireLe) {
      commande.statut = 'annulee';
      await commande.save();
      return res.status(410).json({ erreur: 'Ce code LIVE a expiré (délai de 2h dépassé).' });
    }

    res.json({
      _id: commande.produitId._id,
      nom: commande.produitId.nom,
      prixCentimes: commande.produitId.prixCentimes,
      imageUrl: commande.produitId.imageUrl,
      nomCliente: commande.clientNom,
      expireLe
    });
  } catch { res.status(500).json({ erreur: 'Erreur serveur' }); }
});
app.post('/api/admin/verifier', verifierAdmin, (req, res) => res.json({ success: true }));
app.get('/api/admin/commandes', verifierAdmin, async (req, res) => {
  try { res.json(await Commande.find().populate('produitId').sort({ creeLe: -1 }).limit(100)); } catch { res.status(500).json({ erreur: 'Erreur commandes' }); }
});
app.post('/api/admin/commande-statut/:id', verifierAdmin, async (req, res) => {
  try { res.json(await Commande.findByIdAndUpdate(req.params.id, { statut: req.body.statut }, { new: true })); } catch { res.status(500).json({ erreur: 'Erreur' }); }
});
app.delete('/api/admin/supprimer-commande/:id', verifierAdmin, async (req, res) => {
  try { await Commande.findByIdAndDelete(req.params.id); res.json({ success: true }); } catch { res.status(500).json({ erreur: 'Erreur' }); }
});
app.post('/api/admin/ajouter-produit', verifierAdmin, async (req, res) => {
  try { res.json(await Produit.create({ ...req.body, actif: true })); } catch (err) { res.status(500).json({ erreur: err.message }); }
});
app.post('/api/admin/modifier-produit/:id', verifierAdmin, async (req, res) => {
  try { res.json(await Produit.findByIdAndUpdate(req.params.id, req.body, { new: true })); } catch (err) { res.status(500).json({ erreur: err.message }); }
});
app.delete('/api/admin/supprimer-produit/:id', verifierAdmin, async (req, res) => {
  try { await Produit.findByIdAndDelete(req.params.id); res.json({ success: true }); } catch (err) { res.status(500).json({ erreur: err.message }); }
});

app.post('/api/creer-commande', verifierAdmin, async (req, res) => {
  try {
    const { produitId, quantite = 1, clientNom } = req.body;
    const produit = await Produit.findById(produitId);
    if (!produit || !produit.actif) return res.status(404).json({ erreur: 'Produit introuvable' });
    if (produit.stock < quantite) return res.status(400).json({ erreur: 'Stock insuffisant' });
    const derniere = await Commande.findOne({ numero: /^LIVE-/ }).sort({ creeLe: -1 });
    let num = 1;
    if (derniere) { const ex = parseInt(derniere.numero.replace('LIVE-', ''), 10); if (!isNaN(ex)) num = ex + 1; }
    const numero = 'LIVE-' + String(num).padStart(3, '0');
    const commande = await Commande.create({ numero, produitId: produit._id, resumeArticles: `${quantite}x ${produit.nom}`, quantite, montantCentimes: produit.prixCentimes * quantite, clientNom });
    res.json({ numeroCommande: commande.numero, montant: commande.montantCentimes / 100 });
  } catch { res.status(500).json({ erreur: 'Erreur serveur' }); }
});

function getOptionsLivraison(totalCentimes) {
  if (totalCentimes >= 4500) {
    return [{
      shipping_rate_data: {
        type: 'fixed_amount',
        fixed_amount: { amount: 0, currency: 'eur' },
        display_name: 'Livraison Offerte (dès 45 € d’achat)',
        delivery_estimate: { minimum: { unit: 'business_day', value: 2 }, maximum: { unit: 'business_day', value: 4 } }
      }
    }];
  }
  return [
    {
      shipping_rate_data: {
        type: 'fixed_amount',
        fixed_amount: { amount: 450, currency: 'eur' },
        display_name: 'Point Relais (Mondial Relay)',
        delivery_estimate: { minimum: { unit: 'business_day', value: 3 }, maximum: { unit: 'business_day', value: 5 } }
      }
    },
    {
      shipping_rate_data: {
        type: 'fixed_amount',
        fixed_amount: { amount: 650, currency: 'eur' },
        display_name: 'Domicile Rapide 48h (Colissimo)',
        delivery_estimate: { minimum: { unit: 'business_day', value: 2 }, maximum: { unit: 'business_day', value: 3 } }
      }
    }
  ];
}

app.post('/api/payer-live', limitePaiement, async (req, res) => {
  try {
    if (!stripe) return res.status(500).json({ erreur: 'Stripe non configuré.' });
    const commande = await Commande.findOne({ numero: String(req.body.code || '').toUpperCase() }).populate('produitId');
    if (!commande || !commande.produitId) return res.status(404).json({ erreur: 'Code introuvable.' });
    if (commande.statut === 'payee' || commande.statut === 'expediee') return res.status(400).json({ erreur: 'Déjà payée.' });
    if (Date.now() > new Date(commande.creeLe).getTime() + 2 * 60 * 60 * 1000) {
      return res.status(410).json({ erreur: 'Ce code LIVE a expiré (2h dépassées).' });
    }
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{ price_data: { currency: 'eur', product_data: { name: `${commande.produitId.nom} (${commande.numero})` }, unit_amount: commande.montantCentimes }, quantity: 1 }],
      mode: 'payment', metadata: { numero_commande: commande.numero },
      shipping_address_collection: { allowed_countries: ['FR', 'BE', 'CH', 'LU'] },
      shipping_options: getOptionsLivraison(commande.montantCentimes),
      success_url: process.env.BASE_URL + '/boutique.html?paiement=succes',
      cancel_url: process.env.BASE_URL + '/live.html?code=' + encodeURIComponent(commande.numero)
    });
    res.json({ url: session.url });
  } catch { res.status(500).json({ erreur: 'Erreur paiement Stripe.' }); }
});

app.post('/api/acheter-panier', limitePaiement, async (req, res) => {
  try {
    if (!stripe) return res.status(500).json({ erreur: 'Stripe non configuré.' });
    const { panier } = req.body;
    if (!Array.isArray(panier)) return res.status(400).json({ erreur: 'Panier invalide' });
    const line_items = [], itemsMeta = [], noms = [];
    let totalCentimes = 0;
    for (const item of panier) {
      const p = await Produit.findById(item.produitId);
      const qte = Math.max(1, parseInt(item.quantite, 10) || 1);
      if (p && p.actif && p.stock >= qte) {
        line_items.push({ price_data: { currency: 'eur', product_data: { name: p.nom }, unit_amount: p.prixCentimes }, quantity: qte });
        itemsMeta.push({ id: p._id.toString(), qte });
        noms.push(`${qte}x ${p.nom}`);
        totalCentimes += p.prixCentimes * qte;
      }
    }
    if (!line_items.length) return res.status(400).json({ erreur: 'Panier vide ou stock épuisé' });
    const numeroWeb = 'WEB-' + Date.now().toString().slice(-6);
    await Commande.create({ numero: numeroWeb, resumeArticles: noms.join(', '), montantCentimes: totalCentimes, statut: 'en_attente' });
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'], line_items, mode: 'payment',
      metadata: { numero_commande: numeroWeb, panier_json: JSON.stringify(itemsMeta) },
      shipping_address_collection: { allowed_countries: ['FR', 'BE', 'CH', 'LU'] },
      shipping_options: getOptionsLivraison(totalCentimes),
      success_url: process.env.BASE_URL + '/boutique.html?paiement=succes', cancel_url: process.env.BASE_URL + '/boutique.html'
    });
    res.json({ url: session.url });
  } catch { res.status(500).json({ erreur: 'Erreur paiement' }); }
});

app.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe) return res.status(500).send('Stripe non configuré');
  let event;
  try { event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET); } catch { return res.status(400).send('Webhook Error'); }
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const numero = session.metadata?.numero_commande;
    const panierJson = session.metadata?.panier_json;
    const clientNom = session.customer_details?.name || '';
    const clientEmail = session.customer_details?.email || '';
    const addr = session.shipping_details?.address;
    const adresseLivraison = addr ? `${addr.line1 || ''}, ${addr.postal_code || ''} ${addr.city || ''} (${addr.country || ''})` : '';
    try {
      if (numero) {
        const commande = await Commande.findOne({ numero });
        if (commande && commande.statut === 'en_attente') {
          commande.statut = 'payee'; commande.payeLe = new Date();
          if (clientNom) commande.clientNom = clientNom;
          if (clientEmail) commande.clientEmail = clientEmail;
          if (adresseLivraison) commande.adresseLivraison = adresseLivraison;
          await commande.save();
          if (commande.produitId && !panierJson) {
            await Produit.findOneAndUpdate({ _id: commande.produitId, stock: { $gte: commande.quantite } }, { $inc: { stock: -commande.quantite } });
          }
        }
      }
      if (panierJson) {
        for (const item of JSON.parse(panierJson)) {
          await Produit.findOneAndUpdate({ _id: item.id, stock: { $gte: item.qte } }, { $inc: { stock: -item.qte } });
        }
      }
    } catch (err) { console.error(err); }
  }
  res.json({ received: true });
});
