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
