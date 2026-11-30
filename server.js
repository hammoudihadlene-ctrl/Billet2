require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const stripe = process.env.STRIPE_SECRET_KEY
  ? require('stripe')(process.env.STRIPE_SECRET_KEY)
  : null;

const app = express();

// Démarrage immédiat du serveur sur 0.0.0.0 pour Render
const PORT = process.env.PORT || 10000;
app.listen(PORT, '0.0.0.0', () => {
  console.log('🚀 Serveur démarré sur le port ' + PORT);
});

if (process.env.MONGODB_URI) {
  mongoose.connect(process.env.MONGODB_URI)
    .then(() => console.log('✅ MongoDB connecté'))
    .catch(err => console.error('❌ MongoDB:', err));
} else {
  console.error('❌ Variable MONGODB_URI manquante dans Environment');
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(String(password)).digest('hex');
}

function verifierAdmin(req, res, next) {
  const adminPass = process.env.ADMIN_PASSWORD;
  if (!adminPass) return next();
  if (req.headers['x-admin-password'] !== adminPass) {
    return res.status(401).json({ erreur: 'Mot de passe administrateur incorrect.' });
  }
  next();
}

const Produit = mongoose.model('Produit', new mongoose.Schema({
  nom: { type: String, required: true },
  prixCentimes: { type: Number, required: true },
  stock: { type: Number, required: true, default: 0 },
  description: String,
  imageUrl: String,
  mode: String,
  nomCliente: String,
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

const Client = mongoose.model('Client', new mongoose.Schema({
  nom: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  motDePasse: { type: String, required: true },
  dateInscription: { type: Date, default: Date.now }
}));

app.use((req, res, next) => {
  if (req.originalUrl === '/webhook') return next();
  express.json()(req, res, next);
});
app.use(express.static('public'));

app.get('/admin', (req, res) => res.sendFile(__dirname + '/public/admin.html'));

// --- CLIENTS ---
app.post('/api/client/inscription', async (req, res) => {
  try {
    const { nom, email, motDePasse } = req.body;
    if (!nom || !email || !motDePasse || motDePasse.length < 6) {
      return res.status(400).json({ erreur: 'Tous les champs sont requis (6 caractères min. pour le mot de passe).' });
    }
    const exist = await Client.findOne({ email: email.toLowerCase().trim() });
    if (exist) return res.status(400).json({ erreur: 'Cet email est déjà utilisé.' });
    const client = await Client.create({
      nom: nom.trim(),
      email: email.toLowerCase().trim(),
      motDePasse: hashPassword(motDePasse)
    });
    res.json({ success: true, nom: client.nom });
  } catch (err) { res.status(500).json({ erreur: 'Erreur lors de l’inscription.' }); }
});

app.post('/api/client/connexion', async (req, res) => {
  try {
    const { email, motDePasse } = req.body;
    const client = await Client.findOne({
      email: String(email || '').toLowerCase().trim(),
      motDePasse: hashPassword(motDePasse)
    });
    if (!client) return res.status(401).json({ erreur: 'Email ou mot de passe incorrect.' });
    res.json({ success: true, nom: client.nom });
  } catch (err) { res.status(500).json({ erreur: 'Erreur de connexion.' }); }
});

// --- PRODUITS ---
app.get('/api/produits', async (req, res) => {
  try { res.json(await Produit.find({ actif: true })); }
  catch { res.status(500).json({ erreur: 'Erreur serveur' }); }
});

app.get('/api/produits-publics', async (req, res) => {
  try { res.json(await Produit.find({ actif: true })); }
  catch { res.status(500).json({ erreur: 'Erreur serveur' }); }
});

app.get('/api/produit/:id', async (req, res) => {
  try {
    const p = await Produit.findById(req.params.id);
    if (!p) return res.status(404).json({ erreur: 'Introuvable' });
    res.json(p);
  } catch { res.status(400).json({ erreur: 'ID invalide' }); }
});

// --- CODE LIVE ---
app.get('/api/produit-code/:code', async (req, res) => {
  try {
    const commande = await Commande.findOne({ numero: req.params.code.toUpperCase() }).populate('produitId');
    if (!commande || !commande.produitId) return res.status(404).json({ erreur: 'Code commande introuvable.' });
    if (commande.statut === 'payee') return res.status(400).json({ erreur: 'Cette commande a déjà été payée.' });

    res.json({
      _id: commande.produitId._id,
      nom: commande.produitId.nom,
      prixCentimes: commande.produitId.prixCentimes,
      imageUrl: commande.produitId.imageUrl,
      nomCliente: commande.clientNom
    });
  } catch { res.status(500).json({ erreur: 'Erreur serveur' }); }
});

// --- ADMIN ---
app.post('/api/admin/verifier', verifierAdmin, (req, res) => {
  res.json({ success: true });
});

app.post('/api/admin/ajouter-produit', verifierAdmin, async (req, res) => {
  try {
    const { nom, prixCentimes, stock, description, imageUrl, mode } = req.body;
    const produit = await Produit.create({ nom, prixCentimes, stock, description, imageUrl, mode, actif: true });
    res.json(produit);
  } catch (err) { res.status(500).json({ erreur: err.message }); }
});

app.post('/api/admin/modifier-produit/:id', verifierAdmin, async (req, res) => {
  try {
    const { nom, prixCentimes, stock, description, imageUrl, mode } = req.body;
    const produit = await Produit.findByIdAndUpdate(
      req.params.id,
      { nom, prixCentimes, stock, description, imageUrl, mode },
      { new: true }
    );
    res.json(produit);
  } catch (err) { res.status(500).json({ erreur: err.message }); }
});

app.delete('/api/admin/supprimer-produit/:id', verifierAdmin, async (req, res) => {
  try {
    await Produit.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ erreur: err.message }); }
});

app.post('/api/creer-commande', verifierAdmin, async (req, res) => {
  try {
    const { produitId, quantite = 1, clientNom } = req.body;
    const produit = await Produit.findById(produitId);
    if (!produit || !produit.actif) return res.status(404).json({ erreur: 'Produit introuvable' });
    if (produit.stock < quantite) return res.status(400).json({ erreur: 'Stock insuffisant' });

    const derniere = await Commande.findOne({ numero: /^LIVE-/ }).sort({ creeLe: -1 });
    let num = 1;
    if (derniere) {
      const extrait = parseInt(derniere.numero.replace('LIVE-', ''), 10);
      if (!isNaN(extrait)) num = extrait + 1;
    }
    const numero = 'LIVE-' + String(num).padStart(3, '0');

    const commande = await Commande.create({
      numero,
      produitId: produit._id,
      quantite,
      montantCentimes: produit.prixCentimes * quantite,
      clientNom
    });
    res.json({ numeroCommande: commande.numero, montant: commande.montantCentimes / 100 });
  } catch (err) { console.error(err); res.status(500).json({ erreur: 'Erreur serveur' }); }
});

// --- PAIEMENTS STRIPE ---
const limitePaiement = rateLimit({ windowMs: 15 * 60 * 1000, max: 15 });

app.post('/api/payer-live', limitePaiement, async (req, res) => {
  try {
    if (!stripe) return res.status(500).json({ erreur: 'Clé Stripe non configurée sur le serveur.' });
    const { code } = req.body;
    const commande = await Commande.findOne({ numero: String(code || '').toUpperCase() }).populate('produitId');
    if (!commande || !commande.produitId) return res.status(404).json({ erreur: 'Code introuvable.' });
    if (commande.statut === 'payee') return res.status(400).json({ erreur: 'Commande déjà payée.' });

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'eur',
          product_data: { name: `${commande.produitId.nom} (${commande.numero})` },
          unit_amount: commande.montantCentimes
        },
        quantity: 1
      }],
      mode: 'payment',
      metadata: { numero_commande: commande.numero },
      shipping_address_collection: { allowed_countries: ['FR', 'BE', 'CH', 'LU'] },
      success_url: process.env.BASE_URL + '/boutique.html?paiement=succes',
      cancel_url: process.env.BASE_URL + '/live.html'
    });
    res.json({ url: session.url });
  } catch (err) { res.status(500).json({ erreur: 'Erreur paiement Stripe.' }); }
});

