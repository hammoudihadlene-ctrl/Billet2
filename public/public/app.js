const FALLBACK_IMG = 'https://unsplash.com';

function formatPrix(centimes) {
  return (Number(centimes || 0) / 100).toFixed(2).replace('.', ',') + ' €';
}

function getSafeImage(url) {
  if (!url || typeof url !== 'string') return FALLBACK_IMG;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/')) {
    return url;
  }
  return FALLBACK_IMG;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ajouterAuPanier(id) {
  const panier = JSON.parse(localStorage.getItem('panier')) || [];
  const exist = panier.find(item => item.produitId === id);
  if (exist) exist.quantite += 1;
  else panier.push({ produitId: id, quantite: 1 });
  localStorage.setItem('panier', JSON.stringify(panier));
  alert('Produit ajouté à votre panier !');
}

document.addEventListener('DOMContentLoaded', () => {
  if (!localStorage.getItem('rgpd_consent')) {
    const banner = document.createElement('div');
    banner.className = 'cookie-banner';
    banner.innerHTML = `
      <p>Nous utilisons le stockage local nécessaire au fonctionnement de votre panier et au paiement sécurisé Stripe. <a href="/mentions-legales.html#confidentialite">En savoir plus</a>.</p>
      <div class="cookie-actions">
        <button class="cookie-btn-refuse" id="refuseCookies">Refuser</button>
        <button class="cookie-btn-accept" id="acceptCookies">Accepter</button>
      </div>
    `;
    document.body.appendChild(banner);
    document.getElementById('acceptCookies').onclick = () => {
      localStorage.setItem('rgpd_consent', 'accepted');
      banner.remove();
    };
    document.getElementById('refuseCookies').onclick = () => {
      localStorage.setItem('rgpd_consent', 'refused');
      banner.remove();
    };
  }
});
