/* La Tisane de Jo — scripts communs : menu téléphone, adresse e-mail, panier Shopify */
(function () {
  'use strict';

  /* ---------- Menu téléphone ---------- */
  var menuBtn = document.querySelector('.menu-btn');
  function setMenu(open) {
    document.body.classList.toggle('menu-open', open);
    if (menuBtn) {
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      menuBtn.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    }
  }
  if (menuBtn) {
    menuBtn.addEventListener('click', function () { setMenu(!document.body.classList.contains('menu-open')); });
    var overlay = document.querySelector('.mobile-menu__overlay');
    if (overlay) overlay.addEventListener('click', function () { setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  }

  /* ---------- Adresse e-mail (assemblée ici pour ne pas être lue par les robots) ---------- */
  document.querySelectorAll('[data-mail]').forEach(function (el) {
    var addr = el.getAttribute('data-mail').split('').reverse().join('');
    if (el.tagName === 'A') el.href = 'mailto:' + addr;
    el.textContent = addr;
  });

  /* ---------- Quantité (fiches produit) ---------- */
  document.querySelectorAll('.qty').forEach(function (box) {
    var input = box.querySelector('input');
    box.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = parseInt(input.value, 10) || 1;
        v = Math.min(99, Math.max(1, v + (b.hasAttribute('data-plus') ? 1 : -1)));
        input.value = v;
      });
    });
    input.addEventListener('change', function () {
      var v = parseInt(input.value, 10);
      input.value = (v >= 1 && v <= 99) ? v : 1;
    });
  });

  /* ---------- Message « Ajouté au panier » ---------- */
  var toast = document.querySelector('.toast');
  var toastTimer;
  function showToast(label) {
    if (!toast) return;
    toast.querySelector('strong').textContent = 'Ajouté au panier';
    toast.querySelector('small').textContent = label;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    hideToastLater();
  }
  /* Le message reste 6 secondes, et ne disparaît pas tant que la souris est dessus */
  function hideToastLater() {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-visible'); }, 6000);
  }
  if (toast) {
    toast.addEventListener('mouseenter', function () { clearTimeout(toastTimer); });
    toast.addEventListener('mouseleave', function () { if (toast.classList.contains('is-visible')) hideToastLater(); });
  }
  if (toast) {
    toast.querySelector('button').addEventListener('click', function (e) {
      e.stopPropagation();
      toast.classList.remove('is-visible');
      openCart();
    });
  }

  /* ---------- Panier Shopify ---------- */
  var SHOP = {
    domain: '1b32ns-tw.myshopify.com',
    storefrontAccessToken: 'f37045444ef326a682c6d404ea71f388',
    moneyFormat: '%7B%7Bamount_with_comma_separator%7D%7D%C2%A0%E2%82%AC'
  };
  var SANS = "'Source Sans 3', system-ui, sans-serif";
  var cartPromise = null;
  var clientRef = null;
  var badge = document.querySelector('.cart-count');
  var cartBtn = document.querySelector('.cart-btn');

  function countItems(cart) {
    var m = (cart && cart.model) || {};
    var items = m.lineItems || m.lines || [];
    if (items && items.edges) items = items.edges.map(function (e) { return e.node; });
    var n = 0;
    (items || []).forEach(function (i) { n += i.quantity || 0; });
    return n;
  }
  /* Après chaque affichage du panier : compteur + lien « Vider le panier » */
  function onCartRender(cart) {
    updateBadge(cart);
    addEmptyButton(cart);
    watchCart(cart);
  }
  function addEmptyButton(cart) {
    var d = cart && cart.view && cart.view.document;
    if (!d) return;
    var checkout = d.querySelector('.shopify-buy__btn--cart-checkout');
    if (!checkout || d.querySelector('.tdj-vider')) return;
    var b = d.createElement('button');
    b.type = 'button';
    b.className = 'tdj-vider';
    b.textContent = 'Vider le panier';
    b.style.cssText = 'display:block;width:100%;margin:10px 0 0;padding:8px;border:0;background:transparent;color:#846055;' +
      'font-family:"Source Sans 3",system-ui,sans-serif;font-size:13px;text-decoration:underline;text-underline-offset:3px;cursor:pointer';
    b.addEventListener('click', function () {
      b.disabled = true;
      Promise.resolve(cart.empty()).then(function () {
        if (typeof cart.updateCache === 'function') cart.updateCache((cart.model && cart.model.lineItems) || []);
        cart.view.render();
        updateBadge(cart);
      }).catch(function () { b.disabled = false; showError(); });
    });
    checkout.parentNode.insertBefore(b, checkout.nextSibling);
  }
  /* Le panier se redessine parfois sans prévenir (+ / −) : on remet le lien si besoin */
  function watchCart(cart) {
    var d = cart && cart.view && cart.view.document;
    if (!d || !d.body || cart.__watched || !('MutationObserver' in window)) return;
    cart.__watched = true;
    new MutationObserver(function () { addEmptyButton(cart); }).observe(d.body, { childList: true, subtree: true });
  }
  function updateBadge(cart) {
    if (!badge) return;
    var n = countItems(cart);
    badge.textContent = n;
    badge.classList.toggle('is-visible', n > 0);
    if (cartBtn) cartBtn.setAttribute('aria-label', n > 0 ? 'Panier, ' + n + ' article' + (n > 1 ? 's' : '') : 'Panier, vide');
  }

  function loadSdk() {
    return new Promise(function (resolve, reject) {
      if (window.ShopifyBuy && window.ShopifyBuy.UI) return resolve();
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://sdks.shopifycdn.com/buy-button/latest/buy-button-storefront.min.js';
      s.onload = function () { resolve(); };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function getCart() {
    if (cartPromise) return cartPromise;
    cartPromise = loadSdk().then(function () {
      var client = window.ShopifyBuy.buildClient({ domain: SHOP.domain, storefrontAccessToken: SHOP.storefrontAccessToken });
      clientRef = client;
      return window.ShopifyBuy.UI.onReady(client).then(function (ui) {
        /* createCart renvoie le panier une fois prêt. Un nouveau visiteur n'a pas encore de panier :
           Shopify le crée au premier ajout. */
        return ui.createCart({
          moneyFormat: SHOP.moneyFormat,
          options: {
            cart: {
              popup: false,
              startOpen: false,
              text: {
                title: 'Votre panier',
                total: 'Sous-total',
                empty: 'Votre panier est vide.',
                notice: 'France : 5,50 € pour un sachet de 50 g, 7,50 € au-delà, offerte dès 50 € · 3 à 5 jours ouvrés\nEurope : 15 € pour un sachet, 25 € au-delà, offerte dès 100 € · 2 à 8 jours ouvrés\nCodes promo à saisir à l’étape du paiement.',
                button: 'Commander'
              },
              styles: {
                cart: { 'background-color': '#FBF6EE' },
                header: { 'color': '#5E4033' },
                title: { 'color': '#5E4033', 'font-family': SANS, 'font-weight': '700', 'font-size': '20px' },
                close: { 'color': '#5E4033', ':hover': { 'color': '#5E4033' } },
                footer: { 'background-color': '#FBF6EE' },
                subtotalText: { 'color': '#5E4033', 'font-family': SANS, 'font-size': '15px', 'font-weight': '600' },
                subtotal: { 'color': '#5E4033', 'font-family': SANS, 'font-size': '17px', 'font-weight': '700' },
                notice: { 'color': '#5E4E42', 'font-family': SANS, 'font-size': '13px', 'line-height': '1.5', 'white-space': 'pre-line' },
                currency: { 'color': '#5E4033' },
                emptyCart: { 'color': '#5E4E42', 'font-family': SANS },
                button: {
                  'background-color': '#5E4033', 'border-radius': '999px', 'font-family': SANS,
                  'font-weight': '700', 'letter-spacing': '1.2px', 'font-size': '14px',
                  ':hover': { 'background-color': '#4A3127' }, ':focus': { 'background-color': '#4A3127' }
                }
              },
              googleFonts: ['Source Sans 3'],
              events: { afterRender: onCartRender }
            },
            lineItem: {
              styles: {
                itemTitle: { 'color': '#5E4033', 'font-family': SANS, 'font-size': '15px', 'font-weight': '600' },
                variantTitle: { 'color': '#846055', 'font-family': SANS },
                price: { 'color': '#5E4033', 'font-family': SANS },
                fullPrice: { 'color': '#5E4033' },
                quantity: { 'color': '#5E4033' },
                quantityIncrement: { 'color': '#5E4033', 'border-color': '#C9B9A4' },
                quantityDecrement: { 'color': '#5E4033', 'border-color': '#C9B9A4' },
                quantityInput: { 'color': '#5E4033', 'border-color': '#C9B9A4' }
              }
            },
            toggle: { styles: { toggle: { 'display': 'none' } } }
          }
        }).then(function (c) {
          c = (c && typeof c.addVariantToCart === 'function') ? c : ui.components.cart[0];
          if (!c) throw new Error('panier indisponible');
          /* Le compteur suit aussi les + / − et les suppressions faits dans le panier */
          if (typeof c.updateItem === 'function' && !c.__badgeHook) {
            var origUpdate = c.updateItem;
            c.updateItem = function () {
              return origUpdate.apply(c, arguments).then(function (r) { updateBadge(c); return r; });
            };
            c.__badgeHook = true;
          }
          updateBadge(c);
          return c;
        });
      });
    });
    cartPromise.catch(function () { cartPromise = null; });
    return cartPromise;
  }

  function openCart() {
    getCart().then(function (cart) { setTimeout(function () { cart.open(); }, 0); }).catch(showError);
  }
  /* En cas de souci réseau : message, sans quitter le site */
  function showError() {
    if (!toast) return;
    toast.querySelector('strong').textContent = 'Le panier ne répond pas';
    toast.querySelector('small').textContent = 'Merci de réessayer dans un instant.';
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-visible'); toast.querySelector('strong').textContent = 'Ajouté au panier'; }, 4500);
  }
  function addToCart(gid, qty, label, btn) {
    if (btn) btn.disabled = true;
    getCart().then(function (cart) {
      return cart.addVariantToCart({ id: gid }, qty, false);
    }).then(function () {
      return getCart();
    }).then(function (cart) {
      updateBadge(cart);
      showToast(label + (qty > 1 ? ' × ' + qty : ''));
    }).catch(function (e) {
      if (window.console) console.error('Panier Shopify :', e);
      showError();
    }).then(function () {
      if (btn) btn.disabled = false;
    });
  }

  /* stopPropagation : Shopify ferme le panier à chaque clic sur la page, y compris le clic qui l'ouvre */
  if (cartBtn) cartBtn.addEventListener('click', function (e) { e.stopPropagation(); openCart(); });

  /* Boutons directs : « Ajouter 100 g · 14,00 € » */
  document.querySelectorAll('[data-variant]').forEach(function (btn) {
    if (btn.tagName !== 'BUTTON') return;
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      addToCart(btn.getAttribute('data-variant'), 1, btn.getAttribute('data-label'), btn);
    });
  });

  /* Fiche produit : format + quantité */
  document.querySelectorAll('[data-buy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var scope = btn.closest('.product__info') || document;
      var chosen = scope.querySelector('input[name="format"]:checked') || scope.querySelector('[data-format-default]');
      var qtyInput = scope.querySelector('.qty input');
      var qty = Math.max(1, parseInt(qtyInput && qtyInput.value, 10) || 1);
      addToCart(chosen.getAttribute('data-gid'), qty, chosen.getAttribute('data-label'), btn);
    });
  });

  /* Barre « Ajouter au panier » en bas de l'écran (téléphone) : visible quand le bouton principal n'est pas à l'écran */
  var bar = document.querySelector('.buybar');
  var buyRow = document.querySelector('.product .buy');
  if (bar && buyRow && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      document.body.classList.toggle('buybar-on', !entries[0].isIntersecting);
    }).observe(buyRow);
    var lbl = bar.querySelector('[data-buybar-label]');
    document.querySelectorAll('input[name="format"]').forEach(function (r) {
      r.addEventListener('change', function () { if (lbl && r.checked) lbl.textContent = r.getAttribute('data-price'); });
    });
  }

  /* Lien direct vers le panier : https://www.latisanedejo.com/?panier=1 ouvre le panier */
  if (/[?&]panier=1(&|$)/.test(window.location.search)) {
    getCart().then(function (cart) { setTimeout(function () { cart.open(); }, 300); }).catch(function () {});
    if (window.history && history.replaceState) {
      history.replaceState(null, '', window.location.pathname + window.location.search.replace(/[?&]panier=1(&|$)/, function (m, end) { return end ? m.charAt(0) : ''; }).replace(/\?$/, '') + window.location.hash);
    }
  }

  /* ---------- Rupture de stock : « Victime de son succès » + alerte retour en stock ----------
     Le stock vient de Shopify (availableForSale). Pour voir l'affichage sans rupture réelle : ajouter ?rupture=1 à l'adresse. */
  /* Alerte retour en stock : Web3Forms (réponse immédiate, même service que la page Contact).
     Claire reçoit la demande ; « Répondre » à cet email écrit directement au client. */
  var W3F = '0916cc3c-d545-467c-8a14-0331bb1eb0f2';
  var simulate = /[?&]rupture=1(&|$)/.test(window.location.search);
  function stockIds() {
    var ids = [];
    document.querySelectorAll('button[data-variant], [data-gid]').forEach(function (el) {
      var id = el.getAttribute('data-variant') || el.getAttribute('data-gid');
      if (id && ids.indexOf(id) < 0) ids.push(id);
    });
    return ids;
  }
  function checkStock() {
    var ids = stockIds();
    if (!ids.length) return;
    if (simulate) { var all = {}; ids.forEach(function (i) { all[i] = true; }); applyStock(all); return; }
    if (!window.fetch) return;
    fetch('https://' + SHOP.domain + '/api/2024-10/graphql.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': SHOP.storefrontAccessToken },
      body: JSON.stringify({ query: 'query($ids:[ID!]!){nodes(ids:$ids){... on ProductVariant{id availableForSale}}}', variables: { ids: ids } })
    }).then(function (r) { return r.json(); }).then(function (res) {
      var oos = {}, n = 0;
      ((res && res.data && res.data.nodes) || []).forEach(function (v) { /* Disponible = 0 (le stock engagé par les commandes en cours est déjà déduit par Shopify) */
        if (v && v.availableForSale === false) { oos[v.id] = true; n++; } });
      if (n) applyStock(oos);
    }).catch(function () {});
  }
  function applyStock(oos) {
    /* Boutons d'achat rapide (page Nos tisanes, encart « autre tisane ») */
    document.querySelectorAll('.tile__buttons').forEach(function (wrap) {
      var btns = wrap.querySelectorAll('button[data-variant]');
      if (!btns.length) return;
      var left = 0;
      btns.forEach(function (b) {
        if (!oos[b.getAttribute('data-variant')]) { left++; return; }
        /* Le bouton du format épuisé reste visible, grisé, avec la mention à côté du format */
        var fmt = (b.getAttribute('data-label') || '').split(' · ')[1];
        b.disabled = true;
        b.classList.add('is-oos');
        b.textContent = (fmt ? fmt + ' · ' : '') + 'Victime de son succès';
      });
      if (left) return;
      var card = wrap.closest('.tile, .next');
      var link = card && card.querySelector('.tile__link');
      if (link) {
        var a = document.createElement('a');
        a.className = 'btn btn--oos';
        a.href = link.getAttribute('href') + '#alerte';
        a.textContent = 'Me prévenir du retour en stock';
        wrap.appendChild(a);
      }
    });
    /* Fiche produit */
    var info = document.querySelector('.product__info');
    if (!info) return;
    var radios = info.querySelectorAll('input[name="format"]');
    var single = info.querySelector('[data-format-default]');
    radios.forEach(function (r) {
      if (!oos[r.getAttribute('data-gid')]) return;
      var lab = r.closest('label');
      if (lab && !lab.querySelector('.oos-mini')) {
        var m = document.createElement('small');
        m.className = 'oos-mini';
        m.textContent = 'Victime de son succès';
        lab.classList.add('is-oos');
        lab.appendChild(m);
      }
    });
    /* Si le format choisi est épuisé, on présélectionne un format disponible */
    var checked = info.querySelector('input[name="format"]:checked');
    if (checked && oos[checked.getAttribute('data-gid')]) {
      for (var i = 0; i < radios.length; i++) {
        if (!oos[radios[i].getAttribute('data-gid')]) { radios[i].checked = true; radios[i].dispatchEvent(new Event('change', { bubbles: true })); break; }
      }
    }
    function refresh() {
      var c = info.querySelector('input[name="format"]:checked') || single;
      var out = !!(c && oos[c.getAttribute('data-gid')]);
      document.body.classList.toggle('is-oos', out);
      var box = alertBox(info);
      box.hidden = !out;
      if (out) { box.setAttribute('data-label', c.getAttribute('data-label') || ''); syncAlert(box); }
    }
    radios.forEach(function (r) { r.addEventListener('change', refresh); });
    refresh();
    if (window.location.hash === '#alerte') {
      var b = document.getElementById('alerte');
      if (b && !b.hidden) setTimeout(function () { b.scrollIntoView({ block: 'center' }); }, 100);
    }
  }
  /* Encadré « Victime de son succès » : formulaire EmailOctopus (le même que la Lettre de Jo).
     Le champ caché « Produit » (field_4) reçoit le produit et le format : EmailOctopus envoie
     l'email de confirmation au client (automatisation filtrée sur Produit non vide).
     En plus, Claire reçoit un email « Alerte retour en stock » via Web3Forms. */
  var EO_FORM = 'b944c276-eefa-11f1-8d0c-27b9456c84b6';
  var EO_PRODUIT = 'field_4';
  function alertBox(info) {
    var box = document.getElementById('alerte');
    if (box) return box;
    box = document.createElement('div');
    box.className = 'oos-box';
    box.id = 'alerte';
    box.hidden = true;
    box.innerHTML =
      '<p class="oos-box__title">Victime de son succès</p>' +
      '<p>Ce format est en rupture de stock. Laissez-nous votre email, nous vous prévenons dès son retour.</p>' +
      '<div class="oos-eo"></div>';
    var buy = info.querySelector('.buy');
    buy.parentNode.insertBefore(box, buy.nextSibling);
    var holder = box.querySelector('.oos-eo');
    var sc = document.createElement('script');
    sc.async = true;
    sc.src = 'https://eocampaign1.com/form/' + EO_FORM + '.js';
    sc.setAttribute('data-form', EO_FORM);
    holder.appendChild(sc);
    var lastEmail = '', notified = false, tries = 0;
    (function wait() {
      var form = holder.querySelector('form');
      if (!form) { if (++tries < 60) setTimeout(wait, 250); return; }
      syncAlert(box);
      form.addEventListener('submit', function () {
        syncAlert(box);
        var em = form.querySelector('input[type="email"]');
        lastEmail = em ? (em.value || '').trim() : '';
      }, true);
      var ok = holder.querySelector('.emailoctopus-success-message');
      if (ok && window.MutationObserver) {
        new MutationObserver(function () {
          if (notified || !(ok.textContent || '').trim() || !lastEmail) return;
          notified = true;
          notifyClaire(lastEmail, box.getAttribute('data-label') || document.title);
        }).observe(ok, { childList: true, characterData: true, subtree: true });
      }
    })();
    return box;
  }
  /* Met le produit dans le champ caché, et les textes en français */
  function syncAlert(box) {
    var holder = box.querySelector('.oos-eo');
    if (!holder) return;
    var f = holder.querySelector('[name="' + EO_PRODUIT + '"]');
    if (f) f.value = box.getAttribute('data-label') || document.title;
    var em = holder.querySelector('input[type="email"]');
    if (em) { em.placeholder = 'Votre adresse email'; em.setAttribute('aria-label', 'Votre adresse email'); }
    var bt = holder.querySelector('input[type="submit"], button[type="submit"]');
    if (bt) { if (bt.tagName === 'INPUT') bt.value = 'Me prévenir du retour en stock'; else bt.textContent = 'Me prévenir du retour en stock'; }
    holder.querySelectorAll('a').forEach(function (a) {
      var h = (a.getAttribute('href') || '').toLowerCase();
      if (h.indexOf('emailoctopus.com') > -1) a.style.display = 'none';
    });
  }
  /* Email à Claire (Web3Forms) : « Alerte retour en stock — produit » */
  function notifyClaire(email, label) {
    if (!window.fetch) return;
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ access_key: W3F, subject: 'Alerte retour en stock — ' + label, from_name: 'Site La Tisane de Jo',
        email: email, produit: label, page: window.location.href.split('#')[0], botcheck: false })
    }).catch(function () {});
  }
  checkStock();

  /* Charge le panier en arrière-plan pour afficher le nombre d'articles */
  function warm() { getCart().catch(function () {}); }
  if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 2500 });
  else setTimeout(warm, 1200);

  /* ---------- Lettre de Jo : textes en français + masque « Powered by EmailOctopus » ---------- */
  var lettre = document.querySelector('.lettre');
  function tuneNewsletter() {
    if (!lettre) return false;
    lettre.querySelectorAll('a').forEach(function (a) {
      var t = (a.textContent || '').toLowerCase();
      var h = (a.getAttribute('href') || '').toLowerCase();
      if (t.indexOf('powered') > -1 || h.indexOf('emailoctopus.com') > -1) a.style.display = 'none';
    });
    var input = lettre.querySelector('input[type="email"]');
    var submit = lettre.querySelector('input[type="submit"], button[type="submit"]');
    if (input) { input.placeholder = 'Votre adresse email'; input.setAttribute('aria-label', 'Votre adresse email'); }
    if (submit) { if (submit.tagName === 'INPUT') submit.value = "S'inscrire"; else submit.textContent = "S'inscrire"; }
    return !!(input && submit);
  }
  if (lettre) {
    var tries = 0;
    (function poll() { if (!tuneNewsletter() && ++tries < 40) setTimeout(poll, 250); })();
    setTimeout(tuneNewsletter, 5000);
  }
})();
