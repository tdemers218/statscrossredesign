const menu = document.querySelector('#chart-filter');
const rows = document.querySelectorAll('tbody tr');
const titleCount = document.querySelector('#title-count');

if (menu) {
  menu.value = 'all';
  menu.addEventListener('change', () => {
    let visible = 0;
    for (const row of rows) {
      row.hidden = menu.value !== 'all' && row.dataset.kind !== menu.value;
      visible += Number(!row.hidden);
    }
    titleCount.textContent = visible + ' titles';
  });
}
