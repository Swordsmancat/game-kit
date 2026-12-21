const button = document.querySelector('#start');
button.addEventListener('click', () => {
  button.disabled = true;
  button.textContent = '正在打开片段…';
  window.location.href = '/fragment';
});
