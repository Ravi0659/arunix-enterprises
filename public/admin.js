const endpoint = '/.netlify/functions/catalogue';
const $ = selector => document.querySelector(selector);
const status = $('#status');
const editor = $('#editor');
const picker = $('#products');
const form = $('#product');
const login = $('#login');
let catalogue = [];

async function api(action, body) {
  const response = await fetch(endpoint + (action ? '?action=' + action : ''), body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}
function selectProduct() {
  const item = catalogue[Number(picker.value)];
  form.reset();
  for (const field of ['name', 'category', 'price', 'description']) {
    form.elements[field].value = item?.[field] ?? '';
  }
  const preview = $('#photo');
  preview.hidden = !item?.image;
  if (item?.image) preview.src = item.image.startsWith('data:') ? item.image : '/' + item.image;
  else preview.removeAttribute('src');
}
function populate(index = 0) {
  const options = catalogue.map((item, i) => new Option(item.name, i));
  picker.replaceChildren(...options, new Option('Add a new product', catalogue.length));
  picker.value = index;
  selectProduct();
}
async function start() {
  const session = await api('session');
  editor.hidden = !session.authenticated;
  login.hidden = !session.configured || session.authenticated;
  if (!session.configured) { status.textContent = 'Admin access needs to be configured in Netlify.'; return; }
  if (!session.authenticated) { status.textContent = 'Sign in to edit the live catalogue.'; return; }
  catalogue = await api();
  populate();
  status.textContent = '';
}
async function photoData(file) {
  if (!file.size) return null;
  if (file.size > 8 * 1024 * 1024 || !/^image\/(jpeg|png|webp)$/.test(file.type)) {
    throw new Error('Choose a JPG, PNG or WebP under 8 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.8);
  } finally { bitmap.close(); }
}
async function submit(event, callback) {
  event.preventDefault();
  const button = event.currentTarget.querySelector('[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  status.textContent = 'Please wait…';
  try { await callback(); }
  catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
}
login.addEventListener('submit', event => submit(event, async () => {
  await api('login', { password: login.elements.password.value });
  login.reset();
  await start();
}));
form.addEventListener('submit', event => submit(event, async () => {
  const index = Number(picker.value);
  const previous = catalogue[index] ?? null;
  const fields = new FormData(form);
  catalogue = await api('save', { index, previous, product: {
    name: fields.get('name'), category: fields.get('category'),
    price: Number(fields.get('price')), description: fields.get('description'),
    image: await photoData(fields.get('photo')) ?? previous?.image ?? ''
  } });
  populate(index);
  status.textContent = 'Saved. The storefront now shows this update.';
}));
picker.addEventListener('change', selectProduct);
$('#logout').addEventListener('click', async () => {
  try { await api('logout', {}); await start(); }
  catch (error) { status.textContent = error.message; }
});
start().catch(error => { status.textContent = error.message; });
