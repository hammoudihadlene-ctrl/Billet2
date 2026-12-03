require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const stripe = process.env.STRIPE_SECRET_KEY ? require('stripe')(process.env.STRIPE_SECRET_KEY) : null;

const app = express();
const PORT = process.env.PORT || 10000;

if (process.env.MONGODB_URI) {
  mongoose.connect(process.env.MONGODB_URI)
    .then(() => console.log('✅ MongoDB connecté'))
    .catch(err => console.error('❌ MongoDB:', err));
}

function hashPassword(p) {
  return crypto.createHash('sha256').update(String(p)).digest('hex');
}

function getCleanAdminPassword() {
  const raw = process.env.ADMIN_PASSWORD || process.env.ADMIN_PASS;
  if (!raw) return '';
  return String(raw).trim().replace(/^["']|["']$/g, '');
}

const limiteAdmin = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: { erreur: 'Trop de tentatives. Réessayez dans 15 minutes.' }
});

function verifierAdmin(req, res, next) {
  const adminPass = getCleanAdminPassword();
  if (!adminPass) return next();

  const fourni = String(req.headers['x-admin-password'] || '').trim();
  if (!fourni) {
    return res.status(401).json({ erreur: 'Mot de passe requis.' });
  }

  const hashAttendu = crypto.createHash('sha256').update(adminPass).digest();
  const hashFourni = crypto.createHash('sha256').update(fourni).digest();

  if (!crypto.timingSafeEqual(hashAttendu, hashFourni)) {
    return res.status(401).json({ erreur: 'Mot de passe incorrect.' });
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
  actif: { type: Boolean, default: true }
}));

const Commande = mongoose.model('Commande', new mongoose.Schema({
  numero: { type: String, required: true, unique: true, index: true },
  produitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Produit' },
  resumeArticles: String,
  quantite: { type: Number, default: 1 },
  montantCentimes: { type: Number, required: true },
  statut: { type: String, enum: ['en_attente', 'payee', 'expediee', 'annulee'], default: 'en_attente' },
  clientNom: String,
  clientEmail: String,
  adresseLivraison: String,
  creeLe: { type: Date, default: Date.now },
  payeLe: Date
}));

const Client = mongoose.model('Client', new mongoose.Schema({
  nom: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  motDePasse: { type: String, required: true },
  dateInscription: { type: Date, default: Date.now }
}));

const Avis = mongoose.model('Avis', new mongoose.Schema({
  auteur: { type: String, required: true },
  note: { type: Number, min: 1, max: 5, default: 5 },
  commentaire: { type: String, required: true },
  produitNom: String,
  creeLe: { type: Date, default: Date.now }
}));

const limitePaiement = rateLimit({ windowMs: 15 * 60 * 1000, max: 25 });

app.use((req, res, next) => {
  if (req.originalUrl === '/webhook') return next();
  express.json()(req, res, next);
});
app.use(express.static('public'));

app.get('/admin', (req, res) => res.sendFile(__dirname + '/public/admin.html'));

app.post('/api/admin/login', limiteAdmin, verifierAdmin, (req, res) => {
  res.json({ success: true });
});
// --- AVIS CLIENTS ---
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
    res.json(await Avis.create({
      auteur: String(auteur).trim().slice(0, 40),
      note: Math.min(5, Math.max(1, parseInt(note, 10) || 5)),
      commentaire: String(commentaire).trim().slice(0, 350),
      produitNom: String(produitNom || '').trim().slice(0, 60)
    }));
  } catch { res.status(500).json({ erreur: 'Erreur avis' }); }
});

app.delete('/api/admin/supprimer-avis/:id', limiteAdmin, verifierAdmin, async (req, res) => {
  try { await Avis.findByIdAndDelete(req.params.id); res.json({ success: true }); } catch { res.status(500).json({ erreur: 'Erreur' }); }
});

// --- ESPACE CLIENT ---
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

// --- CATALOGUE PRODUITS ---
app.get('/api/produits', async (req, res) => { try { res.json(await Produit.find({ actif: true })); } catch { res.status(500).json({ erreur: 'Erreur' }); } });
app.get('/api/produits-publics', async (req, res) => { try { res.json(await Produit.find({ actif: true })); } catch { res.status(500).json({ erreur: 'Erreur' }); } });
app.get('/api/produit/:id', async (req, res) => {
  try { const p = await Produit.findById(req.params.id); if (!p) return res.status(404).json({ erreur: 'Introuvable' }); res.json(p); } catch { res.status(400).json({ erreur: 'ID invalide' }); }
});

