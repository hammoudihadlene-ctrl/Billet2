require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const multer = require('multer');
const cors = require('cors');
const crypto = require('crypto');

const stripe = process.env.STRIPE_SECRET_KEY ? require('stripe')(process.env.STRIPE_SECRET_KEY) : null;

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Makeup2026!';

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ Connecté à MongoDB'))
  .catch(err => console.error('❌ Erreur MongoDB :', err));

// --- MODÈLES MONGODB ---
const produitSchema = new mongoose.Schema({
  nom: { type: String, required: true },
  prixCentimes: { type: Number, required: true },
  stock: { type: Number, default: 1 },
  imageUrl: { type: String, default: '' },
  description: { type: String, default: '' },
  mode: { type: String, enum: ['boutique', 'live', 'both'], default: 'boutique' },
  numeroLive: { type: String, default: '' },
  stripeLink: { type: String, default: '' },
  actif: { type: Boolean, default: true }
}, { timestamps: true });

const Produit = mongoose.model('Produit', produitSchema);

const clientSchema = new mongoose.Schema({
  nom: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  motDePasseHash: { type: String, required: true }
}, { timestamps: true });

const Client = mongoose.model('Client', clientSchema);

function hashPassword(pwd) {
  return crypto.createHash('sha256').update(pwd).digest('hex');
}

function checkAdmin(req, res, next) {
  const password = req.headers['x-admin-password'];
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ erreur: 'Mot de passe administrateur incorrect.' });
  }
  next();
}

// --- ROUTES PRODUITS ---
app.get('/api/produits-publics', async (req, res) => {
  try {
    const produits = await Produit.find({ actif: true }).sort({ createdAt: -1 });
    res.json(produits);
  } catch (e) {
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
});

app.get('/api/produit/:id', async (req, res) => {
  try {
    const p = await Produit.findById(req.params.id);
    if (!p) return res.status(404).json({ erreur: 'Produit introuvable' });
    res.json(p);
  } catch (e) {
    res.status(404).json({ erreur: 'ID invalide' });
  }
});

app.get('/api/live/:numero', async (req, res) => {
  try {
    const code = req.params.numero.trim().toUpperCase();
    const p = await Produit.findOne({ numeroLive: code, actif: true, stock: { $gt: 0 } });
    if (!p) return res.status(404).json({ erreur: 'Numéro de lot introuvable ou déjà vendu.' });
    res.json(p);
  } catch (e) {
    res.status(500).json({ erreur: 'Erreur recherche lot' });
  }
});

// --- PAIEMENT STRIPE ---
app.post('/api/acheter-panier', async (req, res) => {
  try {
    const { panier } = req.body;
    if (!panier || !Array.isArray(panier) || panier.length === 0) {
      return res.status(400).json({ erreur: 'Votre panier est vide.' });
    }
    if (!stripe) {
      return res.status(500).json({ erreur: 'Clé Stripe non configurée sur Render.' });
    }

    const lineItems = [];
    for (const item of panier) {
      const prod = await Produit.findById(item.produitId);
      if (!prod || prod.stock < item.quantite) {
        return res.status(400).json({ erreur: `Stock insuffisant pour ${prod ? prod.nom : 'un article'}.` });
      }
      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: {
            name: prod.numeroLive ? `[LIVE #${prod.numeroLive}] ${prod.nom}` : prod.nom,
          },
          unit_amount: prod.prixCentimes,
        },
        quantity: item.quantite,
      });
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      shipping_address_collection: { allowed_countries: ['FR', 'BE', 'CH', 'LU'] },
      line_items: lineItems,
      success_url: `${baseUrl}/boutique.html?paiement=succes`,
      cancel_url: `${baseUrl}/boutique.html?paiement=annule`,
    });

    res.json({ url: session.url });
  } catch (e) {
    console.error('Erreur Stripe :', e);
    res.status(500).json({ erreur: 'Erreur lors de la création du paiement Stripe.' });
  }
});

// --- COMPTES CLIENTS ---
app.post('/api/client/inscription', async (req, res) => {
  try {
    const { nom, email, motDePasse } = req.body;
    if (!nom || !email || !motDePasse) return res.status(400).json({ erreur: 'Tous les champs sont requis.' });

    const existe = await Client.findOne({ email: email.toLowerCase() });
    if (existe) return res.status(400).json({ erreur: 'Cet email est déjà utilisé.' });

    const client = await Client.create({
      nom: nom.trim(),
      email: email.toLowerCase().trim(),
      motDePasseHash: hashPassword(motDePasse)
    });
    res.status(201).json({ id: client._id, nom: client.nom, email: client.email });
  } catch (e) {
    res.status(500).json({ erreur: 'Erreur lors de la création du compte.' });
  }
});

app.post('/api/client/connexion', async (req, res) => {
  try {
    const { email, motDePasse } = req.body;
    const client = await Client.findOne({ email: (email || '').toLowerCase().trim() });
    if (!client || client.motDePasseHash !== hashPassword(motDePasse || '')) {
      return res.status(401).json({ erreur: 'Email ou mot de passe incorrect.' });
    }
    res.json({ id: client._id, nom: client.nom, email: client.email });
  } catch (e) {
    res.status(500).json({ erreur: 'Erreur de connexion.' });
  }
});

// --- ADMIN ---
app.post('/api/admin/produits', checkAdmin, upload.single('image'), async (req, res) => {
  try {
    const { nom, prixEuros, mode, numeroLive, stock, description, imageUrlExterne } = req.body;
    if (!nom || !prixEuros) {
      return res.status(400).json({ erreur: 'Le nom et le prix sont obligatoires.' });
    }

    let finalImage = '';
    if (req.file) {
      const base64 = req.file.buffer.toString('base64');
      finalImage = `data:${req.file.mimetype};base64,${base64}`;
    } else if (imageUrlExterne) {
      finalImage = imageUrlExterne.trim();
    }

    const prixCentimes = Math.round(parseFloat(prixEuros) * 100);
    const nouveau = await Produit.create({
      nom: nom.trim(),
      prixCentimes,
      stock: parseInt(stock, 10) || 1,
      imageUrl: finalImage,
      description: description ? description.trim() : '',
      mode: mode || 'boutique',
      numeroLive: numeroLive ? numeroLive.trim().toUpperCase() : '',
      actif: true
    });

    res.status(201).json(nouveau);
  } catch (e) {
    console.error(e);
    res.status(500).json({ erreur: 'Erreur lors de l’ajout du produit.' });
  }
});

app.delete('/api/admin/produits/:id', checkAdmin, async (req, res) => {
  try {
    const prod = await Produit.findByIdAndDelete(req.params.id);
    if (!prod) return res.status(404).json({ erreur: 'Produit introuvable.' });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ erreur: 'Erreur lors de la suppression.' });
  }
});

app.listen(PORT, () => console.log(`🚀 Serveur Live Makeup démarré sur le port ${PORT}`));
