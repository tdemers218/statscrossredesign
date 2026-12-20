const menu = document.querySelector('#chart-filter');
const rows = document.querySelectorAll('tbody tr');
if (menu) {
  menu.value = 'all';
  menu.addEventListener('change', () => {
    for (const row of rows) {
      row.hidden = menu.value !== 'all' && row.dataset.kind !== menu.value;
    }
  });
}