app.post('/api/admin/produit', limiteAdmin, verifierAdmin, async (req, res) => {
  try {
    const { nom, prixCentimes, stock, description, imageUrl, mode } = req.body;
    if (!nom || !prixCentimes) return res.status(400).json({ erreur: 'Nom et prix requis.' });
    const p = await Produit.create({ nom: String(nom).trim(), prixCentimes: Number(prixCentimes), stock: Number(stock) || 0, description, imageUrl, mode, actif: true });
    res.json(p);
  } catch { res.status(500).json({ erreur: 'Erreur ajout produit' }); }
});

app.delete('/api/admin/supprimer-produit/:id', limiteAdmin, verifierAdmin, async (req, res) => {
  try { await Produit.findByIdAndDelete(req.params.id); res.json({ success: true }); } catch { res.status(500).json({ erreur: 'Erreur suppression produit' }); }
});

// --- CODES LIVE & COMMANDES ---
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

app.post('/api/admin/creer-code-live', limiteAdmin, verifierAdmin, async (req, res) => {
  try {
    const { produitId, clientNom } = req.body;
    const produit = await Produit.findById(produitId);
    if (!produit) return res.status(404).json({ erreur: 'Produit introuvable.' });

    const numero = 'LIVE-' + crypto.randomBytes(2).toString('hex').toUpperCase();
    const cmd = await Commande.create({
      numero,
      produitId: produit._id,
      resumeArticles: produit.nom,
      quantite: 1,
      montantCentimes: produit.prixCentimes,
      statut: 'en_attente',
      clientNom: String(clientNom || 'Cliente Live').trim()
    });
    res.json({ success: true, numero: cmd.numero, code: cmd.numero });
  } catch { res.status(500).json({ erreur: 'Erreur génération code LIVE' }); }
});

app.get('/api/admin/commandes', limiteAdmin, verifierAdmin, async (req, res) => {
  try { res.json(await Commande.find().sort({ creeLe: -1 }).limit(100)); } catch { res.status(500).json({ erreur: 'Erreur chargement commandes' }); }
});

app.post('/api/admin/commande-statut/:id', limiteAdmin, verifierAdmin, async (req, res) => {
  try {
    const { statut } = req.body;
    await Commande.findByIdAndUpdate(req.params.id, { statut });
    res.json({ success: true });
  } catch { res.status(500).json({ erreur: 'Erreur mise à jour statut' }); }
});

app.delete('/api/admin/supprimer-commande/:id', limiteAdmin, verifierAdmin, async (req, res) => {
  try { await Commande.findByIdAndDelete(req.params.id); res.json({ success: true }); } catch { res.status(500).json({ erreur: 'Erreur suppression commande' }); }
});

// --- PAIEMENT STRIPE ---
app.post('/api/creer-session-paiement', limitePaiement, async (req, res) => {
  try {
    if (!stripe) return res.status(500).json({ erreur: 'Stripe non configuré.' });
    const { code, produitId, clientNom, clientEmail, adresseLivraison } = req.body;
    let commande = code ? await Commande.findOne({ numero: String(code).toUpperCase() }).populate('produitId') : null;
    let produit = commande ? commande.produitId : await Produit.findById(produitId);
    if (!produit) return res.status(404).json({ erreur: 'Produit introuvable.' });

    if (!commande) {
      commande = await Commande.create({
        numero: 'CMD-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
        produitId: produit._id,
        resumeArticles: produit.nom,
        quantite: 1,
        montantCentimes: produit.prixCentimes,
        clientNom,
        clientEmail,
        adresseLivraison
      });
    } else {
      commande.clientNom = clientNom || commande.clientNom;
      commande.clientEmail = clientEmail || commande.clientEmail;
      commande.adresseLivraison = adresseLivraison || commande.adresseLivraison;
      await commande.save();
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      customer_email: clientEmail || undefined,
      line_items: [{
        price_data: {
          currency: 'eur',
          product_data: { name: produit.nom },
          unit_amount: produit.prixCentimes
        },
        quantity: 1
      }],
      metadata: { commandeId: commande._id.toString() },
      success_url: `${req.protocol}://${req.get('host')}/index.html?paiement=ok`,
      cancel_url: `${req.protocol}://${req.get('host')}/index.html?paiement=annule`
    });

    res.json({ url: session.url });
  } catch (e) { res.status(500).json({ erreur: e.message || 'Erreur Stripe' }); }
});

app.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const event = JSON.parse(req.body.toString());
    if (event.type === 'checkout.session.completed') {
      const commandeId = event.data?.object?.metadata?.commandeId;
      if (commandeId) {
        await Commande.findByIdAndUpdate(commandeId, { statut: 'payee', payeLe: new Date() });
      }
    }
    res.json({ received: true });
  } catch { res.status(400).send('Webhook Error'); }
});

app.listen(PORT, '0.0.0.0', () => console.log('🚀 Serveur sur le port ' + PORT));
