require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const rateLimit = require('express-rate-limit');

const app = express();

mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ MongoDB connecté'))
  .catch(err => console.error('❌ MongoDB:', err));

// --- MODÈLES ---
const Produit = mongoose.model('Produit', new mongoose.Schema({
  nom: { type: String, required: true },
  prixCentimes: { type: Number, required: true },
  stock: { type: Number, required: true, default: 0 },
  description: String,
  imageUrl: String,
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
  email: { type: String, required: true, unique: true },
  motDePasse: { type: String, required: true },
  dateInscription: { type: Date, default: Date.now }
}));

// --- MIDDLEWARES ---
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

// --- ROUTES CLIENTS ---
app.post('/api/client/inscription', async (req, res) => {
  try {
    const { nom, email, motDePasse } = req.body;
    const exist = await Client.findOne({ email });
    if (exist) return res.status(400).json({ erreur: 'Cet email est déjà utilisé.' });
    
    const client = await Client.create({ nom, email, motDePasse });
    res.json({ success: true, message: 'Compte créé avec succès !', nom: client.nom });
  } catch (err) { res.status(500).json({ erreur: err.message }); }
});

app.post('/api/client/connexion', async (req, res) => {
  try {
    const { email, motDePasse } = req.body;
    const client = await Client.findOne({ email, motDePasse });
    if (!client) return res.status(401).json({ erreur: 'Email ou mot de passe incorrect.' });
    
    res.json({ success: true, message: 'Connexion réussie', nom: client.nom });
  } catch (err) { res.status(500).json({ erreur: err.message }); }
});

// --- ROUTES PRODUITS ---
app.get('/api/produits', authAdmin, async (req, res) => {
  try { res.json(await Produit.find({ actif: true })); }
  catch { res.status(500).json({ erreur: 'Erreur serveur' }); }
});

app.get('/api/produits-publics', async (req, res) => {
  try {
    const produits = await Produit.find({ actif: true }).select('nom prixCentimes stock description imageUrl');
    res.json(produits);
  } catch { res.status(500).json({ erreur: 'Erreur serveur' }); }
});

// --- ROUTES ADMIN PRODUITS ---
app.post('/api/admin/ajouter-produit', authAdmin, async (req, res) => {
  try {
    const { nom, prixCentimes, stock, description, imageUrl } = req.body;
    const produit = await Produit.create({ nom, prixCentimes, stock, description, imageUrl, actif: true });
    res.json(produit);
  } catch (err) { res.status(500).json({ erreur: err.message }); }
});

app.post('/api/admin/modifier-produit/:id', authAdmin, async (req, res) => {
  try {
    const { nom, prixCentimes, stock, description, imageUrl } = req.body;
    const produit = await Produit.findByIdAndUpdate(req.params.id, 
      { nom, prixCentimes, stock, description, imageUrl }, { new: true });
    res.json(produit);
  } catch (err) { res.status(500).json({ erreur: err.message }); }
});

app.delete('/api/admin/supprimer-produit/:id', authAdmin, async (req, res) => {
  try {
    await Produit.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ erreur: err.message }); }
});

// --- COMMANDES ---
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

// --- PAIEMENTS STRIPE ---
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

// --- WEBHOOK STRIPE ---
app.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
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
    } catch (err) { console.error(err); }
  }
  res.json({ received: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('🚀 Serveur sur le port ' + PORT));