app.post('/api/acheter-panier', limitePaiement, async (req, res) => {
  try {
    if (!stripe) return res.status(500).json({ erreur: 'Clé Stripe non configurée sur le serveur.' });
    const { panier } = req.body;
    if (!Array.isArray(panier)) return res.status(400).json({ erreur: 'Panier invalide' });

    const line_items = [];
    const itemsMeta = [];

    for (const item of panier) {
      const p = await Produit.findById(item.produitId);
      const qte = Math.max(1, parseInt(item.quantite, 10) || 1);
      if (p && p.actif && p.stock >= qte) {
        line_items.push({
          price_data: { currency: 'eur', product_data: { name: p.nom }, unit_amount: p.prixCentimes },
          quantity: qte
        });
        itemsMeta.push({ id: p._id.toString(), qte });
      }
    }
    if (line_items.length === 0) return res.status(400).json({ erreur: 'Panier vide ou stock épuisé' });

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items,
      mode: 'payment',
      metadata: { panier_json: JSON.stringify(itemsMeta) },
      shipping_address_collection: { allowed_countries: ['FR', 'BE', 'CH', 'LU'] },
      success_url: process.env.BASE_URL + '/boutique.html?paiement=succes',
      cancel_url: process.env.BASE_URL + '/boutique.html'
    });
    res.json({ url: session.url });
  } catch (err) { res.status(500).json({ erreur: 'Erreur paiement' }); }
});

// --- WEBHOOK STRIPE ---
app.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe) return res.status(500).send('Stripe non configuré');
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).send('Webhook Error');
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const numero = session.metadata?.numero_commande;
    const panierJson = session.metadata?.panier_json;

    try {
      if (numero) {
        const commande = await Commande.findOne({ numero }).populate('produitId');
        if (commande && commande.statut !== 'payee') {
          const majStock = await Produit.findOneAndUpdate(
            { _id: commande.produitId._id, stock: { $gte: commande.quantite } },
            { $inc: { stock: -commande.quantite } },
            { new: true }
          );
          if (majStock) {
            commande.statut = 'payee';
            commande.payeLe = new Date();
            await commande.save();
          }
        }
      } else if (panierJson) {
        const items = JSON.parse(panierJson);
        for (const item of items) {
          await Produit.findOneAndUpdate(
            { _id: item.id, stock: { $gte: item.qte } },
            { $inc: { stock: -item.qte } }
          );
        }
      }
    } catch (err) { console.error(err); }
  }
  res.json({ received: true });
});
