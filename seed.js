require('dotenv').config();
const mongoose = require('mongoose');

// On définit le modèle (le même que dans ton server.js)
const Produit = mongoose.model('Produit', new mongoose.Schema({
  nom: String, 
  prixCentimes: Number, 
  stock: Number, 
  imageUrl: String, 
  actif: Boolean
}));

// Liste de 20 produits avec de vraies images (Unsplash) et de vrais prix
const produitsSimulation = [
  { nom: "Palette de Fards à Paupières Nude", prixCentimes: 2990, stock: 15, imageUrl: "https://images.unsplash.com/photo-1512496015851-a1dc8a6c0880?w=500&q=80" },
  { nom: "Rouge à Lèvres Mat Rouge", prixCentimes: 1590, stock: 30, imageUrl: "https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=500&q=80" },
  { nom: "Fond de Teint Fluide", prixCentimes: 2450, stock: 20, imageUrl: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=500&q=80" },
  { nom: "Mascara Volume Intense", prixCentimes: 1290, stock: 50, imageUrl: "https://images.unsplash.com/photo-1512207736890-6ffed8a84e8d?w=500&q=80" },
  { nom: "Blush Poudre Rose", prixCentimes: 1850, stock: 25, imageUrl: "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=500&q=80" },
  { nom: "Highlighter Éclat", prixCentimes: 1990, stock: 12, imageUrl: "https://images.unsplash.com/photo-1503236823255-94609f598e71?w=500&q=80" },
  { nom: "Eyeliner Noir Précision", prixCentimes: 950, stock: 40, imageUrl: "https://images.unsplash.com/photo-1625093742435-6fa192b6fb10?w=500&q=80" },
  { nom: "Gloss Repulpant Transparent", prixCentimes: 1150, stock: 35, imageUrl: "https://images.unsplash.com/photo-1560888607-42d1a34d5dfb?w=500&q=80" },
  { nom: "Palette Yeux Colorée", prixCentimes: 3500, stock: 10, imageUrl: "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=500&q=80" },
  { nom: "Crayon à Sourcils", prixCentimes: 890, stock: 45, imageUrl: "https://images.unsplash.com/photo-1515688594390-b649af70d282?w=500&q=80" },
  { nom: "Poudre Libre Matifiante", prixCentimes: 2200, stock: 18, imageUrl: "https://images.unsplash.com/photo-1616683693504-3ea7e9ad6fec?w=500&q=80" },
  { nom: "Sérum Base Lissante", prixCentimes: 2800, stock: 22, imageUrl: "https://images.unsplash.com/photo-1620916297397-a4a5402a3c6c?w=500&q=80" },
  { nom: "Rouge à Lèvres Liquide", prixCentimes: 1750, stock: 28, imageUrl: "https://images.unsplash.com/photo-1512207796360-6a76d2b1e9a3?w=500&q=80" },
  { nom: "Fard à Joues Crème", prixCentimes: 1650, stock: 14, imageUrl: "https://images.unsplash.com/photo-1590156206657-432f9fa7a6a8?w=500&q=80" },
  { nom: "Palette Contouring", prixCentimes: 3200, stock: 8, imageUrl: "https://images.unsplash.com/photo-1571781926291-c477ebfd024b?w=500&q=80" },
  { nom: "Mascara Waterproof", prixCentimes: 1450, stock: 33, imageUrl: "https://images.unsplash.com/photo-1591360236480-4501c5845b03?w=500&q=80" },
  { nom: "Vernis à Ongles Rouge", prixCentimes: 790, stock: 60, imageUrl: "https://images.unsplash.com/photo-1522337660859-02fbefca4702?w=500&q=80" },
  { nom: "Baume à Lèvres Hydratant", prixCentimes: 590, stock: 55, imageUrl: "https://images.unsplash.com/photo-1599305090598-fe179d501227?w=500&q=80" },
  { nom: "Enlumineur Liquide", prixCentimes: 2100, stock: 16, imageUrl: "https://images.unsplash.com/photo-1617897903246-719242758050?w=500&q=80" },
  { nom: "Kit Pinceaux Professionnel", prixCentimes: 4500, stock: 5, imageUrl: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=500&q=80" }
];

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  console.log('✅ Connecté à MongoDB');
  
  // On supprime les anciens produits pour éviter les doublons
  await Produit.deleteMany({});
  
  // On ajoute les nouveaux produits
  const docs = produitsSimulation.map(p => ({ ...p, actif: true }));
  await Produit.insertMany(docs);
  
  console.log('✅ 20 produits avec photos et prix ajoutés avec succès !');
  process.exit(0);
}).catch(err => {
  console.error('❌ Erreur de connexion :', err);
  process.exit(1);
});
