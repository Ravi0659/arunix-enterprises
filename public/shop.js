async function startStore() {
let catalogue = [];
let catalogueUnavailable = false;
try {
  const response = await fetch('/.netlify/functions/catalogue', { signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error('Catalogue unavailable');
  catalogue = await response.json();
} catch { catalogueUnavailable = true; }
const formEndpoint = 'https://formsubmit.co/ajax/arunixenterprises629@gmail.com';
const products = catalogue.map(({ name, category, price, description, image }) => [name, category, price, description, image]);
const escapeText = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const $ = selector => document.querySelector(selector);
const money = amount => '₹' + amount.toLocaleString('en-IN');
let cart = {};
try {
  const saved = JSON.parse(localStorage.getItem('arunix-cart') || '{}');
  products.forEach((_, index) => {
    if (Number.isInteger(saved[index]) && saved[index] > 0 && saved[index] <= 999) cart[index] = saved[index];
  });
} catch {}
let category = 'All products';
let service = '';
let toastTimer;
const filters = ['All products', ...new Set(products.map(product => product[1]))];
$('#filters').innerHTML = filters.map(value => '<button type="button" aria-pressed="false">' + escapeText(value) + '</button>').join('');

function renderProducts() {
  if (catalogueUnavailable) { $('#products').textContent = 'The catalogue is temporarily unavailable. Please reload to try again.'; return; }
  const query = $('#search').value.trim().toLowerCase();
  $('#filters').querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', button.textContent === category));
  $('#products').innerHTML = products.map(([name, kind, price, description, image], index) => {
    if ((category !== 'All products' && category !== kind) || ![name, kind, description].join(' ').toLowerCase().includes(query)) return '';
    const visual = image ? '<div class="product-image"><img src="' + escapeText(image.startsWith('data:') ? image : '/' + image) + '" alt="" width="384" height="288" loading="lazy" decoding="async"></div>' : '';
    return '<article class="product">' + visual + '<div class="product-body"><span class="cat">' + escapeText(kind) + '</span><h3>' + escapeText(name) + '</h3><p class="muted">' + escapeText(description) + '</p><div class="price-row"><strong>' + money(price) + '</strong><button data-add="' + index + '" aria-label="Add ' + escapeText(name) + ' to cart">Add to cart</button></div></div></article>';
  }).join('') || '<p>No products match this search.</p>';
}
function renderCart() {
  const entries = Object.entries(cart);
  $('#count').textContent = entries.reduce((sum, [, quantity]) => sum + quantity, 0);
  $('#checkout').hidden = !entries.length;
  $('#lines').innerHTML = entries.length ? entries.map(([index, quantity]) => {
    const [name, , price] = products[index];
    return '<div class="line"><span><strong>' + escapeText(name) + '</strong><br>' + money(price * quantity) + '</span><span><button data-index="' + index + '" data-change="-1" aria-label="Remove one ' + escapeText(name) + '">−</button> ' + quantity + ' <button data-index="' + index + '" data-change="1" aria-label="Add one ' + escapeText(name) + '">+</button></span></div>';
  }).join('') + '<p><strong>Items subtotal ' + money(subtotal()) + '</strong><br>Delivery charges to be confirmed.</p>' : '<p>Your cart is empty. Add any product to get started.</p>';
}
function subtotal() {
  return Object.entries(cart).reduce((total, [index, quantity]) => total + products[index][2] * quantity, 0);
}
function changeQuantity(index, change) {
  const quantity = Math.min(999, (cart[index] || 0) + change);
  if (quantity > 0) cart[index] = quantity;
  else delete cart[index];
  try { localStorage.setItem('arunix-cart', JSON.stringify(cart)); } catch {}
  if (!$('#order-button').disabled) $('#order-status').textContent = '';
  renderCart();
}
async function submitRequest(form, fields, statusSelector, onSuccess, confirmationPath = '/request-received.html') {
  const status = $(statusSelector);
  const button = form.querySelector('button[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  status.textContent = 'Submitting your request…';
  try {
    const response = await fetch(formEndpoint, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new URLSearchParams(fields),
      signal: AbortSignal.timeout(15000)
    });
    const result = await response.json();
    const message = String(result.message || '');
    if (/activat|confirm your email|check your email/i.test(message)) {
      status.textContent = 'Online submissions are temporarily unavailable. Your details are still in the form. For help, email arunixenterprises629@gmail.com.';
      return;
    }
    if (!response.ok || (result.success !== true && result.success !== 'true')) {
      throw new Error('Submission failed');
    }
    if (onSuccess) onSuccess();
    form.reset();
    window.location.replace(confirmationPath);
  } catch {
    status.textContent = 'We could not confirm delivery. Email arunixenterprises629@gmail.com if you need help.';
  } finally {
    button.disabled = false;
  }
}
$('#search').addEventListener('input', renderProducts);
$('#filters').addEventListener('click', event => {
  if (event.target.tagName !== 'BUTTON') return;
  category = event.target.textContent;
  renderProducts();
});
$('#products').addEventListener('click', event => {
  if (!event.target.matches('[data-add]')) return;
  changeQuantity(Number(event.target.dataset.add), 1);
  $('#toast').textContent = 'Added to your cart';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 1600);
});
$('#lines').addEventListener('click', event => {
  if (!event.target.matches('[data-change]')) return;
  changeQuantity(Number(event.target.dataset.index), Number(event.target.dataset.change));
});
$('#open-cart').addEventListener('click', () => $('#cart').showModal());
document.querySelectorAll('.close').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
document.querySelectorAll('[data-service]').forEach(button => button.addEventListener('click', () => {
  service = button.dataset.service;
  $('#enquiry-title').textContent = service;
  $('#enquiry-status').textContent = '';
  $('#enquiry').showModal();
}));
$('#checkout').addEventListener('submit', event => {
  event.preventDefault();
  const entries = Object.entries(cart);
  if (!entries.length) return;
  const form = event.currentTarget;
  const details = Object.fromEntries(new FormData(form));
  const items = entries.map(([index, quantity]) => quantity + ' × ' + products[index][0] + ' — ' + money(products[index][2] * quantity));
  submitRequest(form, {
    ...details,
    _subject: 'Arunix Enterprises — New order request',
    items: items.join(' / '),
    'Items subtotal': money(subtotal()),
    'Delivery charge': 'To be confirmed'
  }, '#order-status', () => {
    cart = {};
    try { localStorage.removeItem('arunix-cart'); } catch {}
    renderCart();
  }, '/order-placed.html');
});
$('#enquiry-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  submitRequest(form, {
    ...Object.fromEntries(new FormData(form)),
    _subject: 'Arunix Enterprises — ' + service,
    'Enquiry type': service
  }, '#enquiry-status');
});
renderProducts();
renderCart();

}
startStore().catch(() => {
  document.querySelector('#products').textContent = 'The product catalogue is temporarily unavailable. Please reload to try again.';
});
