const products = [
  ['chair', 'Cove swivel chair', 329, 'Seating'],
  ['brass', 'Brass pendants', 185, 'Lighting'],
  ['sofa', 'Ember sofa', 895, 'Seating'],
  ['stool', 'Ash stool', 99, 'Seating'],
  ['lamp', 'Slate lamp', 79, 'Lighting'],
  ['lounge', 'Sol lounge chair', 459, 'Seating'],
  ['pendant', 'Cloud pendant', 145, 'Lighting'],
  ['oak', 'Grove side chair', 215, 'Seating'],
].map(([id, name, price, category]) => ({ id, name, price, category }));

const list = document.querySelector('.products');
const bag = document.querySelector('#bag');
const contents = document.querySelector('#contents');
const total = document.querySelector('.total');
const checkout = document.querySelector('.bag-action');
const cart = {};
try {
  const saved = JSON.parse(localStorage.getItem('forma-cart'));
  for (const { id } of products) {
    const qty = saved?.[id];
    if (Number.isInteger(qty) && qty > 0 && qty <= 99) cart[id] = qty;
  }
} catch {
  /* Private browsing may disable storage. The in-memory bag still works. */
}

const money = (price) => '$' + price.toLocaleString('en-US');
function renderProducts(category) {
  document
    .querySelectorAll('button[data-category]')
    .forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.category === category)));
  list.innerHTML = products
    .filter((p) => category === 'All' || p.category === category)
    .map(
      (p) => `
    <article>
      <img src="${p.id}.webp" width="550" height="550" alt="${p.name}" loading="lazy">
      <h3>${p.name}</h3>
      <div class="price">${money(p.price)}
        <button data-add="${p.id}" aria-label="Add to bag, ${p.name}">Add to bag</button>
      </div>
    </article>`,
    )
    .join('');
}
function updateBag(completed = false) {
  const items = products.filter((item) => cart[item.id]);
  document.querySelector('#count').textContent = Object.values(cart).reduce((sum, n) => sum + n, 0);
  contents.innerHTML = items
    .map(
      ({ id, name, price }) => `
    <div class="line">
      <img src="${id}.webp" alt="" width="76" height="76">
      <div><h3>${name}</h3>
        <div class="quantity">
          <button data-remove="${id}" aria-label="Decrease quantity of ${name}">−</button>
          ${cart[id]}
          <button data-add="${id}" aria-label="Increase quantity of ${name}" ${cart[id] >= 99 ? 'disabled' : ''}>+</button>
        </div>
      </div>
      <p>${money(cart[id] * price)}</p>
    </div>`,
    )
    .join('');
  total.innerHTML = items.length
    ? 'Total <span>' + money(items.reduce((sum, p) => sum + p.price * cart[p.id], 0)) + '</span>'
    : completed
      ? 'Demo checkout complete. No order was placed.'
      : 'Your bag is empty.';
  checkout.hidden = !items.length;
  try {
    localStorage.setItem('forma-cart', JSON.stringify(cart));
  } catch {
    /* Storage is optional. */
  }
}

document
  .querySelectorAll('[data-category]')
  .forEach((filter) => filter.addEventListener('click', () => renderProducts(filter.dataset.category)));
document.querySelector('#open-bag').addEventListener('click', () => {
  updateBag();
  bag.showModal();
});
document
  .querySelectorAll('.close, .continue')
  .forEach((button) => button.addEventListener('click', () => bag.close()));
document.querySelector('#checkout').addEventListener('click', () => {
  Object.keys(cart).forEach((key) => delete cart[key]);
  updateBag(true);
  bag.querySelector('.continue').focus();
});
function changeQuantity(event) {
  const button = event.target.closest('button[data-add], button[data-remove]');
  if (!button) return;
  const id = button.dataset.add || button.dataset.remove;
  cart[id] = Math.min(99, (cart[id] || 0) + (button.dataset.add ? 1 : -1));
  if (!cart[id]) delete cart[id];
  updateBag();
  if (!bag.open) return bag.showModal();
  const action = button.dataset.add ? 'add' : 'remove';
  const replacement = contents.querySelector('[data-' + action + '="' + id + '"]:enabled');
  (replacement || contents.querySelector('button') || bag.querySelector('.continue')).focus();
}
contents.addEventListener('click', changeQuantity);
list.addEventListener('click', changeQuantity);
renderProducts('All');
updateBag();
